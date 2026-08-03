import { prisma } from "@/lib/prisma"
import { differenceInCalendarDays, subDays } from "date-fns"
import {
  FollowUpResolvedBy,
  LeadStatus,
} from "@prisma/client"
import {
  CUSTOMER_CHECKIN,
  FOLLOWUP_RULES,
  FOLLOWUP_TRIGGER_STATES,
  followUpCopy,
} from "@/lib/leads-config"
import { sendLeadNeedsFollowUpEmail } from "@/services/email-service"
import { addSystemActivity } from "@/services/lead-service"

type Candidate = {
  id: string
  name: string
  updatedAt: Date
  owner: { id: string; name: string | null; email: string } | null
}

// Escanea las dos fuentes de aviso: leads que se enfriaron en el pipeline y
// clientes que cumplen el primer mes. Crea el LeadFollowUp y notifica al owner.
// Retorna estadísticas para el cron.
export async function scanAndCreateFollowUps(now: Date = new Date()) {
  let created = 0
  let notified = 0

  const record = async (lead: Candidate, triggerState: LeadStatus) => {
    const followUp = await prisma.leadFollowUp.create({
      data: { leadId: lead.id, triggerState, dueAt: now },
    })
    created++

    const daysSince = differenceInCalendarDays(now, lead.updatedAt)
    const statusLabel = getStatusLabelEs(triggerState)
    const copy = followUpCopy(triggerState, daysSince, `estado ${statusLabel}`)
    await addSystemActivity(lead.id, `${copy.title} (automático): ${copy.detail}`)

    if (!lead.owner?.email) return
    try {
      await sendLeadNeedsFollowUpEmail({
        to: [lead.owner.email],
        leadId: lead.id,
        leadName: lead.name,
        title: copy.title,
        detail: copy.detail,
        intro: copy.intro,
        ownerName: lead.owner.name || lead.owner.email,
      })
      await prisma.leadFollowUp.update({
        where: { id: followUp.id },
        data: { notifiedAt: new Date() },
      })
      notified++
    } catch (e) {
      console.error("[scanAndCreateFollowUps] notify error:", e)
    }
  }

  const ownerSelect = {
    owner: { select: { id: true, name: true, email: true } },
  }

  // 1. Leads fríos: en el triggerState desde antes del cutoff y sin follow-up
  // activo para ese estado. Los ya resueltos no cuentan, así que si el lead se
  // vuelve a quedar quieto el aviso reaparece.
  for (const triggerState of FOLLOWUP_TRIGGER_STATES) {
    const rule = FOLLOWUP_RULES[triggerState]
    if (!rule) continue

    const candidates = await prisma.lead.findMany({
      where: {
        status: triggerState,
        updatedAt: { lt: subDays(now, rule.daysSinceUpdate) },
        followUps: { none: { triggerState, resolvedAt: null } },
      },
      include: ownerSelect,
    })

    for (const lead of candidates) await record(lead, triggerState)
  }

  // 2. Check-in del primer mes: clientes cuyo inicio cae dentro de la ventana
  // y que nunca tuvieron este follow-up (ni activo ni resuelto: es único).
  // Los clientes sin ancla (ni trialStartedAt ni customerSince) quedan fuera
  // por construcción, que es lo que corresponde para los clientes viejos.
  const windowEnd = subDays(now, CUSTOMER_CHECKIN.daysSinceStart)
  const windowStart = subDays(windowEnd, CUSTOMER_CHECKIN.windowDays)
  const dueForCheckIn = await prisma.lead.findMany({
    where: {
      status: "CUSTOMER",
      followUps: { none: { triggerState: "CUSTOMER" } },
      OR: [
        { trialStartedAt: { gte: windowStart, lte: windowEnd } },
        {
          trialStartedAt: null,
          customerSince: { gte: windowStart, lte: windowEnd },
        },
      ],
    },
    include: ownerSelect,
  })

  for (const lead of dueForCheckIn) await record(lead, "CUSTOMER")

  // Clientes que pasaron la ventana sin que el check-in llegara a salir: la
  // tarjeta se movió a Cliente tarde, o el cron no corrió esos días. No se
  // dispara igual (el saludo llegaría fuera de tiempo), pero queda en los logs
  // para no perderlo en silencio. Se avisa sólo mientras es reciente: si no,
  // cada cliente vencido ensuciaría el log del cron para siempre.
  const missedFrom = subDays(windowStart, CUSTOMER_CHECKIN.windowDays)
  const missedRange = { gte: missedFrom, lt: windowStart }
  const missed = await prisma.lead.findMany({
    where: {
      status: "CUSTOMER",
      followUps: { none: { triggerState: "CUSTOMER" } },
      OR: [
        { trialStartedAt: missedRange },
        { trialStartedAt: null, customerSince: missedRange },
      ],
    },
    select: { id: true, name: true },
  })
  if (missed.length > 0) {
    console.log(
      `[scanAndCreateFollowUps] check-in de primer mes vencido sin enviar: ${missed
        .map((l) => `${l.name} (${l.id})`)
        .join(", ")}`
    )
  }

  return { created, notified }
}

