import { botAuthError, botJson } from "@/lib/bot-auth"
import { toBotLead } from "@/lib/bot-lead"
import { botLeadQuerySchema, zodIssues } from "@/lib/validations/bot-lead"
import {
  findLeadsByEmail,
  findLeadsByPhone,
  listLeadsForBot,
} from "@/services/lead-service"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const LOOKUP_CAP = 20

function ambiguous(leads: { id: string }[]) {
  return botJson(
    {
      ok: false,
      error: "ambiguous",
      leadIds: leads.slice(0, LOOKUP_CAP).map((lead) => lead.id),
      truncated: leads.length > LOOKUP_CAP,
    },
    409
  )
}

export async function GET(req: Request) {
  const authError = botAuthError(req)
  if (authError) return authError

  const url = new URL(req.url)
  const parsed = botLeadQuerySchema.safeParse({
    status: url.searchParams.get("status") || undefined,
    phone: url.searchParams.get("phone")?.trim() || undefined,
    email: url.searchParams.get("email")?.trim() || undefined,
    limit: url.searchParams.get("limit") || undefined,
    cursor: url.searchParams.get("cursor")?.trim() || undefined,
  })

  if (!parsed.success) {
    return botJson(
      { ok: false, error: "invalid_payload", issues: zodIssues(parsed.error) },
      400
    )
  }

  const { phone, email, status, cursor } = parsed.data
  const limit = parsed.data.limit ?? 50

  if (phone) {
    const found = await findLeadsByPhone(phone)
    if (!found.ok) {
      return botJson(
        {
          ok: false,
          error: "invalid_payload",
          issues: [{ path: ["phone"], message: "teléfono sin dígitos" }],
        },
        400
      )
    }
    if (found.leads.length === 0) {
      return botJson({ ok: false, error: "not_found" }, 404)
    }
    if (found.leads.length > 1) return ambiguous(found.leads)
    return botJson({ ok: true, lead: toBotLead(found.leads[0]) })
  }

  if (email) {
    const leads = await findLeadsByEmail(email)
    if (leads.length === 0) {
      return botJson({ ok: false, error: "not_found" }, 404)
    }
    if (leads.length > 1) return ambiguous(leads)
    return botJson({ ok: true, lead: toBotLead(leads[0]) })
  }

  const page = await listLeadsForBot({ status, limit, cursorId: cursor })
  if (!page.ok) {
    return botJson({ ok: false, error: page.error }, 400)
  }

  return botJson({
    ok: true,
    leads: page.leads.map(toBotLead),
    nextCursor: page.nextCursor,
  })
}
