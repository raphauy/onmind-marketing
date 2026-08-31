# Composition — Patrones HyperFrames probados

## Recurso obligatorio antes de empezar

Invocar el skill `hyperframes` antes de escribir cualquier composición:

```
/hyperframes
```

Ese skill (instalado en `.claude/skills/hyperframes/`) tiene las reglas exactas del framework: `data-*` attributes, `class="clip"`, registro en `window.__timelines`, transiciones, etc. ESTE doc complementa con patrones específicos de OnMind.

## Reglas críticas validadas en POC

Reglas sacadas de iteración real con feedback del usuario en sesión inicial:

### 0. CRÍTICO — Offset de +2 segundos en todos los timings

**El bug más fácil de cometer y el más difícil de detectar mirando el output.**

- `timestamps.json` (forced alignment) reporta tiempos sobre `voz.mp3` puro — la voz empieza en `~0.0s`
- La pista de audio del video es `mezcla.mp3`, donde `mix-audio.sh` aplicó `adelay=2000` a la voz para que la música arranque sola. La voz arranca a **`2.0s`**
- Por lo tanto **TODOS los timings de la timeline GSAP deben usar `tiempo_voz_pura + 2.0`**:

```js
// MAL: usar timestamps del JSON directo
showScene("s0", 0.3);  // visual aparece a 0.3s del video, pero la voz arranca a 2.0s
// Resultado: visual va 2s adelantado, el espectador ve cambios sin escuchar nada

// BIEN: sumar offset +2
showScene("s0", 2.3);  // visual aparece cuando arranca la voz "OnMind..."
```

Aplica a: `showScene`, `hideScene`, `tl.from`, `tl.to`, count-ups, fade-ins de chips, todo lo que tenga timestamp.

Si en algún momento se cambia el delay (4to argumento de `mix-audio.sh`, default `2000` ms), ajustar el offset proporcionalmente.

**Síntoma del bug:** el usuario reporta que "la parte visual va adelantada", o que cuando el audio recién arranca, el video ya lleva 2 segundos.

### 1. Sin emojis en visuales
Los emojis (📝 🏷️ etc) le quitan profesionalismo a B2B. Reemplazar con:
- Tipografía bold + barra teal vertical a la izquierda
- Números grandes (01, 02, 03) como indicadores de paso
- Divisores horizontales sutiles (`#d1d5db`, 1px height)

### 2. Hold time generoso en datos clave
Después de un count-up, el número debe quedar visible **2-3 segundos** antes de transicionar. Si la voz pasa al siguiente tema antes, mantener el dato visible — el oyente está procesándolo.

**Mal:** count-up de 745 termina a 11.3s, escena se va a 12.0s. Visible solo 0.7s.
**Bien:** count-up termina a 11.3s, escena se va a 13.0s. Visible 1.7s.

### 2b. Tail post-voz: el `end` del forced alignment MIENTE

El `hideScene` de cada escena debe ocurrir **después de que la voz de esa escena dejó de sonar**, con un tail de ~1.0s. El problema es de dónde sacás ese momento.

**El `end` de la última palabra antes de un `<break>` se come casi todo el break.** El alignment estira la palabra hasta cerca del próximo sonido, así que reporta un final que ya está bien metido dentro del silencio. Medido en `2026-08-31-un-color-dos-mensajes`, comparando el alignment contra `silencedetect`:

| Palabra | `<break>` que sigue | Desfasaje del `end` |
|---|---|---|
| `lee.` | 1.5s | **+1.38s** |
| `WhatsApp.` | 1.2s | **+1.16s** |
| `está.` | 0.5s | +0.43s |
| `color.` | 0.6s | +0.33s |
| resto (breaks de 0.4-0.6s) | | +0.02 a +0.12s |

El desfasaje **es prácticamente la duración del break**. Cuanto más largo el break, más miente.

**Por qué importa.** Si ponés el hide en `end_alignment + 1.0`, en un break de 1.5s estás cortando en `fin_real_de_voz + 1.5 + 1.0`, o sea 2.5s tarde. Para entonces la voz del bloque siguiente ya arrancó, y el `swapScene` todavía tarda 1.0s más: la escena nueva aparece cuando su narración ya lleva un rato. Es el síntoma inverso al del offset +2s, y se percibe como visual atrasado.