// Resuelve TODOS los follow-ups activos del lead con la razón dada.
// Llamado al cambiar estado (auto), al apretar "Marcar follow-up hecho" o "Descartar".
export async function markResolvedForLead(
  leadId: string,
  resolvedBy: FollowUpResolvedBy
) {
  await prisma.leadFollowUp.updateMany({
    where: { leadId, resolvedAt: null },
    data: { resolvedAt: new Date(), resolvedBy },
  })
}

// Reinicia el cooldown del lead (lead.updatedAt) al resolver un follow-up.
// Sin esto, el cron del día siguiente vería al lead todavía "sin movimiento"
// desde antes del follow-up resuelto y crearía otro. No aplica al check-in de
// cliente, que no se mide sobre updatedAt, pero tampoco molesta.
export async function resetFollowUpCooldown(leadId: string) {
  await prisma.lead.update({
    where: { id: leadId },
    data: { updatedAt: new Date() },
  })
}

export async function markResolved(
  followUpId: string,
  resolvedBy: FollowUpResolvedBy
) {
  await prisma.leadFollowUp.update({
    where: { id: followUpId },
    data: { resolvedAt: new Date(), resolvedBy },
  })
}

// Lista los follow-ups activos. Filtro opcional por owner.
export async function listPendingFollowUps(filters?: {
  ownerUserId?: string | null
}) {
  return prisma.leadFollowUp.findMany({
    where: {
      resolvedAt: null,
      ...(filters?.ownerUserId !== undefined && {
        lead: { ownerUserId: filters.ownerUserId },
      }),
    },
    include: {
      lead: {
        include: {
          owner: { select: { id: true, name: true, email: true } },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  })
}

// Cantidad de follow-ups activos para un owner. Para badge del sidebar.
export async function countPendingForOwner(ownerUserId: string): Promise<number> {
  return prisma.leadFollowUp.count({
    where: {
      resolvedAt: null,
      lead: { ownerUserId },
    },
  })
}

// Para indicar visualmente en kanban / detail si hay follow-up activo.
export async function getActiveFollowUpsByLeadIds(
  leadIds: string[]
): Promise<Set<string>> {
  if (leadIds.length === 0) return new Set()
  const rows = await prisma.leadFollowUp.findMany({
    where: { leadId: { in: leadIds }, resolvedAt: null },
    select: { leadId: true },
  })
  return new Set(rows.map((r) => r.leadId))
}

export async function getActiveFollowUpForLead(leadId: string) {
  return prisma.leadFollowUp.findFirst({
    where: { leadId, resolvedAt: null },
    orderBy: { createdAt: "desc" },
  })
}

export function getStatusLabelEs(status: LeadStatus): string {
  // Helper local para no acoplar el service al componente UI.
  const labels: Record<LeadStatus, string> = {
    NEW: "Nuevo",
    CONTACTED: "Contactado",
    DEMO_SCHEDULED: "Demo agendada",
    DEMO_DONE: "Demo realizada",
    IN_EVALUATION: "Primer mes",
    CUSTOMER: "Cliente",
    LOST: "Perdido",
  }
  return labels[status]
}
