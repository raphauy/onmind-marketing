"use server"

import { revalidatePath } from "next/cache"
import { auth } from "@/lib/auth"
import {
  markResolved,
  resetFollowUpCooldown,
} from "@/services/lead-followup-service"
import { addSystemActivity } from "@/services/lead-service"

export async function markFollowUpDoneAction(followUpId: string, leadId: string) {
  const session = await auth()
  await markResolved(followUpId, "USER_ACTION")
  await resetFollowUpCooldown(leadId)
  await addSystemActivity(
    leadId,
    "Follow-up marcado como hecho",
    session?.user?.id
  )
  revalidatePath("/dashboard/leads/seguimiento")
  revalidatePath(`/dashboard/leads/${leadId}`)
  revalidatePath("/dashboard/leads")
}

export async function dismissFollowUpAction(followUpId: string, leadId: string) {
  const session = await auth()
  await markResolved(followUpId, "DISMISSED")
  await resetFollowUpCooldown(leadId)
  await addSystemActivity(
    leadId,
    "Follow-up descartado",
    session?.user?.id
  )
  revalidatePath("/dashboard/leads/seguimiento")
  revalidatePath(`/dashboard/leads/${leadId}`)
  revalidatePath("/dashboard/leads")
}
