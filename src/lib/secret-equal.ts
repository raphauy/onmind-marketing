import { createHash, timingSafeEqual } from "crypto"

// Compara dos secretos sin filtrar la longitud ni el prefijo por timing.
// Se hashea ambos a SHA-256 (largo fijo) y recién ahí se usa timingSafeEqual.
// Un valor vacío o desproporcionado se rechaza antes: no es el secreto.
const MAX_SECRET_LENGTH = 256

export function secretsEqual(provided: string, expected: string): boolean {
  if (!provided || !expected) return false
  if (provided.length > MAX_SECRET_LENGTH || expected.length > MAX_SECRET_LENGTH) {
    return false
  }

  const providedHash = createHash("sha256").update(provided).digest()
  const expectedHash = createHash("sha256").update(expected).digest()
  return timingSafeEqual(providedHash, expectedHash)
}
