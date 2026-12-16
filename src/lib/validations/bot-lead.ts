import { z } from "zod"
import { BotContactChannel, LeadActivityType, LeadStatus } from "@prisma/client"

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `máximo ${max} caracteres`)
    .nullable()
    .optional()
    .transform((value) => (value === "" ? null : value))

export const botLeadQuerySchema = z
  .object({
    status: z.nativeEnum(LeadStatus).optional(),
    phone: z.string().trim().min(1).optional(),
    email: z.string().trim().email("email inválido").optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    cursor: z.string().trim().min(1).max(64).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.phone && value.email) {
      ctx.addIssue({
        code: "custom",
        path: ["phone"],
        message: "indicá phone o email, no ambos",
      })
    }
    const isLookup = Boolean(value.phone || value.email)
    if (isLookup && (value.status || value.cursor)) {
      ctx.addIssue({
        code: "custom",
        path: ["status"],
        message: "la búsqueda por phone o email no se combina con status ni cursor",
      })
    }
  })

export const botLeadPatchSchema = z
  .object({
    status: z.nativeEnum(LeadStatus).optional(),
    businessType: optionalText(500),
    agentCount: z
      .number()
      .int("tiene que ser un entero")
      .min(0, "no puede ser negativo")
      .max(100_000, "máximo 100000")
      .nullable()
      .optional(),
    currentTool: optionalText(200),
    instagram: optionalText(200),
    firstAdminEmail: z
      .union([
        z.string().trim().min(1).email("email inválido"),
        z.literal(""),
        z.null(),
      ])
      .optional()
      .transform((value) => {
        if (value === undefined) return undefined
        return value === "" ? null : value
      }),
    botContactChannel: z.nativeEnum(BotContactChannel).nullable().optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: "indicá al menos un campo",
  })

export const botActivitySchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "message requerido")
    .max(5000, "máximo 5000 caracteres"),
  type: z.enum([LeadActivityType.NOTE, LeadActivityType.SYSTEM]).optional(),
})

export function zodIssues(error: z.ZodError) {
  return error.issues.map((issue) => ({
    path: issue.path,
    message: issue.message,
  }))
}
