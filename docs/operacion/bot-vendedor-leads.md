# Bot Vendedor OnMind ↔ onmind-marketing — contrato

**Autor:** Raphael · **Fecha:** 2026-12-16

El bot de ventas (**Vendedor OnMind**) se entera de cada lead nuevo y después lee y actualiza el Kanban. Este documento es el contrato entre **onmind-marketing** (este repo) y el bot.

Hay dos direcciones:

1. **Aviso saliente.** Cada vez que se crea un lead (webhook de la landing, alta manual, o cualquier otro caller de `createLead`), onmind-marketing hace `POST` al bot.
2. **API entrante.** El bot consulta y actualiza leads en `/api/bot/leads`, con un token propio. No usa la sesión de NextAuth.

El webhook de entrada de la landing sigue siendo el de [`webhook-onmind-leads.md`](./webhook-onmind-leads.md). Este documento no lo reemplaza.

## Variables de entorno

Las tres son nuevas. Van en `.env.local` y en Vercel (Production y Preview). Ningún valor se commitea.

```
BOT_LEAD_WEBHOOK_URL=
BOT_LEAD_WEBHOOK_SECRET=
BOT_API_TOKEN=
```

| Variable | Quién la lee | Obligatoria | Para qué |
| -------- | ------------ | ----------- | -------- |
| `BOT_LEAD_WEBHOOK_URL` | onmind-marketing | no | URL a la que se avisa un lead nuevo. Si está vacía o no existe, **no se envía nada** y el alta sigue igual. |
| `BOT_LEAD_WEBHOOK_SECRET` | onmind-marketing | solo si hay URL | Secreto que viaja en `X-OnMind-Bot-Secret`. Si hay URL y falta el secreto, no se envía el POST (se loguea el error). |
| `BOT_API_TOKEN` | onmind-marketing | sí, para que la API responda | Token con el que el bot llama a `/api/bot/*`. Si falta, la API responde `500 server_misconfigured`. |

Generación recomendada (una cadena distinta para cada secreto):

```bash
openssl rand -hex 32
```

En el bot, el mismo `BOT_LEAD_WEBHOOK_SECRET` sirve para validar el aviso, y el mismo `BOT_API_TOKEN` sirve para llamar a la API. Los nombres del lado del bot los define ese proyecto; acá importan estos tres.

## Aviso saliente — lead creado

Se dispara al final de `createLead`, por cualquier vía. Un lead duplicado que el webhook de la landing rechaza **no** dispara el aviso, porque no se crea una fila nueva.

El POST corre **después** de responder el alta (`after()` de Next.js, que en Vercel usa `waitUntil`). No se espera dentro del request. Si el bot está caído, el lead igual queda creado.

### Cuándo no se envía

| Condición | Qué pasa |
| --------- | -------- |
| `BOT_LEAD_WEBHOOK_URL` vacía o ausente | No hace nada. Sin log de error. |
| URL presente, `BOT_LEAD_WEBHOOK_SECRET` vacío | No envía. Loguea el error. |
| URL inválida, o con protocolo distinto de `http`/`https` | No envía. Loguea el error. |

### Request

`POST ${BOT_LEAD_WEBHOOK_URL}`

| Header | Valor |
| ------ | ----- |
| `Content-Type` | `application/json` |
| `X-OnMind-Bot-Secret` | `${BOT_LEAD_WEBHOOK_SECRET}` |

No se siguen redirects (`redirect: "error"`). La URL tiene que ser la final: si responde 3xx, el intento se considera fallo y **el secreto no se reenvía** a otro host.

