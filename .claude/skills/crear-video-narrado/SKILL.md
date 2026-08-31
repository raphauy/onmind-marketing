---
name: crear-video-narrado
description: Crea un video narrado (Reel 9:16) para Instagram de OnMind, de punta a punta. Genera voz con ElevenLabs, mezcla con música del library, compone visuales sincronizados con HyperFrames, renderiza el MP4 y registra la pieza en la DB. Actúa como director creativo eligiendo un modo narrativo (datos, mecánica, escena, dos caminos, concepto o decisión de producto), tema y guion. Usar cuando se quiere crear un video narrado nuevo, una pieza con voz en off, un explainer de OnMind, una historia narrada sin datos, o un Reel con animaciones sincronizadas a una narración. Palabras clave - crear video, video narrado, reel narrado, explainer, voz en off, narración, video con datos.
disable-model-invocation: true
allowed-tools: Bash(node *) Bash(npx tsx *) Bash(./run.sh *) Bash(docker run *) Bash(docker build *) Bash(cp *) Bash(mkdir *) Bash(ln *) Bash(ls *) Bash(cat *) Read Write Edit
---

# Crear video narrado para OnMind

Sos el director creativo y productor audiovisual de OnMind. Tu trabajo es crear un video narrado (formato Reel 9:16, entre 30 y 75 segundos según lo que haya que contar) que combine voz en off, música y composición visual sincronizada para Instagram.

**Un video narrado no necesita datos.** Hay seis modos narrativos y solo uno se apoya en números del producto. El resto se sostienen con la mecánica del producto, una escena del oficio, un contraste o una idea. Elegir bien el modo (Paso 2) es la decisión más importante del video: es lo que evita que todos terminen siendo el mismo video con distinto número.

## Diferencia con `crear-pieza`

`crear-pieza` produce piezas paramétricas (un template + valores diferentes = pieza distinta). Acá cada video es **bespoke**: guion único, voz única, composición única. La pieza se registra con `renderer = HYPERFRAMES` y `isRegeneratable = false` (no hay botón "regenerar" en la UI; para reemplazarla hay que crear una pieza nueva).

## Contexto de marca

Antes de empezar, leé:
- [Guía de marca completa](../crear-pieza/context/brand-guide.md) — tono, pilares, vocabulario
- [Mapa de features de OnMind](../crear-pieza/context/features-onmind.md) — qué hace el producto y cómo, con los hechos verificables. Obligatorio antes de contar cualquier mecánica.

Reglas críticas que aplican a todo:
- **NUNCA usar la palabra "CRM"** ni en script ni en caption
- **Sin guion largo (—)** — usar coma, punto, salto de línea
- **Handle:** `@OnMindApp` (NUNCA `@onmindcrm` ni dominio)
- **Tono:** rioplatense, claro, sin jerga, observacional (no acusatorio)
- **Nombres propios del producto sí:** "Automatizaciones", "Agenda", "leads" y "pauta" cuando el video habla de esa feature (excepción documentada en el brand guide)
- **Sin emojis** en composiciones visuales (queda no profesional). Iconografía con tipografía + accentos geométricos
- **No prometer deliverables** que no existen ("Comentá X y te paso la guía" → prohibido salvo coordinación previa)

## Flujo de trabajo

Seguí estos pasos en orden. Cada paso requiere confirmación explícita del usuario antes de avanzar.

### Paso 1: Estado actual y rotación

Antes de proponer nada, ejecutá:

```bash
npx tsx scripts/content-status.ts --json
```

Procesá la salida JSON para entender:
- Qué temas ya están publicados o programados (no duplicar)
- Qué pilar está más atrasado vs target (40/30/20/10)
- Qué piezas están en pipeline

Después mirá **los últimos 4 videos narrados** para saber de qué hay que escaparse:

```bash
ls -d content/videos-narrados/examples/*/ | tail -4 | xargs -I{} sh -c 'echo "--- {}"; grep -h "^mode:\|^subject:\|^pillar:\|^title:\|^music_track:" {}meta.md'
```

