import { after } from "next/server"
import { toBotLead, type BotLeadJson, type LeadForBot } from "@/lib/bot-lead"

export type BotLeadCreatedEvent = {
  event: "lead.created"
  lead: BotLeadJson
}

const ATTEMPTS = 3
const TIMEOUT_MS = 2500
const BACKOFF_MS = [0, 250, 750]

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// null = no hay que avisar (variable vacía). string = URL usable.
function readWebhookUrl(): string | null {
  const raw = process.env.BOT_LEAD_WEBHOOK_URL?.trim()
  if (!raw) return null

  let url: URL
  try {
    url = new URL(raw)
  } catch {
    console.error("[bot-lead-webhook] BOT_LEAD_WEBHOOK_URL no es una URL válida")
    return null
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    console.error("[bot-lead-webhook] BOT_LEAD_WEBHOOK_URL tiene que ser http o https")
    return null
  }

  return url.toString()
}

function isRetryableStatus(status: number) {
  return status === 408 || status === 429 || status >= 500
}

// POST con hasta 3 intentos. No lanza: un fallo del bot no puede romper el alta.
export async function deliverLeadCreatedWebhook(payload: BotLeadCreatedEvent) {
  const url = readWebhookUrl()
  if (!url) return

  const secret = process.env.BOT_LEAD_WEBHOOK_SECRET?.trim()
  if (!secret) {
    console.error(
      "[bot-lead-webhook] BOT_LEAD_WEBHOOK_URL está definida pero falta BOT_LEAD_WEBHOOK_SECRET. No se envía el aviso."
    )
    return
  }

  const body = JSON.stringify(payload)
  let lastError: unknown = null

  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const delay = BACKOFF_MS[attempt] ?? 0
    if (delay > 0) await sleep(delay)

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-OnMind-Bot-Secret": secret,
        },
        body,
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })

      if (response.ok) return

      lastError = new Error(`HTTP ${response.status}`)
      if (!isRetryableStatus(response.status)) {
        console.error(
          `[bot-lead-webhook] respuesta ${response.status} para el lead ${payload.lead.id}. No se reintenta.`
        )
        return
      }
    } catch (error) {
      lastError = error
    }
  }

  console.error(
    `[bot-lead-webhook] no se pudo avisar el lead ${payload.lead.id} después de ${ATTEMPTS} intentos:`,
    lastError
  )
}

// Agenda el aviso para después de responder el alta. Si no hay URL, no hace nada.
// after() usa waitUntil en Vercel, así el POST no alarga la request.
export function scheduleLeadCreatedWebhook(lead: LeadForBot) {
  if (!process.env.BOT_LEAD_WEBHOOK_URL?.trim()) return

  const payload: BotLeadCreatedEvent = {
    event: "lead.created",
    lead: toBotLead(lead),
  }
  const task = () => deliverLeadCreatedWebhook(payload)

  try {
    after(task)
  } catch (error) {
    console.error(
      "[bot-lead-webhook] after() no está disponible en este contexto. El aviso corre igual, sin frenar el alta:",
      error
    )
    void task()
  }
}
