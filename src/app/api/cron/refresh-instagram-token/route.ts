import { refreshInstagramToken } from "@/services/instagram-service"
import { sendInstagramTokenAlertEmail } from "@/services/email-service"

export const maxDuration = 60
export const dynamic = "force-dynamic"

const ALERT_TO = "rapha.uy@rapha.uy"

// Renueva el token long-lived de Instagram antes de que venza (dura 60 días).
// Corre semanal: con tanto margen, un fallo puntual de Meta se recupera solo en la
// próxima corrida. Si el refresh falla (token ya vencido), avisa por email para
// regenerarlo a mano en el dashboard de Meta.
export async function GET(req: Request) {
  const auth = req.headers.get("authorization")
  const expected = `Bearer ${process.env.CRON_SECRET}`

  if (!process.env.CRON_SECRET || auth !== expected) {
    return new Response("Unauthorized", { status: 401 })
  }

  try {
    const { expiresAt } = await refreshInstagramToken()
    return Response.json({
      ok: true,
      expiresAt: expiresAt.toISOString(),
      at: new Date().toISOString(),
    })
  } catch (error) {
    const message = (error as Error).message
    await sendInstagramTokenAlertEmail({ to: [ALERT_TO], error: message }).catch(
      () => {}
    )
    return Response.json({ ok: false, error: message }, { status: 500 })
  }
}