```json
{
  "event": "lead.created",
  "lead": {
    "id": "ckxxxxxxxxxxxxx",
    "name": "Juan Pérez",
    "email": "juan@inmobiliaria-ejemplo.com",
    "phone": "+598 99 123 456",
    "phoneNormalized": "59899123456",
    "source": "WEB",
    "businessType": "inmobiliaria",
    "status": "NEW",
    "agentCount": null,
    "currentTool": null,
    "instagram": null,
    "firstAdminEmail": null,
    "botContactChannel": null,
    "trialStartedAt": null,
    "owner": {
      "id": "ckxxxxxxxxxxxxx",
      "name": "Martín",
      "email": "martin@example.com"
    },
    "createdAt": "2026-12-16T18:00:00.000Z",
    "updatedAt": "2026-12-16T18:00:00.000Z"
  }
}
```

| Campo | Notas |
| ----- | ----- |
| `event` | Siempre `"lead.created"`. La clave de idempotencia es este evento + `lead.id`. |
| `lead.owner` | Owner asignado (round-robin o el que se haya pasado al crear). `null` si no hay usuarios activos. |
| `lead.phoneNormalized` | Solo dígitos, derivado de `phone`. `null` si no hay teléfono. El bot no lo escribe: lo calcula el server. |
| Campos de calificación | Van siempre, en `null` hasta que el bot (o un humano) los complete. Ver más abajo. |
| `lead.status` | En el alta es `"NEW"`. |

Cualquier 2xx se toma como entregado.

### Reintentos

3 intentos en total. Timeout de cada intento: **2,5s**. Backoff antes del 2.º y del 3.º: **250ms** y **750ms**.

| Respuesta | Qué hace |
| --------- | -------- |
| 2xx | Listo. No reintenta. |
| 408, 429, 5xx | Reintenta. |
| Otro 4xx | No reintenta. El payload fue rechazado. |
| Error de red, timeout, redirect | Reintenta. |

Si los 3 fallan, se loguea el error con el `lead.id`. El alta **no** se revierte. El bot tiene que tratar `(event = lead.created, lead.id)` como idempotente: un retry puede entregar el mismo lead más de una vez si la respuesta se perdió después de procesarla.

## API entrante

Base: `/api/bot/leads`

`src/proxy.ts` deja `/api/bot` fuera de NextAuth. Cada handler exige el token igual. Sin token válido no hay datos.

### Auth

Una de estas dos formas (si se mandan las dos, tienen que ser el mismo valor):

| Header | Valor |
| ------ | ----- |
| `Authorization` | `Bearer ${BOT_API_TOKEN}` |
| `X-OnMind-Bot-Token` | `${BOT_API_TOKEN}` |

La comparación es en tiempo constante (SHA-256 de ambos lados y `timingSafeEqual`). Un token vacío, distinto, o de más de 256 caracteres responde `401`. El valor se usa con `trim`.

### Errores comunes

| HTTP | Body | Cuándo |
| ---- | ---- | ------ |
| 401 | `{ "ok": false, "error": "unauthorized" }` | Falta el token o no coincide. |
| 500 | `{ "ok": false, "error": "server_misconfigured" }` | Falta `BOT_API_TOKEN` en el server. No retryear en loop: hay que configurarlo. |
| 400 | `{ "ok": false, "error": "invalid_json" }` | El body no es JSON. |
| 400 | `{ "ok": false, "error": "invalid_payload", "issues": [{ "path": ["email"], "message": "email inválido" }] }` | Zod rechazó el body o el query. |
| 404 | `{ "ok": false, "error": "not_found" }` | No hay lead para ese id, teléfono o email. |
| 409 | `{ "ok": false, "error": "ambiguous", "leadIds": ["…"], "truncated": false }` | Hay más de un lead con ese teléfono o email. `truncated: true` si había más de 20. Hay que leer por id. |

### Objeto lead

El mismo shape del aviso saliente (sin el wrapper `event`). En `GET /api/bot/leads/:id` y en el `PATCH` se agregan las últimas **30** actividades, de la más nueva a la más vieja:

```json
{
  "id": "ckxxxxxxxxxxxxx",
  "type": "NOTE",
  "message": "Pidió que le escriba por WhatsApp a la tarde.",
  "byBot": true,
  "author": { "type": "bot", "name": "Vendedor OnMind" },
  "createdAt": "2026-12-16T18:30:00.000Z"
}
```