**Qué hacer: medir el audio, no confiar en el alignment.**

```bash
ffmpeg -hide_banner -i "$FOLDER/voz.mp3" -af silencedetect=noise=-40dB:d=0.45 -f null - 2>&1 \
  | grep -E "silence_start|silence_end"
```

(Si no tenés ffmpeg nativo: `docker run --rm -v "$FOLDER:/work" -w /work onmind-hyperframes:local ffmpeg ...`)

Eso te da las ventanas de silencio reales sobre `voz.mp3`. Sumales el offset +2.0s y ahí tenés dónde puede ir cada cambio de escena.

**La regla combinada con `swapScene`:**

- El cambio de escena va **dentro de una ventana de silencio medida**, no en `end + 1.0`.
- Un `swapScene` ocupa 1.0s con los defaults, así que la ventana tiene que ser de al menos ~1.0s. Si el silencio es más corto, bajá las duraciones del swap (`swapScene(a, b, t, 0.25, 0.3)`) en vez de invadir la voz.
- Arrancá el swap ~0.15s después del `silence_start`: deja respirar la cola de la frase sin comerse la ventana.

El `end` del alignment **sigue sirviendo** para sincronizar apariciones *dentro* de una escena (que un dato entre justo cuando se lo nombra). El problema es solo usarlo para decidir cuándo cortar.

### 3. Combinar escenas relacionadas
Si dos datos están narrativamente conectados, ponerlos en la misma pantalla acumulando, no en escenas separadas que se cortan.

**Caso real probado:** "Y ya tiene 5.559 mensajes listos... que él no va a escribir, ni pensar, ni recordar." → una sola escena con 5.559 arriba (queda fijo) + divisor + las tres palabras tachadas abajo (aparecen en cascada). NO dos escenas separadas.

### 4. Outro siempre con `@OnMindApp`
Y al menos 2-3 segundos de aire al final. Instagram loop puede cortar el último frame; el viewer necesita poder leer el handle antes de que reinicie o pase al siguiente Reel.

Texto outro estándar:
```
@OnMindApp
automatizá el vínculo con tus clientes
```

### 5. Tipografía dentro del canvas
Cuidado con tamaños grandes que se salen de los 1080px de ancho. Para texto bold con `letter-spacing: -0.025em`:
- 160px → "@OnMindApp" se sale (10 chars × ~95px)
- 132px → encaja con margen

Regla: si una palabra única tiene >9 caracteres y la querés a >120px, probar primero o reducir.

## Paleta de marca

```css
--bg: #fafafa;          /* fondo principal (NO #fff puro, suaviza) */
--text: #111;           /* texto principal */
--muted: #555;          /* texto secundario */
--teal: #007056;        /* acento principal OnMind */
--teal-soft: #e7f4f0;   /* fondo de chip @OnMindApp */
--accent-red: #b91c1c;  /* tachado, comparativos negativos */
--divider: #d1d5db;     /* divisores sutiles */
```

## Estructura de scene típica

```html
<div class="scene" id="s3">
  <div class="pretitle" id="s3-pre">Texto descriptivo arriba del dato</div>
  <div class="big-num" id="s3-num">0</div>
  <div class="post-label" id="s3-label">
    contexto <span class="muted">del número</span>
  </div>
</div>
```

Con CSS:
```css
.scene {
  position: absolute; inset: 0;
  opacity: 0;
  display: flex; flex-direction: column;
  justify-content: center; align-items: center;
  padding: 160px 90px;
  text-align: center;
}
.pretitle { font-size: 44px; font-weight: 600; color: #555; margin-bottom: 36px; }
.big-num { font-size: 380px; font-weight: 900; color: #007056;
  font-variant-numeric: tabular-nums; line-height: 0.95; letter-spacing: -0.05em; }
.post-label { font-size: 52px; font-weight: 600; margin-top: 36px; max-width: 920px; }
```

## Patrón count-up (deterministic, seekable)