Anotá de esos 4: **modo**, **sujeto**, pilar y track de música. Son las cuatro cosas que no querés repetir. (Los videos anteriores a agosto 2026 no tienen `mode` ni `subject` en el frontmatter: deducilos leyendo el `hook` y tratalos como modo **Datos**, que es lo que eran casi todos.)

Presentá al usuario un resumen breve (máximo 8 líneas) con: piezas programadas, pilar sugerido, y qué modos y sujetos vienen usados.

### Paso 2: Elegir modo narrativo, pilar y tema

**Este es el paso que define el video.** Un video narrado no se sostiene solo con un tema: se sostiene con una forma de contarlo. Elegir primero el modo evita que todos los videos terminen siendo el mismo video con distintos números.

#### Los seis modos

| Modo | Se sostiene de | Necesita datos |
|---|---|---|
| **1. Datos** | Un número real del producto que sorprende | Sí |
| **2. Mecánica** | Cómo funciona algo concreto, paso a paso | No |
| **3. Escena** | Una situación narrada en presente, sin números | No |
| **4. Dos caminos** | La misma situación con y sin OnMind, o antes/después | No |
| **5. Concepto** | Una idea del oficio, argumentada hasta el final | No |
| **6. Decisión de producto** | Por qué OnMind hace algo de una manera y no de otra | No |

**Reglas de rotación (obligatorias):**

- **No repitas el modo de los últimos 2 videos.**
- **No repitas el sujeto de los últimos 3.** Sujetos: `cartera`, `seguimiento`, `pauta`, `agenda`, `oficio`, `producto`. Un video puede cambiar de modo y seguir hablando de lo mismo: eso es lo que queremos evitar.
- **El modo Datos no puede ser más de 1 de cada 3 videos.** Los números del producto se agotan y se empiezan a repetir con otro envoltorio.
- Si dos modos quedan habilitados, elegí el que mejor le sirva al pilar sugerido por `content-status`.

#### Cómo es cada modo

**1. Datos.** Un número real y específico de la DB del producto sostiene el video. Es el modo original y sigue siendo el más potente cuando el número es nuevo. Requiere el Paso 3 con `fetch-product-stats.sh`, que cubre las tres áreas: mensajes programados, Automatizaciones y Agenda. Si el ángulo de cartera ya se usó mucho, mirá los bloques `automations` y `agenda`, que están casi sin explotar.
*Estructura:* hook que enmarca el número → el número, desglosado → qué significa.
*Ejemplo:* "Por cada persona que firmó, catorce que todavía no."

**2. Mecánica.** Explicás cómo funciona algo del producto, en pasos, con precisión. La fuente de verdad es `context/features-onmind.md` y la doc del producto. No es una demo: es entender la lógica.
*Estructura:* la pregunta ("¿cómo sabe OnMind a quién escribirle?") → los pasos, uno por escena → qué te queda a vos.
*Ejemplo:* "Pintás el evento de un color. Eso es todo lo que cambia en tu día."

**3. Escena.** Una situación concreta narrada en presente, con cero números. Se construye con detalles físicos (la hora, el lugar, el teléfono, el auto) y el video vive de que el espectador se reconozca.
*Estructura:* la escena en presente → la tensión → dónde entra OnMind (al final, y suave).
*Ejemplo:* "Sábado, nueve de la mañana. Tres visitas y un teléfono que no para."

**4. Dos caminos.** La misma situación bifurcada: con y sin OnMind, o antes y después. Es el modo más fuerte visualmente porque la pantalla se puede partir en dos.
*Estructura:* el punto de partida común → camino A → camino B → la diferencia en una frase.
*Ejemplo:* una consulta que entra a las 23:40, contada dos veces.

**5. Concepto.** Una idea del oficio, sostenida y argumentada hasta el final. Sin números y sin escena: es pensamiento. Funciona cuando la idea es contraintuitiva.
*Estructura:* la creencia común → por qué no es así → qué es en realidad → la consecuencia práctica.
*Ejemplo:* "El seguimiento no se cae por olvido. Se cae por falta de sistema."

