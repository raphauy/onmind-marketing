// Normaliza un teléfono a solo dígitos, en el orden en que aparecen.
// No aplica reglas por país: "+598 99 123 456" y "59899123456" coinciden,
// pero "54911..." y "5411..." no. Vacío o sin dígitos devuelve null.
export function normalizePhone(phone: string | null | undefined): string | null {
  if (!phone) return null
  const digits = phone.replace(/\D/g, "")
  return digits.length > 0 ? digits : null
}
