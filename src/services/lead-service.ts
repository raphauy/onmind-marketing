import { prisma } from "@/lib/prisma"
import {
  LeadStatus,
  LeadSource,
  LeadActivityType,
  BotContactChannel,
} from "@prisma/client"
import { assignNextOwnerId } from "@/services/lead-assignment-service"
import {
  sendLeadCreatedEmail,
  sendLeadStatusChangedEmail,
} from "@/services/email-service"
import {
  LEAD_SOURCE_LABEL,
  LEAD_STATUS_LABEL,
} from "@/components/lead-status-badge"
import { normalizePhone } from "@/lib/phone"
import { BOT_CONTACT_CHANNEL_LABEL } from "@/lib/bot-lead"
import { scheduleLeadCreatedWebhook } from "@/services/bot-webhook-service"

const ownerSelect = { id: true, name: true, email: true } as const

export type LeadFilters = {
  status?: LeadStatus
}

export async function getLeads(filters?: LeadFilters) {
  return prisma.lead.findMany({
    where: {
      ...(filters?.status && { status: filters.status }),
    },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      booking: { select: { startsAt: true } },
    },
    orderBy: { createdAt: "desc" },
  })
}

export async function getLeadStats() {
  const counts = await prisma.lead.groupBy({
    by: ["status"],
    _count: true,
  })

  const total = await prisma.lead.count()

  const byStatus = Object.fromEntries(
    counts.map((c) => [c.status, c._count])
  ) as Record<string, number>

  return { total, byStatus }
}

export async function getLeadById(id: string) {
  return prisma.lead.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      activities: {
        orderBy: { createdAt: "desc" },
        include: {
          authorUser: { select: { id: true, name: true, email: true } },
        },
      },
    },
  })
}

// Crea el lead y notifica por email a ambos socios.
// Si no se pasa ownerUserId, se asigna por round-robin par/impar.
export async function createLead(data: {
  name: string
  email: string
  phone?: string | null
  source?: LeadSource
  businessType?: string | null
  ownerUserId?: string | null
  authorUserId?: string
}) {
  const ownerUserId =
    data.ownerUserId === undefined
      ? await assignNextOwnerId()
      : data.ownerUserId

  const lead = await prisma.lead.create({
    data: {
      name: data.name,
      email: data.email,
      phone: data.phone || null,
      phoneNormalized: normalizePhone(data.phone),
      source: data.source ?? "WEB",
      businessType: data.businessType || null,
      status: "NEW",
      ownerUserId: ownerUserId ?? null,
    },
    include: {
      owner: { select: { id: true, name: true, email: true } },
    },
  })

  await prisma.leadActivity.create({
    data: {
      leadId: lead.id,
      type: "SYSTEM",
      message: lead.owner
        ? `Lead creado · asignado a ${lead.owner.name || lead.owner.email}`
        : "Lead creado · sin owner",
      authorUserId: data.authorUserId,
    },
  })

  await notifyLeadCreated(lead.id)

  // Después de la respuesta. Si BOT_LEAD_WEBHOOK_URL no está, no hace nada.
  scheduleLeadCreatedWebhook(lead)

  return lead
}

export async function updateLead(
  id: string,
  data: {
    name?: string
    email?: string
    phone?: string | null
    source?: LeadSource
    businessType?: string | null
    agentCount?: number | null
    currentTool?: string | null
    instagram?: string | null
    firstAdminEmail?: string | null
    botContactChannel?: BotContactChannel | null
  }
) {
  const { phone, ...rest } = data
  return prisma.lead.update({
    where: { id },
    data: {
      ...rest,
      ...(phone !== undefined
        ? { phone, phoneNormalized: normalizePhone(phone) }
        : {}),
    },
  })
}