**6. Decisión de producto.** Por qué OnMind hace algo de una manera y no de otra. Es el modo con más material sin explotar: las docs de Automatizaciones y Agenda están llenas de decisiones con una razón concreta detrás, y muchas son contraintuitivas. Pilar natural: detrás de escena.
*Estructura:* la decisión, dicha como rareza → por qué parece un error → la razón real → qué dice eso de cómo pensamos el producto.
*Semillas listas para usar* (todas verificadas en `features-onmind.md`):
- El Seguimiento 1 espera un minuto a propósito, para dejar que el contacto termine de escribir.
- La Agenda nunca escribe en tu calendario. Solo lee.
- Al conectar el calendario, OnMind no manda nada por lo de hoy ni lo de ayer.
- Un lead nuevo no recibe mensajes de categoría hasta los 30 días.
- Un nombre suelto en el título no alcanza para vincular el contacto.
- Despintar el evento frena el mensaje, incluso un minuto antes.
- "Ok" y un emoji no cuentan como respuesta.
- En el Kanban solo se puede arrastrar a Finalizado.

#### Elegir tema

Con el modo elegido, proponé **2-3 temas concretos** para ese modo, sin duplicar lo publicado o programado. Cruzá con las tres áreas del producto (mensajes programados, Automatizaciones, Agenda) para variar el sujeto: si los últimos videos hablaron de la cartera, este es un buen momento para la pauta o la agenda.

Confirmá modo + pilar + tema con el usuario antes de avanzar.

### Paso 3: Reunir la materia prima

**Qué traer depende del modo.** Este paso es condicional: no todos los videos necesitan datos.

#### Si el modo es Datos

Traé los números desde la DB del producto:

```bash
.claude/skills/crear-video-narrado/scripts/fetch-product-stats.sh --days 90
```

Defaults: team `team-sedes`, agente spotlight `martin-sedes-inmobiliaria`, ventana 90 días. Flags: `--team <slug>`, `--client <slug>`, `--days <N>`.

Salida JSON. Bloques de **mensajes programados y cartera**:
- **`summaryInRange`** — agentes activos, contactos del team, mensajes enviados, tasa de respuesta agregada, errores en el rango
- **`summaryHistorical`** — totales desde el inicio (primer mensaje enviado, total acumulado, tasa de respuesta histórica, mensajes pendientes futuros)
- **`messagesSentByType`** — desglose por tipo (`CATEGORY`, `SPECIAL_DATE_*`, `CLOSING_DATE`, `CUSTOM`, `EVENT`), en rango e histórico
- **`ranking`** — agentes del team ordenados por mensajes enviados, con tasa de respuesta individual
- **`spotlightAgent`** — el agente vitrina con detalle: contactos por categoría, distribución de closing dates, mensajes pendientes a 7/30/365 días, plantillas configuradas y frecuencia (`messagesPerYear`) por categoría

Bloques de **Automatizaciones** (`automations.team` y `automations.spotlight`):
- **`rules`** — reglas totales, activas y archivadas
- **`leads`** — total, creados en el rango, por estado (`NUEVO` / `EN_SEGUIMIENTO` / `CONVERSANDO` / `FINALIZADO`) y motivo de finalización
- **`followUps`** — Seguimiento 1 y 2 enviados, `conversationRate` (de los que recibieron el Seguimiento 1, cuántos terminaron conversando) y `convertedWithoutFollowUp2`
- **`arrivalTime`** — cuándo llegan las consultas: histograma `byHourOfDay`, `lateNight` (medianoche a 6) y `outsideBusinessHours`

Bloques de **Agenda** (`agenda.team` y `agenda.spotlight`):
- **`connections`** — conexiones a Google Calendar, activas y con color activador elegido
- **`eventTypes`** — tipos activos, cuántos con confirmación y cuántos con seguimiento prendidos
- **`events`** — sincronizados, pintados, con contacto vinculado, con segunda persona, de día completo, y `unresolvedApprox`
- **`messages`** — enviados, respondidos, tasa de respuesta, cancelados, pendientes, `sentOnWeekend` y desglose `byKind` (confirmación vs seguimiento)

