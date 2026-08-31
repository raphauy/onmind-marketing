#!/usr/bin/env bash
#
# Cron cada 2 días: invoca Claude Code en modo headless para crear un
# video narrado nuevo punta a punta (guion + TTS + mezcla + composición
# + render + thumbnail + registro en DB) y dejarlo en GENERATED.
#
# El skill tiene 6 modos narrativos y solo uno necesita datos del producto.
# El prompt fuerza la rotación de modo y de sujeto para que los videos no
# se parezcan entre sí.
#
# Programado para correr a las 08:15 los días impares del mes. Logs
# van a logs/cron-video-narrado-YYYY-MM-DD.log dentro del repo.
#
# Para agendar:
#   crontab -e
#   15 8 */2 * * /home/raphael/desarrollo/onmind-marketing/scripts/cron-crear-video-narrado.sh
#
# Para correrlo a mano ahora (el log se va llenando paso a paso, ver Verbose):
#   ./scripts/cron-crear-video-narrado.sh
#   tail -f logs/cron-video-narrado-$(date +%F).log
#
# Nota cron cada 2 días: */2 corre días 1,3,5,...,29,31. Cuando termina
# un mes con 31 días arranca el siguiente en día 1 (intervalo 1 día);
# si termina con 30 arranca en día 1 (intervalo 2 días, alineado). No es
# estrictamente cada 48hs pero es la opción más simple y predecible.
#
set -euo pipefail

# --- Entorno (cron arranca con env mínima) ---
export HOME="${HOME:-/home/raphael}"
# Resolver el bin de node desde nvm (versión más reciente instalada) y de pnpm.
# Sin esto, hooks de Claude Code que usan "node" directo fallan en cron.
NODE_BIN_DIR="$(ls -d "$HOME"/.nvm/versions/node/*/bin 2>/dev/null | sort -V | tail -1)"
export PATH="${NODE_BIN_DIR:+$NODE_BIN_DIR:}$HOME/.local/bin:$HOME/.local/share/pnpm:/usr/local/bin:/usr/bin:/bin"

PROJECT_DIR="/home/raphael/desarrollo/onmind-marketing"
LOG_DIR="$PROJECT_DIR/logs"
LOG_FILE="$LOG_DIR/cron-video-narrado-$(date +%Y-%m-%d).log"

mkdir -p "$LOG_DIR"
cd "$PROJECT_DIR"

# --- Verbose ---
# `claude -p` con salida de texto no escribe nada hasta terminar: en una corrida
# de 10-25 min el log queda mudo y no se sabe si avanza o se colgó. En modo
# verbose se usa stream-json y se filtra por format-claude-stream.py, que escribe
# una línea con hora por cada paso. El reporte final se imprime igual, completo.
#
# Se activa solo cuando hay TTY (o sea, cuando lo corrés a mano). El cron no
# tiene TTY y guarda el log compacto de siempre. Forzable con VERBOSE=1 / VERBOSE=0.
# La detección va acá arriba a propósito: más abajo el bloque redirige stdout al
# log y `[ -t 1 ]` daría falso siempre.
if [ -n "${VERBOSE:-}" ]; then
  [ "$VERBOSE" = "1" ] && VERBOSE_RUN=1 || VERBOSE_RUN=0
elif [ -t 1 ]; then
  VERBOSE_RUN=1
else
  VERBOSE_RUN=0
fi

# --- Prompt para Claude ---
# Activa /crear-video-narrado pero le pide que NO pregunte nada y
# corra los 15 pasos solo. Le da reglas extra para reducir varianza
# de calidad y abortar si algo se rompe.
read -r -d '' PROMPT <<'EOF' || true
/crear-video-narrado

MODO AUTOMATIZADO (cron, 08:15, cada 2 días). Estás corriendo solo, sin nadie del otro lado. NO hagas ninguna pregunta, NO esperes confirmaciones en NINGUNO de los 15 pasos del skill. Tomá vos todas las decisiones y avanzá hasta registrar la pieza en la DB.

Reglas críticas para esta corrida:

1. SEGUÍ EL FLUJO COMPLETO del SKILL.md (pasos 1 al 15). No te saltees pasos técnicos (TTS, alignment, render, thumbnail, save-video-narrado).