`author` es `null` cuando no hay persona ni bot (eventos viejos del sistema). Si la escribió un usuario del Kanban:

```json
{ "type": "user", "id": "ckxxxxxxxxxxxxx", "name": "Martín", "email": "martin@example.com" }
```

`type` de la actividad: `NOTE`, `STATUS_CHANGE` o `SYSTEM`.

### GET /api/bot/leads/:id

Lee un lead por id.

```bash
curl https://marketing.onmindcrm.com/api/bot/leads/LEAD_ID \
  -H "Authorization: Bearer $BOT_API_TOKEN"
```

`200`:

```json
{ "ok": true, "lead": { "id": "ckxxxxxxxxxxxxx", "activities": [] } }
```

El ejemplo está recortado: `lead` trae todos los campos de la tabla de arriba más `activities`.

### GET /api/bot/leads?phone= · ?email=

Búsqueda de **un** lead. No se combina con `status` ni con `cursor`, ni `phone` con `email` a la vez.

El teléfono se normaliza a dígitos antes de comparar (`+598 99 123 456` encuentra un lead guardado como `59899123456`). No se agregan ni se sacan prefijos de país: `54911…` y `5411…` son distintos. El email se compara sin importar mayúsculas.

```bash
curl "https://marketing.onmindcrm.com/api/bot/leads?phone=%2B598%2099%20123%20456" \
  -H "Authorization: Bearer $BOT_API_TOKEN"
```

`200`:

```json
{ "ok": true, "lead": { "id": "ckxxxxxxxxxxxxx" } }
```

Esta respuesta **no** incluye `activities`. Para el timeline, leer por id.

Si hay más de uno, `409 ambiguous` con `leadIds`. No se elige "el más nuevo" para no contactar al lead equivocado.

### GET /api/bot/leads?status=

Lista leads, del más nuevo al más viejo. `status` es opcional: sin él, lista todos.

| Query | Default | Notas |
| ----- | ------- | ----- |
| `status` | — | `NEW`, `CONTACTED`, `DEMO_SCHEDULED`, `DEMO_DONE`, `IN_EVALUATION`, `CUSTOMER`, `LOST`. En el Kanban, `IN_EVALUATION` se muestra como "Primer mes". |
| `limit` | `50` | Entero de 1 a 100. |
| `cursor` | — | `nextCursor` de la página anterior. |

```bash
curl "https://marketing.onmindcrm.com/api/bot/leads?status=NEW&limit=50" \
  -H "Authorization: Bearer $BOT_API_TOKEN"
```

`200`:

```json
{
  "ok": true,
  "leads": [],
  "nextCursor": null
}
```

`nextCursor` es el id del último lead de la página, o `null` si no hay más. La página siguiente excluye ese id y todo lo más nuevo. Un cursor que no existe responde `400`:

```json
{ "ok": false, "error": "invalid_cursor" }
```

La lista no incluye `activities`.

### PATCH /api/bot/leads/:id

Cambia el estado y/o la calificación. Hace falta al menos un campo. Reutiliza `updateLeadStatus`: al pasar a `IN_EVALUATION` setea `trialStartedAt` la primera vez y no lo borra si el lead vuelve atrás. Al pasar a `CUSTOMER` setea `customerSince` con la misma regla. Si el estado no cambió, no se agrega actividad ni se manda el mail de cambio.

Un cambio de estado hecho por el bot avisa por email a los usuarios activos, igual que un cambio humano. Como el bot no es un usuario, nadie queda excluido del aviso.

```bash
curl -X PATCH https://marketing.onmindcrm.com/api/bot/leads/LEAD_ID \
  -H "Authorization: Bearer $BOT_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "CONTACTED",
    "businessType": "inmobiliaria",
    "agentCount": 4,
    "currentTool": "Excel",
    "instagram": "@inmobiliaria.ejemplo",
    "firstAdminEmail": "admin@inmobiliaria-ejemplo.com",
    "botContactChannel": "WHATSAPP"
  }'
```