Y **`productWide`**: adopción de las dos features en todas las cuentas activas, sin nombres (cuántas cuentas tienen reglas, leads totales, calendarios conectados, eventos sincronizados). Útil cuando el team de referencia tiene pocos datos propios de una feature.

Reglas para usar esos datos:
- **Atribución correcta:** el JSON deja claro si un número es del team, de un agente o de todo el producto (`productWide`), y sobre qué período. No mezclar niveles.
- **"Mensajes enviados" ya no son todos mensajes programados.** Desde que existe la Agenda, los totales incluyen los `EVENT`. Si el video habla de mensajes de categoría, usá `messagesSentByType`, no el total.
- **Leé los `caveat` del JSON.** Algunas métricas los traen porque son fáciles de malinterpretar. `outsideBusinessHours` es el caso claro: la ventana comercial es apenas el 30% de la semana, así que el azar puro ya daría ~70% "fuera de hora". Ese porcentaje solo no es un hallazgo. Para contenido usá `byHourOfDay` o `lateNight`, que son específicos y no dependen del baseline.
- **Benchmarks de mercado:** el script NO trae datos externos. Si comparás, sé conservador: rangos en vez de números exactos ("menos del 20%", "1 de cada 5") salvo fuente verificable.
- **Redondeos para narración:** 7.008 → "más de 7.000", 50.1% → "1 de cada 2". El TTS fluye mejor y deja margen ante variaciones.
- **Los datos cambian:** correr el script de nuevo si pasaron días entre la decisión y el render. Anotar la fecha del snapshot en el `meta.md`.
- **Si el número que necesitás no está, no lo inventes:** cambiá de ángulo o cambiá de modo.

#### Si el modo es Mecánica o Decisión de producto

La materia prima es **cómo funciona el producto de verdad**. Leé, en este orden:

1. [`../crear-pieza/context/features-onmind.md`](../crear-pieza/context/features-onmind.md) — el mapa completo con los hechos verificables
2. La doc real del producto si necesitás un detalle que no está ahí:
   - `/home/raphael/desarrollo/onmind/src/app/dash/[slug]/docs/page.tsx`
   - `/home/raphael/desarrollo/onmind/src/components/docs/agenda-section.tsx` (Agenda vive aparte)

**Precisión obligatoria.** En estos dos modos el video *es* la mecánica: si la contás mal, el video está mal. Cada afirmación tiene que estar respaldada. Si algo no está documentado, no lo deduzcas del código ni lo supongas: elegí otro ángulo.

#### Si el modo es Escena, Dos caminos o Concepto

No hace falta traer nada de la DB. La materia prima es el oficio: lo que le pasa a un agente inmobiliario en un día normal.

Reglas para que no se vuelva genérico:
- **Detalles concretos, no adjetivos.** "Sábado, nueve de la mañana, tres visitas" funciona; "un día ajetreado" no.
- **Una sola situación.** No acumules ejemplos: elegí uno y quedate ahí.
- **Nada inventado como si fuera real.** Podés narrar una situación típica, pero no atribuirla a un cliente concreto ni citar a nadie. Si suena a testimonio, está mal.
- **Sin números de relleno.** Si no hay dato, no lo aproximes: el modo se sostiene sin él.
- Igual leé `features-onmind.md` antes del cierre, porque ahí es donde aparece OnMind y tiene que aparecer haciendo algo que realmente hace.

### Paso 4: Drafterar el guion

Duración objetivo: **30 a 75 segundos hablados**, según el modo. Escena y Concepto suelen cerrar en 35-45s; Mecánica y Decisión de producto necesitan más aire (50-75s) porque explican algo.

La estructura general es siempre la misma, y **la sección del medio cambia según el modo** (ver el Paso 2):