```js
const counter = { v: 0 };
tl.to(counter, {
  v: 745,                    // valor final
  duration: 1.8,             // velocidad (1.5-2.5s típico)
  ease: "power2.out",
  onUpdate: function () {
    const el = document.getElementById("s3-num");
    if (el) el.textContent = Math.round(counter.v);
  },
}, 9.2);                     // timestamp de inicio (sincronizar con voz)
```

Para números muy grandes (5.559), usar `power3.out` para que arranque rápido y desacelere — visualmente más impactante.

## Patrón cambio de escena

**NUNCA solapes dos escenas.** Todas las escenas son `position: absolute; inset: 0` con el contenido centrado, así que ocupan exactamente el mismo lugar de la pantalla. Un solape no se ve como un crossfade elegante: se ve como dos textos distintos encimados y ninguno legible. La escena saliente tiene que llegar a opacidad 0 **antes** de que la entrante empiece a aparecer.

Helpers:

```js
function showScene(id, t, dur = 0.5) {
  tl.to("#" + id, { opacity: 1, duration: dur, ease: "power2.out" }, t);
}
function hideScene(id, t, dur = 0.4) {
  tl.to("#" + id, { opacity: 0, duration: dur, ease: "power2.in" }, t);
}

// Usá SIEMPRE este para cambiar de escena, en vez de calcular los tiempos a
// mano. Garantiza que la saliente terminó de irse antes de que entre la nueva.
function swapScene(saliente, entrante, t, out = 0.4, inn = 0.5) {
  hideScene(saliente, t, out);
  showScene(entrante, t + out + 0.1, inn); // +0.1s de respiro en blanco
}
```

Uso:

```js
showScene("s2", 4.1);            // primera escena entra
swapScene("s2", "s3", 7.7);      // s2 se va en 7.7, s3 entra en 8.2
swapScene("s3", "s4", 12.4);
```

**El costo en tiempo hay que preverlo.** Un `swapScene` ocupa `out + 0.1 + inn` = **1.0s** con los defaults. Ese segundo tiene que caer en una pausa de la voz, no arriba de una palabra. Buscá el `<break>` correspondiente en el guion y ubicá el swap ahí.

Si necesitás que el cambio sea más rápido porque la pausa es corta, bajá las duraciones en vez de solapar:

```js
swapScene("s5", "s6", 61.3, 0.25, 0.3);  // cambio en 0.65s, sin solape
```

**Cómo verificar antes de renderizar.** Recorré tus llamadas en orden y comprobá que para cada par se cumple `t_show >= t_hide + dur_hide`. Si usás `swapScene` siempre, se cumple solo. Los dos errores típicos al calcular a mano:

```js
// MAL: show arranca 0.1s después del hide, pero el hide dura 0.4s.
// Se pisan 0.3s.
hideScene("s1", 10.9);
showScene("s2", 11.0);

// PEOR: la entrante arranca ANTES que la saliente. Casi un segundo con
// las dos escenas a media opacidad, una arriba de la otra.
hideScene("s5", 61.3, 0.5);
showScene("s6", 61.0, 0.6);

// BIEN
swapScene("s1", "s2", 10.9);   // s1 se va 10.9→11.3, s2 entra 11.4→11.9
```

## Patrón "comparativo acumulado" (54% vs <20%)

Para destacar un dato propio contra un benchmark:

```html
<div class="scene" id="s4">
  <div class="stats">
    <div>
      <div class="pretitle">Tasa de respuesta</div>
      <div class="stat-row primary">
        <div class="num" id="s4-num">0</div>
        <div class="pct">%</div>
      </div>
    </div>
    <div class="vs-divider" id="s4-divider"></div>
    <div class="vs-block" id="s4-vs">
      <div class="vs-context">En WhatsApp marketing tradicional el promedio es de</div>
      <div class="vs-row">
        <div class="vs-prefix">menos de</div>
        <div class="vs-num">20</div>
        <div class="vs-pct">%</div>
      </div>
    </div>
  </div>
</div>
```

Timeline: el dato propio (54%) aparece primero y queda fijo. Después el divisor se dibuja con `scaleX` from 0 to 1, y el bloque de comparación entra desde abajo. Ambos co-existen visualmente para reforzar el contraste.

