import type { BotContactChannel, LeadSource, LeadStatus, LeadActivityType } from "@prisma/client"

export const BOT_ACTOR_NAME = "Vendedor OnMind"

export const BOT_CONTACT_CHANNEL_LABEL: Record<BotContactChannel, string> = {
  WHATSAPP: "WhatsApp",
  EMAIL: "Email",
}

export type BotLeadOwner = {
  id: string
  name: string | null
  email: string
}

export type LeadForBot = {
  id: string
  name: string
  email: string
  phone: string | null
  phoneNormalized: string | null
  source: LeadSource
  businessType: string | null
  status: LeadStatus
  agentCount: number | null
  currentTool: string | null
  instagram: string | null
  firstAdminEmail: string | null
  botContactChannel: BotContactChannel | null
  trialStartedAt: Date | null
  createdAt: Date
  updatedAt: Date
  owner: BotLeadOwner | null
}

export type BotLeadJson = {
  id: string
  name: string
  email: string
  phone: string | null
  phoneNormalized: string | null
  source: LeadSource
  businessType: string | null
  status: LeadStatus
  agentCount: number | null
  currentTool: string | null
  instagram: string | null
  firstAdminEmail: string | null
  botContactChannel: BotContactChannel | null
  trialStartedAt: string | null
  owner: BotLeadOwner | null
  createdAt: string
  updatedAt: string
}

export function toBotLead(lead: LeadForBot): BotLeadJson {
  return {
    id: lead.id,
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    phoneNormalized: lead.phoneNormalized,
    source: lead.source,
    businessType: lead.businessType,
    status: lead.status,
    agentCount: lead.agentCount,
    currentTool: lead.currentTool,
    instagram: lead.instagram,
    firstAdminEmail: lead.firstAdminEmail,
    botContactChannel: lead.botContactChannel,
    trialStartedAt: lead.trialStartedAt?.toISOString() ?? null,
    owner: lead.owner
      ? {
          id: lead.owner.id,
          name: lead.owner.name,
          email: lead.owner.email,
        }
      : null,
    createdAt: lead.createdAt.toISOString(),
    updatedAt: lead.updatedAt.toISOString(),
  }
}

export type BotActivityAuthor =
  | { type: "bot"; name: string }
  | { type: "user"; id: string; name: string | null; email: string }
  | null

export function toBotLeadDetail(
  lead: LeadForBot & {
    activities: Array<{
      id: string
      type: LeadActivityType
      message: string
      byBot: boolean
      createdAt: Date
      authorUser: BotLeadOwner | null
    }>
  }
) {
  return {
    ...toBotLead(lead),
    activities: lead.activities.map(toBotActivity),
  }
}

export function toBotActivity(activity: {
  id: string
  type: LeadActivityType
  message: string
  byBot: boolean
  createdAt: Date
  authorUser: BotLeadOwner | null
}) {
  const author: BotActivityAuthor = activity.byBot
    ? { type: "bot", name: BOT_ACTOR_NAME }
    : activity.authorUser
      ? {
          type: "user",
          id: activity.authorUser.id,
          name: activity.authorUser.name,
          email: activity.authorUser.email,
        }
      : null

  return {
    id: activity.id,
    type: activity.type,
    message: activity.message,
    byBot: activity.byBot,
    author,
    createdAt: activity.createdAt.toISOString(),
  }
}