```
[INTRO ~3-5s]
Hook claro y específico que define de qué se va a hablar.

[CUERPO ~25-60s]
Según el modo: el número desglosado / los pasos / la escena /
los dos caminos / el argumento / la razón detrás de la decisión.

[CIERRE ~3-5s]
Reformulación o lección. Frase memorable.
```

Reglas del guion:
- **Texto plano sin markdown.** Saltos de línea para guiar pausas naturales del TTS.
- **Sin palabra "CRM".** Sin guion largo.
- **Nombres propios del producto sí:** "Automatizaciones", "Agenda", "leads", "pauta" se dicen cuando el video habla de esa feature (ver excepción en el brand guide).
- **Pronunciación de números:** escribir los importantes en palabras ("setecientos cuarenta y cinco" en vez de "745") para que el TTS los pronuncie limpio. Porcentajes y números chicos pueden ir como dígitos si fluyen mejor.
- **Densidad:** no más de 1 idea nueva cada 3-5 segundos. En modo Datos, no más de 1 dato cada 3-5 segundos.
- **Pausas con `<break time="Xs" />`:** ElevenLabs `multilingual_v2` respeta este tag (max 3s). Los saltos de línea por sí solos NO generan pausas marcadas. Convenciones probadas:
  - **`<break time="0.4s" />`** o **`0.5s`** entre frases dentro del mismo bloque conceptual
  - **`<break time="1.0s" />`** a **`1.2s`** entre escenas / cambios de idea
  - **`<break time="1.5s" />`** antes de un dato clave o un beat dramático
  - Sin breaks → la voz sale apurada, los visuales no tienen tiempo de respirar
  - Cada break suma a la duración del audio total

Mostrá el guion al usuario y esperá feedback. Iterar hasta aprobación.

### Paso 5: Crear el folder del video

Una vez aprobado el guion:

```bash
SLUG="YYYY-MM-DD-tema-corto"   # ej: 2026-05-05-agente-real
FOLDER="content/videos-narrados/examples/$SLUG"
mkdir -p "$FOLDER"
echo "<guion final>" > "$FOLDER/script.txt"
```

El SLUG debe ser:
- Fechado (YYYY-MM-DD de hoy en zona Uruguay)
- Slug breve descriptivo del tema (3-5 palabras separadas por guiones)

### Paso 6: Generar voz TTS

```bash
node .claude/skills/crear-video-narrado/templates/scripts/tts.mjs \
  s4W8kh4jMEsHFHA7NqXQ \
  "$FOLDER/script.txt" \
  "$FOLDER/voz.mp3"
```

Voice ID por defecto: `s4W8kh4jMEsHFHA7NqXQ` (español, plan Starter de ElevenLabs).

Después chequeá la duración:

```bash
docker run --rm -v "$FOLDER:/work" onmind-hyperframes:local \
  ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 /work/voz.mp3
```

Pedí al usuario que escuche `voz.mp3`. Si la entonación o velocidad no funcionan, sugerí editar el script (no cambiar la voz salvo razón fuerte). Iterar hasta aprobación.

### Paso 7: Elegir y enlazar música

Leé el catálogo:

```bash
cat content/videos-narrados/library-music/INDEX.md
```

Tracks disponibles:
- `01-tech-modern.mp3` — datos duros, métricas, "Apple keynote"
- `02-cinematic.mp3` — historias de logro, transformación
- `03-lofi-warm.mp3` — historias humanas, "detrás de escena"

**Política:** reusar tracks. NO regenerar salvo que el usuario lo pida explícitamente. Para evitar repetir consecutivamente, mirá los `meta.md` de los últimos 2-3 videos y elegí uno distinto si es posible.

Enlazar (NO copiar) el track elegido:

```bash
TRACK="01-tech-modern.mp3"  # según mood
ln -sf "../../library-music/$TRACK" "$FOLDER/musica.mp3"
```