Color benchmark: rojo `#b91c1c` para que el ojo lo lea como "lo malo" y el teal del dato propio como "lo bueno".

## Patrón "cascada de palabras tachadas"

Para frases tipo "no va a escribir, pensar, ni recordar":

```html
<div class="actions">
  <div class="action" id="act-1">escribir</div>
  <div class="action" id="act-2">pensar</div>
  <div class="action" id="act-3">recordar</div>
</div>
```

```css
.action {
  font-size: 92px; font-weight: 800;
  color: #b91c1c;
  text-decoration: line-through;
  text-decoration-thickness: 8px;
  text-decoration-color: #b91c1c;
}
```

```js
tl.from("#act-1", { opacity: 0, x: -40, duration: 0.4, ease: "power3.out" }, 31.5);
tl.from("#act-2", { opacity: 0, x: -40, duration: 0.4, ease: "power3.out" }, 32.3);
tl.from("#act-3", { opacity: 0, x: -40, duration: 0.4, ease: "power3.out" }, 33.0);
```

Sincronizar el timestamp de cada palabra con el momento exacto en que la voz la dice (ver `timestamps.json` del Forced Alignment).

## Patrones para videos sin datos

Los patrones de arriba (count-up, comparativo acumulado) asumen que hay un número grande sosteniendo la pantalla. En los modos **Mecánica, Escena, Dos caminos, Concepto y Decisión de producto** no hay número, y una escena vacía donde debería ir el `big-num` queda pobre.

Regla general: **si no hay número, el protagonista es una frase corta en tipografía grande.** No la achiques para meter más texto: cortá el texto.

### Patrón "frase protagonista"

Reemplaza al `big-num` cuando el peso lo lleva una frase. Máximo 6-7 palabras, 2-3 líneas.

```css
.hero-line {
  font-size: 96px; font-weight: 800; color: #0d3b32;
  line-height: 1.12; letter-spacing: -0.02em; max-width: 900px;
}
.hero-line .accent { color: #007056; }
```

Entrada por línea, no de golpe: da tiempo a leer y acompaña la voz.

```js
tl.from("#s2 .hero-line span", {
  opacity: 0, y: 28, duration: 0.5, stagger: 0.28, ease: "power2.out",
}, 6.4);
```

### Patrón "pasos numerados" (modo Mecánica)

Los pasos se **acumulan**, no se reemplazan: al final se ven los tres o cuatro juntos y eso es la síntesis del video.

```html
<div class="scene" id="s4">
  <div class="pretitle">Cómo la Agenda decide a quién escribirle</div>
  <div class="steps">
    <div class="step" id="s4-p1"><span class="step-n">1</span> Ponés el título</div>
    <div class="step" id="s4-p2"><span class="step-n">2</span> Pintás el evento</div>
    <div class="step" id="s4-p3"><span class="step-n">3</span> OnMind manda</div>
  </div>
</div>
```

```css
.steps { display: flex; flex-direction: column; gap: 34px; align-items: flex-start; }
.step { font-size: 58px; font-weight: 600; color: #0d3b32; opacity: 0; display: flex; gap: 24px; }
.step-n {
  font-size: 40px; font-weight: 800; color: #fff; background: #007056;
  width: 64px; height: 64px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center; flex: 0 0 auto;
}
```

Cada paso entra sobre la palabra que lo nombra en la voz (recordar el offset +2.0s):

```js
[["s4-p1", 12.3], ["s4-p2", 15.1], ["s4-p3", 18.4]].forEach(([id, t]) => {
  tl.to("#" + id, { opacity: 1, x: 0, duration: 0.45, ease: "power2.out" }, t);
  tl.from("#" + id, { x: -28 }, t);
});
```

Dejá los tres visibles **al menos 2s** después del último antes de hacer `hideScene`.

### Patrón "dos caminos" (pantalla partida)

Para el modo Dos caminos. Las dos columnas comparten el punto de partida arriba y se separan visualmente: la izquierda apagada (gris), la derecha en teal.

