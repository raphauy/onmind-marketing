import { secretsEqual } from "@/lib/secret-equal"

// Acepta el token en Authorization: Bearer o en X-OnMind-Bot-Token.
// Si vienen los dos y no coinciden entre sí, se rechaza.
export function readBotToken(req: Request): string | null {
  const header = req.headers.get("x-onmind-bot-token")?.trim() || null
  const authorization = req.headers.get("authorization")
  const bearer = authorization
    ? /^Bearer\s+(\S+)$/i.exec(authorization.trim())?.[1] ?? null
    : null

  if (header && bearer && header !== bearer) return null
  return bearer || header
}

export function botAuthError(req: Request): Response | null {
  const expected = process.env.BOT_API_TOKEN?.trim()
  if (!expected) {
    console.error("[bot-api] BOT_API_TOKEN no está configurado")
    return Response.json(
      { ok: false, error: "server_misconfigured" },
      { status: 500 }
    )
  }

  const provided = readBotToken(req)
  if (!provided || !secretsEqual(provided, expected)) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 })
  }

  return null
}

export function botJson(
  body: Record<string, unknown>,
  status = 200
): Response {
  return Response.json(body, { status })
}