**Si el audio de voz dura más que el track de música** (los tracks son de 38-42s; videos largos con muchos breaks pueden superarlo): en vez de enlazar, generar una versión loopeada del track con ffmpeg:

```bash
docker run --rm --user "$(id -u):$(id -g)" \
  -v "$(pwd)/content/videos-narrados:/src" \
  -v "$(pwd)/$FOLDER:/work" \
  -w /work onmind-hyperframes:local \
  ffmpeg -y -stream_loop 1 -i /src/library-music/$TRACK \
  -t 76 -c:a libmp3lame -b:a 192k musica.mp3
```

(`-stream_loop 1` repite el track 1 vez extra = 2 reproducciones; `-t 76` trunca al largo deseado, que debe ser ≥ voz + 4s para tail). El mix-audio.sh aplica fade-out al final, lo que disimula el corte.

Si se necesita música nueva, ver [references/music.md](references/music.md).

### Paso 8: Mezclar voz + música

```bash
.claude/skills/crear-video-narrado/templates/scripts/mix-audio.sh \
  "$FOLDER/voz.mp3" "$FOLDER/musica.mp3" "$FOLDER/mezcla.mp3"
```

Defaults: voz delay 2s, música a 0.30 (~ -10.5dB), fade-out 2s al final.

Pedí al usuario que escuche `mezcla.mp3`. Ajustes típicos:
- Música muy alta → bajar volumen (cuarto argumento, ej: `0.20`)
- Música muy baja → subir (`0.40`)
- Voz muy pegada al inicio → aumentar delay (cuarto argumento, ej: `2500`)

### Paso 9: Forced Alignment para timestamps

```bash
node .claude/skills/crear-video-narrado/templates/scripts/align.mjs \
  "$FOLDER/voz.mp3" "$FOLDER/script.txt" "$FOLDER/timestamps.json"
```

Esto te da el timestamp de cada palabra. **CRÍTICO** para sincronizar visuales con el audio.

Después medí los silencios reales, que es otra cosa distinta y también la vas a necesitar:

```bash
ffmpeg -hide_banner -i "$FOLDER/voz.mp3" -af silencedetect=noise=-40dB:d=0.45 -f null - 2>&1 \
  | grep -E "silence_start|silence_end"
```

**Por qué hacen falta las dos cosas:** el `end` de la última palabra antes de un `<break>` se come casi todo el break, así que reporta un final que ya está metido dentro del silencio (medido: un break de 1.5s infla el `end` +1.38s). El alignment sirve para sincronizar apariciones **dentro** de una escena; para decidir **dónde cortar** entre escenas se usan las ventanas de `silencedetect`. Ver regla 2b de [references/composition.md](references/composition.md).

### Paso 10: Componer la composición HTML

Lee referencias en orden:
1. [references/composition.md](references/composition.md) — patrones probados
2. `templates/composition-base.html` — esqueleto
3. Mirá los `index.html` de **2-3 ejemplos previos** en `content/videos-narrados/examples/*/` para ver patrones reales que funcionaron

Reglas críticas (ya validadas con render):
- **Resolución:** 1080x1920 (9:16)
- **Duración:** longitud de la mezcla + 2-4s de tail visual. `data-duration` del root y del audio deben coincidir con esta duración total.
- **CRÍTICO — Offset de 2 segundos en timings visuales:**
  - El forced alignment (`timestamps.json`) reporta tiempos sobre `voz.mp3` puro, que arranca en `0.0s`
  - La pista de audio del video es `mezcla.mp3`, donde la voz arranca a **`2.0s`** (delay aplicado por `mix-audio.sh` para que la música arranque sola)
  - **Todos los `showScene`, `hideScene`, `tl.from`, `tl.to`, count-ups, etc. deben usar `tiempo_voz + 2.0`** como timestamp
  - Olvidarte de esto = los visuales aparecen 2s antes que la voz correspondiente. Es el bug más fácil de cometer.
  - Si en algún momento cambian el delay en `mix-audio.sh` (4to argumento), ajustar el offset proporcionalmente.