// Cambia el owner manualmente. Registra LeadActivity con la transición.
export async function updateLeadOwner(
  id: string,
  newOwnerUserId: string | null,
  authorUserId?: string
) {
  const current = await prisma.lead.findUniqueOrThrow({
    where: { id },
    include: { owner: { select: { name: true, email: true } } },
  })

  if ((current.ownerUserId ?? null) === (newOwnerUserId ?? null)) {
    return current
  }

  const newOwner = newOwnerUserId
    ? await prisma.user.findUnique({
        where: { id: newOwnerUserId },
        select: { id: true, name: true, email: true },
      })
    : null

  const updated = await prisma.lead.update({
    where: { id },
    data: { ownerUserId: newOwnerUserId },
  })

  const fromLabel = current.owner
    ? current.owner.name || current.owner.email
    : "sin owner"
  const toLabel = newOwner ? newOwner.name || newOwner.email : "sin owner"

  await prisma.leadActivity.create({
    data: {
      leadId: id,
      type: "SYSTEM",
      message: `Owner: ${fromLabel} → ${toLabel}`,
      authorUserId,
    },
  })

  return updated
}

// Elimina el lead y, por cascade, sus LeadActivity, LeadFollowUp y Booking.
export async function deleteLead(id: string) {
  return prisma.lead.delete({ where: { id } })
}

// Cambia el estado del lead, registra actividad y dispara email al socio que NO movió.
// Si entra a IN_EVALUATION por primera vez, setea trialStartedAt.
// Si entra a CUSTOMER por primera vez, setea customerSince.
// Si vuelve hacia atrás, NO resetea ninguna de las dos.
// Resuelve cualquier LeadFollowUp activo del lead con razón STATE_CHANGE.
//
// `options.skipStatusEmail` (default false): si true, NO se dispara el email
// de cambio de estado. Útil cuando el caller ya está mandando un email más
// específico que cubre la transición (ej. "demo agendada" en booking-service).
//
// Devuelve además los labels de from/to para que el caller pueda
// referenciarlos en su propio email si quiere.
export async function updateLeadStatus(
  id: string,
  newStatus: LeadStatus,
  authorUserId?: string,
  options: { skipStatusEmail?: boolean; byBot?: boolean } = {}
) {
  const current = await prisma.lead.findUniqueOrThrow({ where: { id } })

  if (current.status === newStatus) {
    return {
      lead: current,
      fromStatus: current.status,
      toStatus: newStatus,
      fromStatusLabel: LEAD_STATUS_LABEL[current.status],
      toStatusLabel: LEAD_STATUS_LABEL[newStatus],
      changed: false,
    }
  }

  const shouldSetTrialStart =
    newStatus === "IN_EVALUATION" && !current.trialStartedAt
  const shouldSetCustomerSince =
    newStatus === "CUSTOMER" && !current.customerSince

  const updated = await prisma.lead.update({
    where: { id },
    data: {
      status: newStatus,
      ...(shouldSetTrialStart && { trialStartedAt: new Date() }),
      ...(shouldSetCustomerSince && { customerSince: new Date() }),
    },
  })

  await prisma.leadActivity.create({
    data: {
      leadId: id,
      type: "STATUS_CHANGE",
      message: `Estado: ${LEAD_STATUS_LABEL[current.status]} → ${LEAD_STATUS_LABEL[newStatus]}`,
      authorUserId: options.byBot ? null : authorUserId,
      byBot: options.byBot ?? false,
    },
  })

  // Resolver follow-ups activos por cambio de estado.
  await prisma.leadFollowUp.updateMany({
    where: { leadId: id, resolvedAt: null },
    data: { resolvedAt: new Date(), resolvedBy: "STATE_CHANGE" },
  })

  if (!options.skipStatusEmail) {
    await notifyStatusChanged({
      leadId: id,
      leadName: current.name,
      fromStatus: current.status,
      toStatus: newStatus,
      changedByUserId: authorUserId,
    })
  }

  return {
    lead: updated,
    fromStatus: current.status,
    toStatus: newStatus,
    fromStatusLabel: LEAD_STATUS_LABEL[current.status],
    toStatusLabel: LEAD_STATUS_LABEL[newStatus],
    changed: true,
  }
}

