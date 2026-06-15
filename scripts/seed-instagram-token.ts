// Siembra/actualiza el token de Instagram en la DB desde la env INSTAGRAM_ACCESS_TOKEN.
//
// Cuándo correrlo: después de generar un token nuevo en el dashboard de Meta
// (Casos de uso → Configuración de la API con inicio de sesión de Instagram →
// Generar tokens de acceso) y pegarlo en .env.local.
//
// Uso: npx tsx scripts/seed-instagram-token.ts
//
// El token recién generado es long-lived (60 días); de ahí en más el cron
// /api/cron/refresh-instagram-token lo renueva solo cada semana.

import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { neonConfig } from "@neondatabase/serverless";
import ws from "ws";
import dotenv from "dotenv";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, "..", ".env.local") });

neonConfig.webSocketConstructor = ws as unknown as typeof WebSocket;
const adapter = new PrismaNeon({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  const token = process.env.INSTAGRAM_ACCESS_TOKEN;
  if (!token) {
    throw new Error("Falta INSTAGRAM_ACCESS_TOKEN en .env.local");
  }

  // Long-lived = 60 días desde la generación (asumimos que es de hoy).
  const expiresAt = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);

  await prisma.instagramToken.upsert({
    where: { id: "singleton" },
    create: { id: "singleton", accessToken: token, expiresAt },
    update: { accessToken: token, expiresAt, refreshedAt: new Date() },
  });

  console.log(
    `✓ Token de Instagram sembrado en DB. Vence ~${expiresAt
      .toISOString()
      .slice(0, 10)}`
  );
}

main()
  .then(() => prisma.$disconnect())
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