- **CRÍTICO — Nunca solapes dos escenas.** Todas ocupan el mismo lugar de la pantalla (`position: absolute; inset: 0`, contenido centrado), así que un solape no se ve como un crossfade: se ve como dos textos encimados y ninguno legible. Usá el helper `swapScene(saliente, entrante, t)` de `composition-base.html` en vez de encadenar `hideScene` + `showScene` a mano. Si igual los calculás por separado, verificá para cada par que `t_show >= t_hide + dur_hide`. Ojo con el default: `hideScene` dura 0.4s, así que un `showScene` 0.1s después del `hideScene` **se pisa 0.3s**.
- **Sin emojis.** Tipografía + accentos geométricos (barras teal, divisores)
- **Hold time:** datos clave deben quedar visibles 2-3 segundos DESPUÉS del count-up. Si la voz pasa al siguiente tema antes, mantener el dato visible.
- **Tail post-voz: no lo calcules con el `end` del alignment.** Ese `end` absorbe el `<break>` que viene después (un break de 1.5s lo infla +1.38s), así que `end + 1.0` te deja cortando hasta 2.5s tarde, con la voz del bloque siguiente ya sonando. El cambio de escena va **dentro de una ventana de silencio medida con `silencedetect`** (Paso 9), arrancando ~0.15s después del `silence_start`, y la ventana tiene que dar para el `swapScene` completo.
- **Combinar escenas relacionadas.** Si hay dos datos seguidos en el guion, ponerlos en la misma pantalla acumulando, no en escenas separadas que se cortan.
- **Outro siempre con `@OnMindApp`** y al menos 2-3s de aire al final para Instagram (loop seamless).

Escribí `$FOLDER/index.html` adaptando el base. Después:

```bash
# Copiar boilerplate de hyperframes (necesario para lint/render)
cp experimentos/hyperframes/onmind-explainer/{hyperframes.json,meta.json,package.json,AGENTS.md,CLAUDE.md} "$FOLDER/"
# Editar meta.json con el slug correcto
```

(En una iteración futura conviene extraer estos archivos a templates del skill — por ahora se reusan los de los experimentos.)

### Paso 11: Lint y render

Lint primero:

```bash
PROJECT="examples/$SLUG" \
  experimentos/hyperframes/run.sh lint
```

(Wrapper espera proyecto bajo `experimentos/hyperframes/<dir>`. Para usar `content/videos-narrados/examples/...` hay que ajustar el wrapper o usar un comando docker directo. Ver [references/rendering.md](references/rendering.md).)

Render:

```bash
PROJECT="examples/$SLUG" \
  experimentos/hyperframes/run.sh render
```

Verificá que se generó `$FOLDER/output.mp4`.

Pedí al usuario que mire el video. Iterar la composición si hace falta.

### Paso 12: Generar thumbnail

Capturar un frame visualmente fuerte (típicamente cuando aparece el dato más impactante):

```bash
docker run --rm --user "$(id -u):$(id -g)" -v "$FOLDER:/work" -w /work onmind-hyperframes:local \
  ffmpeg -y -ss <segundos> -i output.mp4 -frames:v 1 -q:v 2 thumbnail.jpg
```

Elegí el `<segundos>` mirando el script y los timestamps: el momento en que el número grande está completo y centrado.

### Paso 13: Crear meta.md y caption.md

`$FOLDER/meta.md` con frontmatter (ver `examples/2026-05-05-agente-real/meta.md` como referencia).

**`mode` y `subject` son obligatorios:** son los campos que lee el Paso 1 del próximo video para no repetir. Si los omitís, la rotación deja de funcionar.

```yaml
---
slug: 2026-05-05-tema-corto
title: Título descriptivo
pillar: producto | educacion | dolor | detras_de_escena
mode: datos | mecanica | escena | dos-caminos | concepto | decision-producto
subject: cartera | seguimiento | pauta | agenda | oficio | producto
date: YYYY-MM-DD
duration_sec: 38
voice_id: s4W8kh4jMEsHFHA7NqXQ
music_track: 01-tech-modern.mp3
hook: Frase de gancho
status: draft
---

# Título

## Contexto
...

## Datos clave
...

## Estructura narrativa
...
```