// Agregar una nota cuenta como movimiento real del lead, así que también
// actualiza lead.updatedAt para postergar el cooldown del follow-up automático.
export async function addNote(
  leadId: string,
  message: string,
  authorUserId?: string,
  options: { byBot?: boolean } = {}
) {
  if (!message.trim()) {
    throw new Error("La nota no puede estar vacía")
  }

  const [activity] = await prisma.$transaction([
    prisma.leadActivity.create({
      data: {
        leadId,
        type: "NOTE",
        message: message.trim(),
        authorUserId: options.byBot ? null : authorUserId,
        byBot: options.byBot ?? false,
      },
    }),
    prisma.lead.update({
      where: { id: leadId },
      data: { updatedAt: new Date() },
    }),
  ])

  return activity
}

export async function addSystemActivity(
  leadId: string,
  message: string,
  authorUserId?: string,
  options: { byBot?: boolean } = {}
) {
  return prisma.leadActivity.create({
    data: {
      leadId,
      type: LeadActivityType.SYSTEM,
      message,
      authorUserId: options.byBot ? null : authorUserId,
      byBot: options.byBot ?? false,
    },
  })
}

export type LeadQualificationPatch = {
  businessType?: string | null
  agentCount?: number | null
  currentTool?: string | null
  instagram?: string | null
  firstAdminEmail?: string | null
  botContactChannel?: BotContactChannel | null
}

// Actualiza solo los campos de calificación presentes en el patch.
// Si byBot y hubo cambios, deja una actividad SYSTEM atribuida al bot.
export async function patchLeadQualification(
  id: string,
  patch: LeadQualificationPatch,
  options: { byBot?: boolean } = {}
) {
  const current = await prisma.lead.findUnique({
    where: { id },
    include: { owner: { select: ownerSelect } },
  })
  if (!current) return null

  const data: LeadQualificationPatch = {}
  const changes: string[] = []
  const shown = (value: string | number | null) =>
    value === null || value === "" ? "—" : String(value)

  if (
    patch.businessType !== undefined &&
    patch.businessType !== current.businessType
  ) {
    data.businessType = patch.businessType
    changes.push(`rubro: ${shown(patch.businessType)}`)
  }
  if (patch.agentCount !== undefined && patch.agentCount !== current.agentCount) {
    data.agentCount = patch.agentCount
    changes.push(`agentes: ${shown(patch.agentCount)}`)
  }
  if (patch.currentTool !== undefined && patch.currentTool !== current.currentTool) {
    data.currentTool = patch.currentTool
    changes.push(`herramienta: ${shown(patch.currentTool)}`)
  }
  if (patch.instagram !== undefined && patch.instagram !== current.instagram) {
    data.instagram = patch.instagram
    changes.push(`Instagram: ${shown(patch.instagram)}`)
  }
  if (
    patch.firstAdminEmail !== undefined &&
    patch.firstAdminEmail !== current.firstAdminEmail
  ) {
    data.firstAdminEmail = patch.firstAdminEmail
    changes.push(`admin: ${shown(patch.firstAdminEmail)}`)
  }
  if (
    patch.botContactChannel !== undefined &&
    patch.botContactChannel !== current.botContactChannel
  ) {
    data.botContactChannel = patch.botContactChannel
    changes.push(
      `canal: ${
        patch.botContactChannel
          ? BOT_CONTACT_CHANNEL_LABEL[patch.botContactChannel]
          : "—"
      }`
    )
  }

  if (changes.length === 0) return current

  const updated = await prisma.lead.update({
    where: { id },
    data,
    include: { owner: { select: ownerSelect } },
  })

  if (options.byBot) {
    await prisma.leadActivity.create({
      data: {
        leadId: id,
        type: "SYSTEM",
        message: `Calificación actualizada · ${changes.join(" · ")}`,
        byBot: true,
      },
    })
  }

  return updated
}

