import { LeadActivityType } from "@prisma/client"
import { botAuthError, botJson } from "@/lib/bot-auth"
import { toBotActivity } from "@/lib/bot-lead"
import { botActivitySchema, zodIssues } from "@/lib/validations/bot-lead"
import {
  addNote,
  addSystemActivity,
  getLeadForBot,
} from "@/services/lead-service"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authError = botAuthError(req)
  if (authError) return authError

  const { id } = await context.params

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return botJson({ ok: false, error: "invalid_json" }, 400)
  }

  const parsed = botActivitySchema.safeParse(body)
  if (!parsed.success) {
    return botJson(
      { ok: false, error: "invalid_payload", issues: zodIssues(parsed.error) },
      400
    )
  }

  const lead = await getLeadForBot(id)
  if (!lead) return botJson({ ok: false, error: "not_found" }, 404)

  const type = parsed.data.type ?? LeadActivityType.NOTE
  const activity =
    type === LeadActivityType.SYSTEM
      ? await addSystemActivity(id, parsed.data.message, undefined, {
          byBot: true,
        })
      : await addNote(id, parsed.data.message, undefined, { byBot: true })

  return botJson(
    {
      ok: true,
      activity: toBotActivity({ ...activity, authorUser: null }),
    },
    201
  )
}