2. ELECCIONES POR DEFECTO sin preguntar:
   - Modo narrativo: elegilo PRIMERO, antes que el tema, siguiendo las reglas de rotación del Paso 2 del skill. Leé el mode y el subject de los meta.md de los últimos 4 videos. No repitas el modo de los últimos 2, no repitas el sujeto de los últimos 3, y el modo "datos" como mucho 1 de cada 3 videos. Los videos viejos sin campo mode contalos como modo datos.
   - Pilar: el sugerido por content-status.ts (más atrasado vs target), salvo que el modo elegido pida otro (decision-producto va naturalmente a detrás de escena).
   - Tema: uno concreto que NO esté ya publicado/programado y que NO repita los temas de los últimos 3 videos narrados. Rotá también el área del producto: mensajes programados, Automatizaciones (leads de pauta) y Agenda (Google Calendar). Las features nuevas están casi sin usar, dales prioridad.
   - Materia prima según el modo (Paso 3 del skill):
     * modo datos → corré fetch-product-stats.sh con defaults (team-sedes, martin-sedes, 90d). Cubre mensajes programados, Automatizaciones (bloque automations) y Agenda (bloque agenda), más productWide con la adopción en todas las cuentas. Respetá los campos caveat del JSON: hay métricas que se malinterpretan solas. Si el dato que necesitás no está, NO inventes: cambiá de ángulo o de modo.
     * modo mecanica o decision-producto → leé .claude/skills/crear-pieza/context/features-onmind.md y, si falta un detalle, la doc real del producto. Precisión total: si algo no está documentado, cambiá de ángulo.
     * modo escena, dos-caminos o concepto → no traigas datos. Cero números de relleno.
   - Voz: voice ID default (s4W8kh4jMEsHFHA7NqXQ). No regeneres voces.
   - Música: elegí del library (01-tech-modern / 02-cinematic / 03-lofi-warm) según mood del guion. NUNCA regeneres música. Evitá repetir el track de los últimos 2 videos (mirá los meta.md).

3. COMPOSICIÓN HTML — es la parte más frágil. Para reducir varianza:
   - Antes de escribir el index.html, leé references/composition.md completo y el index.html de los 2 ejemplos previos más recientes en content/videos-narrados/examples/.
   - Tomá UNO de ellos como base estructural (escenas, layout, animaciones) y adaptá texto + timestamps al guion nuevo. NO inventes patrones nuevos.
   - Si el modo no es "datos", NO uses count-ups ni números grandes: usá los patrones sin datos de composition.md (frase protagonista, pasos numerados, dos caminos, línea de tiempo, tachado). Y no metas un número inventado para llenar la pantalla.
   - Respetá obligatoriamente el offset +2.0s entre timestamps.json y los tiempos visuales. Es el bug más fácil de cometer.
   - Para decidir DÓNDE cortar entre escenas no uses el end del forced alignment: absorbe el <break> que sigue y te deja cortando tarde. Corré silencedetect sobre voz.mp3 (Paso 9) y ubicá cada cambio dentro de una ventana de silencio real. El alignment sí sirve para sincronizar apariciones dentro de una escena.
   - NUNCA solapes dos escenas: usá el helper swapScene(saliente, entrante, t) y no encadenes hideScene + showScene a mano. Las escenas ocupan el mismo lugar de la pantalla y cualquier solape se ve como dos textos encimados. Antes de renderizar, recorré tus cambios de escena y verificá que en cada par se cumpla t_show >= t_hide + dur_hide.
   - Sin emojis.

4. SI ALGO FALLA (TTS, render, ffmpeg, save-video-narrado) reportá el error con el comando que falló y ABORTÁ. No improvises ni intentes workarounds raros. Es preferible dejar el folder a medio crear que romper algo en la DB.

5. El meta.md tiene que llevar SIEMPRE los campos mode y subject en el frontmatter. Sin eso, la rotación del próximo video no funciona.

6. AL FINAL imprimí un resumen breve: modo, sujeto, pilar, tema, slug, duración, track de música, URL del dashboard.

Arrancá ya con el Paso 1.
EOF

# --- Invocación con timeout de seguridad ---
{
  echo "============================================================"
  echo "Corrida: $(date -Iseconds)"
  echo "PROJECT_DIR: $PROJECT_DIR"
  echo "============================================================"

  # 25 min de margen sobre los ~10 min reales esperados.
  # `< /dev/null`: el prompt va por argumento, no por stdin. Sin esto claude
  # espera 3s a ver si le llega algo y deja un warning en el log.
  if [ "$VERBOSE_RUN" = "1" ]; then
    timeout 25m claude -p "$PROMPT" --permission-mode bypassPermissions \
      --output-format stream-json --verbose < /dev/null \
      | python3 "$PROJECT_DIR/scripts/format-claude-stream.py"
  else
    timeout 25m claude -p "$PROMPT" --permission-mode bypassPermissions < /dev/null
  fi

  echo
  echo "------------------------------------------------------------"
  echo "Fin OK: $(date -Iseconds)"
} >> "$LOG_FILE" 2>&1

exit 0
