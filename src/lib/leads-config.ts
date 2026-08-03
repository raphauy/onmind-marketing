import { LeadStatus } from "@prisma/client"

// URL pública del brochure de OnMind, para usar como `{linkBrochure}` en las
// plantillas de mensajes. Si se actualiza la versión del brochure, cambiar
// acá y se propaga a todas las plantillas.
export const BROCHURE_URL =
  "https://marketing.onmindcrm.com/presentacion/onmind-brochure.pdf"

// ── Leads que se enfrían ──────────────────────────────────────────
// Días desde la última actualización del Lead (lead.updatedAt) que disparan
// el follow-up automático para cada estado. Si pasan más días sin movimiento
// y el lead sigue en ese estado, el cron crea un LeadFollowUp. Se repiten:
// resuelto el follow-up, si el lead se vuelve a quedar quieto, vuelve a saltar.
// Qué plantilla usar en cada caso lo resuelve la ficha del lead, en
// relevantActionsForStatus().
export const FOLLOWUP_RULES: Partial<
  Record<LeadStatus, { daysSinceUpdate: number }>
> = {
  CONTACTED: { daysSinceUpdate: 3 },
  DEMO_DONE: { daysSinceUpdate: 5 },
}

export const FOLLOWUP_TRIGGER_STATES = Object.keys(
  FOLLOWUP_RULES
) as LeadStatus[]

// ── Check-in del primer mes ───────────────────────────────────────
// Otra naturaleza de aviso: el cliente no se enfrió, paga y está activo. Es un
// gesto único de retención cuando cumple el primer mes, así que:
//
// - Se mide desde que arrancó a pagar, no desde lead.updatedAt. Una nota o un
//   cambio de owner no tienen por qué correr el reloj.
// - Se crea UNA sola vez por lead. Resuelto, no vuelve.
// - Tiene ventana de vencimiento: si el cliente ya pasó holgadamente el mes
//   (por ejemplo los que son clientes desde antes de que existiera la regla),
//   el saludo no tiene sentido y no se dispara.
// El primer mes arranca cuando el lead paga, o sea al entrar a Primer mes
// (trialStartedAt), donde pasa 15 días con devolución posible antes de ser
// Cliente. Los que entran directo a Cliente sin pasar por ahí se anclan a
// customerSince. Sin ninguna de las dos no hay ancla y el check-in no corre.
export const CUSTOMER_CHECKIN = {
  daysSinceStart: 30,
  windowDays: 15,
}

// Copy del aviso según el estado que lo disparó. Un lead en Contactado o Demo
// realizada se está enfriando y el texto lo trata así. El check-in de cliente
// no muestra contador de días: no mide nada que al cliente le importe.
// `statusLabel` sólo se pasa donde no hay un badge de estado a la vista (el
// email); en la UI se omite para no repetir lo que ya muestra el badge.
export function followUpCopy(
  status: LeadStatus,
  daysSince: number,
  statusLabel?: string
): { title: string; detail: string; intro: string } {
  if (status === "CUSTOMER") {
    return {
      title: "Check-in de cliente",
      detail: "Cumplió el primer mes",
      intro: "Un cliente cumple el primer mes con OnMind.",
    }
  }
  const dayLabel = daysSince === 1 ? "1 día" : `${daysSince} días`
  return {
    title: "Necesita seguimiento",
    detail: statusLabel
      ? `${dayLabel} sin movimiento en ${statusLabel}`
      : `${dayLabel} sin movimiento`,
    intro: "Conviene volver a contactar a un lead que se quedó frío.",
  }
}
