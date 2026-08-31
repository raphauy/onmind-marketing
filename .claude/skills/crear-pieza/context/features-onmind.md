# OnMind — Mapa de features para creación de contenido

Fuente de verdad de **qué hace el producto y cómo**, para que ningún skill invente mecánicas.
Última actualización: 2026-08-31.

Cuando necesites un detalle que no está acá, leelo del Centro de Ayuda del producto (es la doc real que ve el cliente) y **no lo deduzcas**:

- Secciones generales: `/home/raphael/desarrollo/onmind/src/app/dash/[slug]/docs/page.tsx`
- Agenda (vive aparte, la usan el docs y la ayuda propia de la Agenda): `/home/raphael/desarrollo/onmind/src/components/docs/agenda-section.tsx`

---

## Las tres áreas que generan mensajes

OnMind manda WhatsApps por vos en tres momentos distintos del ciclo del cliente. Sirve tenerlas separadas en la cabeza porque **son tres dolores distintos** y dan contenido distinto.

| | **Mensajes programados** | **Automatizaciones** | **Agenda** |
|---|---|---|---|
| Momento | Entre operaciones, todo el año | Cuando alguien consulta por una pauta | Alrededor de un evento del calendario |
| Lo dispara | La categoría del contacto + fechas propias | Un mensaje del contacto que menciona el texto de la pauta | Pintar un evento de Google Calendar con el color activador |
| Qué manda | Mimos y recordatorios del negocio | Bienvenida + recordatorio | Confirmación antes + seguimiento después |
| Quién es el contacto | Un cliente que ya conocés | Alguien que recién aparece | Alguien con quien tenés algo agendado |

---

## 1. Mensajes programados (el núcleo original)

**Cómo funciona:** el negocio configura plantillas y categorías de contacto. Cada categoría define **cuántos mensajes por año** recibe quien esté adentro y con qué plantillas, rotando. Con eso OnMind genera de una todos los mensajes del año para cada contacto. No se programan uno por uno.

**Hechos verificables:**

- Los mensajes de categoría salen **solo en días hábiles**: saltean fines de semana y feriados.
- Cumpleaños, fechas globales, fechas de cierre y mensajes personalizados salen en **la fecha exacta**, sin importar el día de la semana.
- Un contacto empieza a recibir mensajes de categoría **a los 30 días** de que se le asigna, no antes. La espera vuelve a cero cada vez que se le cambia la categoría, venga de donde venga (a mano, importación o automatización de pauta). La cantidad anual no baja: se reparte en lo que queda del período.
- Las plantillas aceptan variables: `{nombre}`, `{apodo}`, `{empresa}`, entre otras.

**Qué NO hace:** no responde conversaciones, no interpreta lo que contesta el cliente, no vende.

---

## 2. Automatizaciones (leads de pauta)

**Cómo funciona:** cada regla representa una pauta de Meta Ads. Cuando alguien escribe por WhatsApp un mensaje que contiene el texto disparador de la regla, OnMind crea un lead, le aplica categoría y etiquetas, y arranca dos seguimientos automáticos. Todo se ve en un tablero con vista Kanban y vista Tabla.

**El flujo, en orden:**

1. El contacto escribe y su mensaje contiene el texto disparador. Se crea el lead en estado **Nuevo**.
2. Al minuto (configurable) sale el **Seguimiento 1**: la bienvenida con el link y la info de la propiedad. El lead pasa a **En seguimiento**.
3. Si no responde, a las 48 h (configurable) sale el **Seguimiento 2**, siempre entre las 10:00 y las 19:00 hora Uruguay.
4. Si responde algo real, el lead pasa a **Conversando** y los seguimientos pendientes se cancelan.
5. Cuando no queda nada por hacer, el lead va a **Finalizado**, a mano o solo si se agotaron los seguimientos sin respuesta.

**Hechos verificables (varios son buen material narrativo):**

- **El Seguimiento 1 espera un minuto a propósito:** es una ventana de silencio para dejar que el contacto termine de escribir todo lo que quiere decir antes de contestarle.
- **El Seguimiento 1 sale siempre**, aunque vos ya estés conversando con el contacto o le hayas respondido a mano. Si consulta por una segunda propiedad en pauta, le llega la info de esa segunda propiedad igual.
- **El Seguimiento 2 sí respeta horario:** si las 48 h caen de madrugada, se pospone al día siguiente entre 10:00 y 10:30, repartido al azar para que no salgan todos en el mismo minuto. Fines de semana y feriados cuentan como días hábiles.
- **Baja interacción:** si el contacto contesta "ok", "gracias" o un emoji, el lead NO pasa a Conversando. Los emojis solos y los mensajes de hasta 3 caracteres se reconocen solos; la lista de palabras es configurable.
- **El texto disparador no distingue mayúsculas ni acentos** y alcanza con que aparezca como parte del mensaje.
- **Si menciona una segunda pauta no se crea un lead nuevo:** se reasigna el lead activo, se suman etiquetas y categoría sin pisar las anteriores.
- **En el Kanban solo se puede arrastrar a Finalizado.** Los otros estados los maneja OnMind.
- La columna Finalizado del Kanban muestra solo las últimas 24 h para no saturarse; los contadores de arriba sí muestran el total real.
- Cada seguimiento puede llevar texto, imagen, audio grabado y/o documento.