```css
.split { display: flex; width: 100%; gap: 0; }
.split .col { flex: 1; padding: 60px 44px; text-align: center; }
.split .col.a { color: #6b7280; }
.split .col.b { color: #0d3b32; }
.split .sep { width: 3px; background: var(--divider); align-self: stretch; }
.col .col-title { font-size: 40px; font-weight: 700; margin-bottom: 28px; opacity: 0.75; }
.col .col-body { font-size: 54px; font-weight: 600; line-height: 1.2; }
```

La columna A entra primero y se queda; la B entra después. **No las hagas entrar juntas**: el contraste se construye en el tiempo, igual que en la voz.

```js
tl.to("#col-a", { opacity: 1, duration: 0.5 }, 9.0);
tl.to("#col-b", { opacity: 1, duration: 0.5 }, 16.2);
tl.to("#col-a", { opacity: 0.35, duration: 0.6 }, 16.2);  // A se apaga cuando entra B
```

### Patrón "línea de tiempo" (modo Escena)

Para una escena que avanza en el día. Marcas de hora que se van encendiendo sobre una línea horizontal.

```css
.timeline { position: relative; width: 820px; height: 4px; background: var(--divider); }
.tick { position: absolute; top: -10px; width: 24px; height: 24px; border-radius: 50%;
        background: #d1d5db; transform: translateX(-50%); }
.tick.on { background: #007056; }
.tick-label { position: absolute; top: 34px; transform: translateX(-50%);
              font-size: 34px; font-weight: 600; white-space: nowrap; opacity: 0; }
```

Encender con `classList` desde el timeline es **no seekable**. Animá `background-color` con GSAP, que sí lo es:

```js
tl.to("#t2", { backgroundColor: "#007056", duration: 0.3 }, 11.4);
tl.to("#t2-label", { opacity: 1, y: 0, duration: 0.4 }, 11.4);
```

### Patrón "revelación por tachado"

Ya documentado más arriba como "cascada de palabras tachadas". Es el patrón natural del modo **Concepto**: mostrás la creencia común, la tachás, y aparece la idea real debajo. Úsalo cuando el guion diga "no es X, es Y".

### Qué NO hacer en videos sin datos

- **No inventes un número para llenar la pantalla.** Si el guion no lo dice, no va en el visual.
- **No pongas párrafos.** Si la frase no entra en 3 líneas de 96px, el problema es el guion, no la tipografía.
- **No dejes escenas de solo texto chico centrado.** Sin jerarquía (una frase grande + un apoyo chico) la pantalla se lee como una diapositiva.
- **No compenses con movimiento.** Más animación no reemplaza una idea: entrada simple, hold generoso, salida limpia.

## Audio track

Único `<audio>` con la mezcla:

```html
<audio
  id="audio-mezcla"
  data-start="0"
  data-duration="38"
  data-track-index="9"
  src="mezcla.mp3"
  data-volume="1"
></audio>
```

`data-track-index="9"` arbitrario alto para no chocar con tracks visuales (que típicamente usan 0-2). NO incluir `class="clip"` en audio elements.

## Anti-patterns descubiertos

| Anti-pattern | Síntoma | Solución |
|---|---|---|
| GSAP a pseudo-elementos (`::after`) | Fail silencioso, no anima | Usar elementos reales con clases CSS |
| Emojis para iconografía | Se ve poco profesional | Tipografía + accentos geométricos |
| Datos efímeros (<1s visibles) | Viewer no procesa | Hold time 2-3s post count-up |
| Escenas separadas para datos relacionados | Sensación de cortes | Combinar en una sola scene |
| Texto muy ancho (>1000px) | Se sale del canvas | `max-width: 920px` siempre |
| Outro corto (<2s) | Loop Instagram corta | Mínimo 2-3s de hold final |
| Escenas solapadas en el cambio | Dos textos encimados, ninguno legible | `swapScene()`: la saliente llega a 0 antes de que entre la nueva |

## Referencia obligatoria: ejemplos previos

Antes de componer un video nuevo, leer al menos `index.html` de los últimos 2 videos en `content/videos-narrados/examples/`. Detectar patrones de timing, layout, transitions que ya funcionaron y reusar.
