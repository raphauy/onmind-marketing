import { botAuthError, botJson } from "@/lib/bot-auth"
import { toBotLeadDetail } from "@/lib/bot-lead"
import { botLeadPatchSchema, zodIssues } from "@/lib/validations/bot-lead"
import {
  getLeadForBot,
  patchLeadQualification,
  updateLeadStatus,
} from "@/services/lead-service"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

type RouteContext = { params: Promise<{ id: string }> }

export async function GET(req: Request, context: RouteContext) {
  const authError = botAuthError(req)
  if (authError) return authError

  const { id } = await context.params
  const lead = await getLeadForBot(id)
  if (!lead) return botJson({ ok: false, error: "not_found" }, 404)

  return botJson({ ok: true, lead: toBotLeadDetail(lead) })
}

export async function PATCH(req: Request, context: RouteContext) {
  const authError = botAuthError(req)
  if (authError) return authError

  const { id } = await context.params

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return botJson({ ok: false, error: "invalid_json" }, 400)
  }

  const parsed = botLeadPatchSchema.safeParse(body)
  if (!parsed.success) {
    return botJson(
      { ok: false, error: "invalid_payload", issues: zodIssues(parsed.error) },
      400
    )
  }

  const existing = await getLeadForBot(id)
  if (!existing) return botJson({ ok: false, error: "not_found" }, 404)

  const { status, ...qualification } = parsed.data
  const hasQualification = Object.values(qualification).some(
    (value) => value !== undefined
  )

  if (hasQualification) {
    const updated = await patchLeadQualification(id, qualification, {
      byBot: true,
    })
    if (!updated) return botJson({ ok: false, error: "not_found" }, 404)
  }

  if (status) {
    await updateLeadStatus(id, status, undefined, { byBot: true })
  }

  const lead = await getLeadForBot(id)
  if (!lead) return botJson({ ok: false, error: "not_found" }, 404)

  return botJson({ ok: true, lead: toBotLeadDetail(lead) })
}