**Qué NO hace:** no sostiene la conversación. Responde primero y abre la puerta; a partir de ahí conversás vos. No interpreta si el contacto confirmó, dudó o pidió otra cosa.

---

## 3. Agenda (Google Calendar)

**Cómo funciona:** OnMind se conecta a un Google Calendar y lo **lee**. Los eventos que pintás con el color activador disparan una confirmación previa y un seguimiento posterior por WhatsApp a la persona vinculada al evento. El tipo de evento se reconoce por palabras clave del título.

**Las dos reglas de las que cuelga todo:**

1. **El título dice qué tipo de evento es.** "Visita Maite x Bella Vista" se clasifica como Visita a propiedad.
2. **El color enciende los mensajes.** Un solo color activador por cuenta. Sin ese color, OnMind muestra el evento pero no manda nada.

**Hechos verificables (varios son buen material narrativo):**

- **OnMind nunca escribe en tu calendario.** No crea, no mueve, no modifica. Solo lee. No cambiás la forma en que usás Google Calendar: sumás títulos claros y el hábito de pintar.
- **Al conectar, no manda nada por los eventos de hoy ni de días anteriores.** Empieza al día siguiente. Sin ese corte, una visita de ayer podía disparar un "¿qué te pareció?" que quizás ya preguntaste en persona.
- **Despintar el evento frena el mensaje, incluso un minuto antes.** Justo antes de enviar, OnMind verifica contra Google que el evento siga existiendo, siga pintado y siga vinculado. Si algo no coincide, no sale. Si Google no responde, se retiene y se reintenta: nunca sale sin verificar.
- **Un evento puede tener dos personas.** En una firma están el que compra y el que vende. Cada uno recibe su confirmación y su seguimiento, con su nombre.
- **Un nombre suelto no alcanza para vincular.** "Reunión con Ana" podría ser cualquier Ana y el WhatsApp iría a la equivocada. Con nombre y apellido, o con el teléfono en el título, vincula solo.
- **Los mensajes de la Agenda salen también sábados y domingos**, entre las 9:00 y la hora de cierre. Es a propósito: las visitas se hacen el fin de semana. Es la diferencia con los mensajes de categoría, que van de lunes a viernes.
- **Los mensajes vencen:** una confirmación no sale si el evento ya empezó, y un seguimiento no sale pasado el final del día siguiente.
- **Si el evento se mueve en Google, los mensajes se mueven con él**, conservando lo que hayas editado a mano.
- **Los eventos de día completo no generan mensajes:** sin hora no hay forma de calcular "tantas horas antes".
- Ocho tipos de evento precargados, todos editables: Visita a propiedad, Pre-listing, Presentación de ACM, Firma de reserva, Firma de compraventa, Firma de contrato de alquiler, Pre-buying, Reunión.
- Variables propias: `{tituloEvento}`, `{fechaEvento}`, `{horaEvento}` y `{cuando}`. La última dice "hoy", "mañana" o "ayer" según el día en que salga el mensaje.
- La pestaña **Por resolver** junta los eventos pintados que no van a poder enviar y dice por qué: sin tipo, sin contacto vinculado, color que Google no comparte, evento de día completo.
- Sincroniza cada 5 minutos, con botón "Actualizar" para traer los cambios al toque.

**Qué NO hace:** no organiza tu agenda, no crea eventos, no decide por vos. No interpreta la respuesta del cliente: te la muestra y la leés vos.

---

## El resto del producto (contexto, menos rico para contenido)

Contactos y su ficha (etiquetas, tipos, orígenes, profesiones, equipos, fechas de cierre), Conversaciones (el WhatsApp adentro de OnMind), Campañas (envíos puntuales a un grupo), Plantillas, Estadísticas, Usuarios, conexión de WhatsApp, feriados y modo vacaciones.

---

## Datos reales de estas features

`fetch-product-stats.sh` (en `crear-video-narrado/scripts/`) trae números verificables de las tres áreas: bloque `automations` (reglas, leads por estado, conversión, histograma de a qué hora llegan las consultas), bloque `agenda` (conexiones, tipos de evento, eventos pintados, mensajes enviados y respondidos) y `productWide` con la adopción en todas las cuentas activas.

Algunas métricas traen un campo `caveat` porque se malinterpretan solas. Leelo antes de usar el número.

## Reglas al hablar de estas features

- **No prometer lo que no hace.** Ante la duda, chequeá "Qué NO hace" de cada área.
- **Los nombres propios se respetan.** "Automatizaciones", "Agenda", "leads" y "pauta" se usan cuando hablás de la feature, porque es lo que el usuario ve en la app. Fuera de eso sigue la regla de vocabulario del brand guide (ver [brand-guide.md](brand-guide.md)).
- **La mecánica se cuenta como es.** Si un dato no está acá ni en la doc del producto, no lo inventes: cambiá de ángulo.
- **Cuidado con mezclar áreas.** Los mensajes de categoría no salen fin de semana, los de la Agenda sí. Decirlo al revés es un error de producto, no de estilo.