export async function getLeadForBot(id: string) {
  return prisma.lead.findUnique({
    where: { id },
    include: {
      owner: { select: ownerSelect },
      activities: {
        orderBy: { createdAt: "desc" },
        take: 30,
        include: { authorUser: { select: ownerSelect } },
      },
    },
  })
}

export async function findLeadsByEmail(email: string) {
  return prisma.lead.findMany({
    where: { email: { equals: email.trim(), mode: "insensitive" } },
    include: { owner: { select: ownerSelect } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 21,
  })
}

export async function findLeadsByPhone(phone: string) {
  const phoneNormalized = normalizePhone(phone)
  if (!phoneNormalized) {
    return { ok: false as const, error: "invalid_phone" as const }
  }

  const leads = await prisma.lead.findMany({
    where: { phoneNormalized },
    include: { owner: { select: ownerSelect } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 21,
  })

  return { ok: true as const, leads }
}

export async function listLeadsForBot(params: {
  status?: LeadStatus
  limit: number
  cursorId?: string
}) {
  let cursor: { id: string; createdAt: Date } | null = null
  if (params.cursorId) {
    const found = await prisma.lead.findUnique({
      where: { id: params.cursorId },
      select: { id: true, createdAt: true },
    })
    if (!found) return { ok: false as const, error: "invalid_cursor" as const }
    cursor = found
  }

  const leads = await prisma.lead.findMany({
    where: {
      ...(params.status ? { status: params.status } : {}),
      ...(cursor
        ? {
            OR: [
              { createdAt: { lt: cursor.createdAt } },
              { createdAt: cursor.createdAt, id: { lt: cursor.id } },
            ],
          }
        : {}),
    },
    include: { owner: { select: ownerSelect } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: params.limit + 1,
  })

  const hasMore = leads.length > params.limit
  const page = hasMore ? leads.slice(0, params.limit) : leads

  return {
    ok: true as const,
    leads: page,
    nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
  }
}

// ── Notificaciones (no bloquean el flujo si fallan) ──────────────

async function notifyLeadCreated(leadId: string) {
  try {
    const lead = await prisma.lead.findUnique({
      where: { id: leadId },
      include: { owner: { select: { name: true, email: true } } },
    })
    if (!lead) return

    const recipients = await prisma.user.findMany({
      where: { isActive: true, email: { not: "" } },
      select: { email: true },
    })

    const to = recipients.map((u) => u.email).filter(Boolean)
    if (to.length === 0) return

    await sendLeadCreatedEmail({
      to,
      leadId: lead.id,
      leadName: lead.name,
      leadEmail: lead.email,
      leadPhone: lead.phone,
      leadSourceLabel: LEAD_SOURCE_LABEL[lead.source] || lead.source,
      leadBusinessType: lead.businessType,
      ownerName: lead.owner?.name || lead.owner?.email || null,
    })
  } catch (e) {
    console.error("[notifyLeadCreated] error:", e)
  }
}

async function notifyStatusChanged(input: {
  leadId: string
  leadName: string
  fromStatus: LeadStatus
  toStatus: LeadStatus
  changedByUserId?: string
}) {
  try {
    const recipients = await prisma.user.findMany({
      where: {
        isActive: true,
        email: { not: "" },
        ...(input.changedByUserId && {
          id: { not: input.changedByUserId },
        }),
      },
      select: { email: true },
    })

    const to = recipients.map((u) => u.email).filter(Boolean)
    if (to.length === 0) return

    let changedByName: string | null = null
    if (input.changedByUserId) {
      const u = await prisma.user.findUnique({
        where: { id: input.changedByUserId },
        select: { name: true, email: true },
      })
      changedByName = u?.name || u?.email || null
    }

    await sendLeadStatusChangedEmail({
      to,
      leadId: input.leadId,
      leadName: input.leadName,
      fromStatusLabel: LEAD_STATUS_LABEL[input.fromStatus],
      toStatusLabel: LEAD_STATUS_LABEL[input.toStatus],
      changedByName,
    })
  } catch (e) {
    console.error("[notifyStatusChanged] error:", e)
  }
}