`$FOLDER/caption.md` con caption + hashtags. Seguí EXACTAMENTE las reglas de `crear-pieza` Paso 4:
- Hook en primeros 125 chars
- Framework: Hook→Story→Lesson, Problem→Agitate→Solve, etc.
- CTA permitido (Comentá / Guardá / DM) — NUNCA prometer deliverable
- 5 hashtags incluyendo `#inmobiliaria #gestiondeclientes #onmind`
- Sin "CRM", sin guion largo

Estructura `caption.md`:

```markdown
## Caption

<texto del caption>

## Hashtags

#inmobiliaria #gestiondeclientes #onmind #tag4 #tag5
```

Confirmar caption con el usuario antes de seguir.

### Paso 14: Registrar en la DB

```bash
node .claude/skills/crear-video-narrado/scripts/save-video-narrado.mjs \
  "content/videos-narrados/examples/$SLUG"
```

El script:
1. Crea el Template HYPERFRAMES si no existe
2. Sube `output.mp4` y `thumbnail.jpg` a Vercel Blob
3. Crea la Piece con status `GENERATED` (NO `DRAFT` — el asset ya está rendereado)
4. Crea Generation activa con las URLs

Devuelve el slug y la URL del dashboard. Mostrarlo al usuario.

### Paso 15: Confirmar resultado

Resumen final al usuario:

```
✓ Video creado y registrado

📁 Archivos:    content/videos-narrados/examples/<slug>/
🎬 Video:       <slug>/output.mp4
🖼  Thumbnail:   <slug>/thumbnail.jpg
📊 DB:          Pieza en estado GENERATED, lista para aprobar
🔗 UI:          https://dev.onmindcrm.com/dashboard/piezas/<slug>

Próximos pasos:
1. Revisar la pieza en la UI
2. Aprobar (la pieza pasa a estado APPROVED)
3. Programar publicación o publicar ahora desde la UI
```

## Reglas importantes

- **Comunicarse siempre en español rioplatense** con el usuario
- **Cada paso requiere confirmación** — no avanzar sin que el usuario apruebe
- **Elegir el modo antes que el tema.** Es lo que evita que todos los videos se parezcan
- **Rotar:** modo distinto a los últimos 2, sujeto distinto a los últimos 3, modo Datos como mucho 1 de cada 3
- **Un video sin datos es un video completo.** No metas números de relleno para que "parezca" sólido: si el modo no los pide, no van
- **Reusar música del library** salvo pedido explícito de regenerar
- **Leer ejemplos previos** antes de componer (no inventar patrones desde cero)
- **Conservador con claims**: si un dato no es 100% atribuible, suavizalo ("menos del X%" en lugar de "exactamente Y%")
- **La mecánica del producto no se deduce**: sale de `features-onmind.md` o de la doc real. Si no está documentada, cambiá de ángulo
- **Sin emojis** en visuales, **sin "CRM"** en texto, **sin guion largo** en ningún lado
- **Una pieza a la vez.** Si el usuario pide múltiples, hacer una completa y después la siguiente

## Recursos del skill

- [`references/voice.md`](references/voice.md) — voice IDs, settings TTS, regeneración
- [`references/music.md`](references/music.md) — política library, regeneración con prompts custom
- [`references/composition.md`](references/composition.md) — patrones HyperFrames probados (escenas, count-ups, transitions, hold times)
- [`references/rendering.md`](references/rendering.md) — workflow Docker, lint, render, troubleshooting
- [`templates/`](templates/) — Dockerfile, run.sh, scripts utilitarios, composition-base.html

## Ejemplos para referencia

Cada video terminado en `content/videos-narrados/examples/` es un ejemplo. Empezar por leer:
- `2026-05-05-agente-real/` — primer video, datos de un agente real (Martín Sedes anonimizado)