| Campo | Tipo | Notas |
| ----- | ---- | ----- |
| `status` | `LeadStatus` | Ver la lista de arriba. |
| `businessType` | `string \| null` | Rubro. Máximo 500. `null` o `""` lo vacía. |
| `agentCount` | `number \| null` | Entero entre 0 y 100000. |
| `currentTool` | `string \| null` | CRM o herramienta actual. Máximo 200. |
| `instagram` | `string \| null` | Usuario o URL. Máximo 200. |
| `firstAdminEmail` | `string \| null` | Email válido, o `null` / `""` para vaciar. |
| `botContactChannel` | `"WHATSAPP" \| "EMAIL" \| null` | Canal por el que contactó el bot. |

Los campos que no se mandan no se tocan. `null` borra el valor.

`200` devuelve el lead completo, con `activities`, ya actualizado. `trialStartedAt` viene en ISO-8601 o `null`.

Si cambió algún campo de calificación, se agrega una actividad `SYSTEM` atribuida al bot, por ejemplo: `Calificación actualizada · agentes: 4 · canal: WhatsApp`.

### POST /api/bot/leads/:id/activities

Agrega una nota o un evento de sistema. Queda en el timeline del detalle, con el badge **Vendedor OnMind** (borde teal). `authorUserId` queda `null`: no se atribuye a una persona.

```bash
curl -X POST https://marketing.onmindcrm.com/api/bot/leads/LEAD_ID/activities \
  -H "Authorization: Bearer $BOT_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "type": "NOTE",
    "message": "Hablé con Juan. Quiere la demo el jueves."
  }'
```

| Campo | Tipo | Notas |
| ----- | ---- | ----- |
| `message` | `string` | Obligatorio. 1 a 5000 caracteres, con trim. |
| `type` | `"NOTE" \| "SYSTEM"` | Default `NOTE`. `STATUS_CHANGE` no se acepta por acá: el estado se cambia con el PATCH. |

`NOTE` actualiza `updatedAt` del lead (cuenta como movimiento y posterga el follow-up automático). `SYSTEM` no lo mueve.

`201`:

```json
{
  "ok": true,
  "activity": {
    "id": "ckxxxxxxxxxxxxx",
    "type": "NOTE",
    "message": "Hablé con Juan. Quiere la demo el jueves.",
    "byBot": true,
    "author": { "type": "bot", "name": "Vendedor OnMind" },
    "createdAt": "2026-12-16T18:40:00.000Z"
  }
}
```

## Campos de calificación

Todos opcionales, en el modelo `Lead`. Visibles y editables en el detalle del lead (sección Calificación). El bot los escribe con el `PATCH`.

| Campo en la API / DB | En el Kanban | Tipo |
| -------------------- | ------------ | ---- |
| `businessType` | Rubro | `string?` (ya existía) |
| `agentCount` | Cantidad de agentes | `int?` |
| `currentTool` | Herramienta actual | `string?` |
| `instagram` | Instagram | `string?` |
| `firstAdminEmail` | Email del primer admin | `string?` |
| `botContactChannel` | Canal del bot | `WHATSAPP` \| `EMAIL` \| null |

`phoneNormalized` no es un campo de calificación. Es un índice derivado del teléfono para la búsqueda.

## Schema

El SQL está en `prisma/migrations/20261216180000_bot_lead_integration/migration.sql`. Incluye el backfill de `phoneNormalized` para los leads que ya existen.

Este repo aplica el schema con `prisma db push` (las migraciones históricas tienen drift y `migrate deploy` no es el flujo). Contra la base que corresponda:

```bash
npx prisma db push
```

O correr ese SQL a mano en Neon. No se corrió `db push` desde el PR: la base de producción la toca el dueño.
