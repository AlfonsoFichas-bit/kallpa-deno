# AGENTS.md — Frontend Kallpa (Fresh + Deno)

Este archivo es obligatorio para cualquier agente o persona que desarrolle el
frontend de Kallpa. El frontend consume la API documentada en
[`docs/API.md`](docs/API.md) y corre sobre **Fresh 2 (Deno + Vite), Preact,
TypeScript y Tailwind CSS v4**.

Si una regla de este archivo choca con el contrato de `docs/API.md`, manda el
contrato de la API. Si choca con una instrucción explícita del propietario,
pregunta antes de asumir.

## Reglas no negociables

1. **Solo Tailwind CSS para el diseño.** Todo estilo visual se escribe con
   utilidades de Tailwind v4 en el markup. No hay CSS artesanal, CSS modules,
   CSS-in-JS, `style="..."`, kits de UI ni librerías de componentes.
2. **`docs/API.md` es la única fuente de verdad de la API.** No inventes
   endpoints, campos, estados, roles ni códigos de error. Si el contrato no
   alcanza, pregunta o documenta el supuesto.
3. **Aplica las buenas prácticas de la skill 100x**
   (`.agents/skills/100x/SKILL.md`) en todo trabajo no trivial: momento visible,
   construcción de la rebanada más riesgosa, pulido antes de pruebas pesadas,
   una prueba dura de lo que no debe romperse, revisión con ojos frescos y
   evidencia real.
4. **Nada está terminado sin verificación real.** El formato, el lint y los
   tipos deben pasar en los archivos tocados, y `deno task build` debe
   completarse; la pantalla debe usarse en un navegador real contra la API real
   cuando esté disponible.
5. **Nunca expongas secretos.** `SERVICE_TOKEN`, `bot_token`,
   `TELEGRAM_WEBHOOK_SECRET` y tokens de sesión no van al bundle del cliente, ni
   a logs, ni a URLs, ni al repositorio.
6. **No amplíes el alcance.** Construye lo pedido de extremo a extremo. Lo que
   no se pidió se anota como siguiente paso, no se implementa.
7. **El backend es la autoridad.** Ocultar o deshabilitar una acción según el
   rol mejora la experiencia, pero la seguridad la impone la API.

## Stack y comandos

- Runtime: **Deno** (usa APIs web/Deno; evita dependencias y APIs exclusivas de
  Node).
- Framework: **Fresh 2** con plugin de Vite, rutas basadas en archivos y
  arquitectura de islas.
- UI: **Preact** + `@preact/signals` para estado compartido entre islas.
- Lenguaje: **TypeScript** estricto. Prohibido `any`; usa `unknown` y estrecha
  tipos.
- Estilo: **Tailwind CSS v4** con `@tailwindcss/vite` y configuración CSS-first
  (`@theme`).

Comandos del proyecto (`deno.json`):

```sh
deno task dev                              # desarrollo con Vite
deno task check                            # deno fmt --check . && deno lint . && deno check
deno task build                            # build de producción en _fresh/
deno task start                            # sirve el build (_fresh/server.js)
deno test -A tests/must_not_break_test.ts  # suite de lo que no debe romperse

deno fmt ruta/archivo.tsx                  # formatear SOLO lo que tocaste
deno lint ruta/archivo.tsx                 # lint de lo que tocaste
deno check routes/index.tsx                # tipos desde una entrada tocada
```

- **Exclusiones de Deno:** `deno.json` excluye `.agents`, `.aistudio`, `docs` y
  `**/_fresh/*`. Por eso `deno task check` no revisa skills, artefactos de AI
  Studio, documentación ni el build. Si agregas una carpeta de herramientas o
  artefactos, actualiza `exclude` en `deno.json` en lugar de reformatear su
  contenido.
- **Formatea solo los archivos que tocaste** cuando hagas cambios puntuales. No
  reformatees `docs/API.md`, `.agents/`, `.aistudio/` ni carpetas de staging
  como `docs/kallpa-deno/` para "arreglar" el check.
- **Puerta de calidad:** deben pasar `deno task check`, `deno task build` y la
  suite `tests/must_not_break_test.ts` (`deno test -A`). Si el check completo
  falla, reporta con honestidad el fallo y no lo ocultes.
- No uses `npm`, `yarn`, `pnpm` ni `npx` para el proyecto.
- Dependencias nuevas: solo si son necesarias y justificadas en una línea; se
  agregan con Deno y actualizan `deno.json` y `deno.lock`. Prefiere Web
  Standards y lo que ya está instalado.
- No edites `deno.lock`, `_fresh/` ni `node_modules/` a mano.

## Flujo de trabajo obligatorio (skill 100x)

La skill está versionada en `.agents/skills/100x/` (ver también
`skills-lock.json`). Léela antes de empezar trabajo no trivial y abre solo las
referencias de la etapa que corresponda.

### 1. Dimensiona el trabajo

| Tipo        | Cuándo                                                             | Qué hacer                                                                                                                                    |
| ----------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tiny**    | Cambio de texto, comentario o nombre, sin cambio de comportamiento | Hazlo, ejecuta el chequeo del proyecto una vez y repórtalo en pocas líneas.                                                                  |
| **Fix**     | Algo debería funcionar y no funciona                               | Sigue `references/fix.md`: muestra el bug, encuentra la causa, aplica el cambio mínimo, repite los mismos pasos y ejecuta los chequeos.      |
| **Feature** | Una capacidad nueva en un proyecto existente                       | Sigue `references/feature.md`: imita el patrón del proyecto, construye de extremo a extremo, cubre estados reales y pide una segunda mirada. |
| **App**     | Algo nuevo, varias features o una reescritura                      | Sigue el pipeline completo de `SKILL.md`: Core → Build → Depth (solo si `depth.max > 0`) → Polish → Must not break → Review → Ship → Finish. |

Si dudas entre feature y app, trata como feature. Si el CLI `100x` no está
instalado, ejecuta los mismos pasos manualmente, muestra los comandos y su
salida, y dilo explícitamente en el reporte (no inventes un recibo).

### 2. Antes de construir

- **Nombra el momento:** una oración sobre lo que la persona siente o logra en
  su primer minuto usando el frontend. Todo sirve a ese momento.
- **Nombra lo que no debe romperse:** una oración con el fallo que haría
  abandonar el producto (por ejemplo: "un `sales_agent` nunca ve ni ejecuta
  acciones de administración", "un pedido no se crea dos veces", "los totales
  nunca se descuadran").
- **Elige la tesis visual:** tres adjetivos con carácter, un mundo visual
  concreto, cinco tokens de color con nombre y un acento, y dos tipografías
  (display y cuerpo) que carguen sin red: fuentes del sistema o archivos locales
  en el repo. Evita el aspecto genérico de plantilla (degradado violeta-azul,
  tarjetas redondeadas en masa, emojis como iconos).
- **Detecta el riesgo primero:** construye la rebanada más pequeña que pruebe el
  supuesto más riesgoso, con datos reales o un fixture creíble claramente
  identificado.
- **Reutiliza** componentes, colores, nombres y formas de fetching existentes.
  Una librería nueva necesita una razón que se pueda decir en una línea.

### 3. Construye con estándar de producto terminado

- Copy real en español desde el primer día; nada de `lorem ipsum` ni "coming
  soon".
- Arte y assets reales desde el primer día. Sin cajas grises, sin placeholders,
  sin emojis como iconos.
- Diseña todos los estados de cada pantalla principal: carga, vacío, error, sin
  conexión, lento, deshabilitado, éxito, hover, foco y activo.
- Responsive desde la primera pantalla: mínimo **390 px, 768 px y 1440 px**, sin
  scroll horizontal accidental.
- Consola limpia: sin errores ni warnings al usar el flujo principal.
- Cada paso verificable se cierra con evidencia (captura, salida de comando,
  prueba) y, si hay git, con commit local pequeño. Nunca hagas push sin pedirlo.

### 4. Pulido antes de pruebas pesadas

- Sigue `references/polish.md`: toma capturas del "antes", corrige en este orden
  (cosas rotas → estructura → primera impresión), toma capturas del "después" y
  compara.
- Revisa jerarquía, espaciado, escala tipográfica (máximo cinco tamaños), un
  solo origen para color/radio/sombra, una acción primaria clara por pantalla y
  coherencia en los tres anchos.
- Si el CLI `100x` está disponible, usa `100x shots` y abre `contact-sheet.png`
  antes de revisar capturas sueltas. Si no, usa capturas de navegador reales y
  guárdalas fuera del código fuente.
- Revisa el texto como lo leería un desconocido: claro, específico, sin jerga
  interna ni mensajes de error crudos del backend.

### 5. La prueba de lo que no debe romperse

- Elige **una** cosa crítica (como máximo dos) y escríbele una prueba real. En
  frontend suele ser una de estas:
  - `properties`: autenticación, aislamiento multi-tenant, permisos por rol,
    máquina de estados de pedidos, dinero.
  - `numbers`: totales, subtotales, envío, formato decimal.
  - `fresh-data`: datos obtenidos de la API, estados vacío/error/offline y datos
    viejos.
  - `screen-sizes` o `main-flow`: flujo completo en móvil y escritorio.
- **Demuestra que la prueba puede fallar:** introduce un defecto real en una
  copia desechable, observa el fallo y deshazlo. Una prueba que nunca falló no
  prueba nada.
- Guarda la salida de la corrida verde y la roja (por ejemplo bajo
  `.100x/must-not-break/`), con números y totales ("0 de 212 elementos rotos en
  15 viewports", no "se ve bien").
- Si no puedes probar la cosa crítica en esta máquina, dilo, marca la limitación
  y nombra la prueba más cercana que sí corriste.

### 6. Revisión con ojos frescos y cierre

- Antes de dar por terminado, pide una revisión independiente (otro
  agente/sesión con contexto limpio o, si no hay forma, una autocrítica escrita
  desde otro asiento y dicho así en el reporte).
- La revisión mira todo: que el flujo funcione, que los estados existan, que el
  diseño sea coherente, que Tailwind se respete, que la API se use según el
  contrato y que no haya secretos ni permisos rotos.
- Corrige los hallazgos y vuelve a revisar si no quedó limpio. Un veredicto
  "necesita trabajo" es un resultado legítimo si se reporta con honestidad.
- Cierra con evidencia: comandos ejecutados, resultado, qué no se probó y por
  qué, supuestos tomados y próximos pasos probables (sin implementarlos).
- Si corres un flujo 100x con `.100x/`, mantén `.100x/STATE.md` verdadero,
  registra los hechos con `100x run set` / `100x run push` (nunca edites
  `run.json` a mano), levanta el servidor de desarrollo en segundo plano en un
  puerto libre y déjalo detenido antes de la revisión y al terminar.

## Arquitectura Fresh + Deno

Estructura recomendada (respeta lo que ya exista y crece dentro de estas
carpetas):

```text
routes/        rutas de página y handlers (basadas en archivos)
islands/       componentes con interactividad que se hidratan en el cliente
components/    UI reutilizable sin lógica de servidor
lib/api/       cliente HTTP, tipos, guards, errores, endpoints y config
lib/auth/      sesión, cookies y claims del lado servidor
tests/         pruebas de lo que no debe romperse y reglas de dominio
assets/        assets/styles.css (único CSS permitido) y assets del proyecto
static/        archivos públicos (favicon, imágenes, etc.)
```

- **Server first.** Carga los datos iniciales en handlers (`define.handlers`) o
  páginas async y pásalos tipados con `define.page<typeof handler>`. No uses
  `useEffect` para datos que el servidor puede cargar.
- **Islas solo donde haga falta.** Un componente va a `islands/` únicamente si
  necesita estado, eventos o APIs del navegador. Todo lo demás se renderiza en
  servidor.
- **No dejes componentes auxiliares sueltos en `routes/`**: un archivo ahí se
  vuelve ruta. Los componentes compartidos van en `components/`; los específicos
  de una ruta pueden vivir en `components/` o en una carpeta que no sea ruta.
- Usa `define.page`, `define.handlers` y `define.middleware` desde `utils.ts`.
  Si agregas estado compartido en `ctx.state`, decláralo en `interface State` de
  `utils.ts`; no hagas casts inseguros.
- No uses `window`, `document`, `localStorage` ni APIs del navegador en módulos
  compartidos con el servidor. Aísla esas llamadas en islas, efectos o
  manejadores de eventos.
- Los **secretos y variables de entorno privadas** solo se leen en código de
  servidor (`Deno.env.get`). Nunca importes módulos de servidor desde
  `islands/`, `components/` ni desde `client.ts`. En el cliente, Vite solo
  expone variables públicas `VITE_*`: nunca pongas secretos ahí.
- Los **route handlers** validan la entrada en el borde, devuelven códigos HTTP
  correctos y mensajes seguros; no filtran trazas, SQL ni detalles internos.
- Los **formularios** usan HTML semántico y, cuando sea posible, un handler de
  servidor; si son islas, validan en cliente sin reemplazar la validación del
  servidor. Conserva lo escrito cuando haya error.
- `client.ts` solo importa CSS y código de cliente. El único CSS es
  `assets/styles.css`; no agregues hojas de estilo.
- La ruta `/ready` de la API no es para la UI; el estado de salud del frontend
  se maneja con los errores de las pantallas.

## Integración con la API

### Cliente HTTP único

- Centraliza las llamadas en `lib/api/` (cliente, endpoints por dominio, tipos,
  errores y mappers). Prohibido dispersar `fetch` por componentes y páginas.
- La URL base se configura en un único módulo (`http://localhost:8080` como
  valor de desarrollo). En producción debe ser explícita; nunca la dupliques en
  componentes.
- Envuelve `fetch` en una función común que:
  - agregue `Authorization: Bearer <access_token>` (jamás un `refresh_token`);
  - agregue `X-Store-ID` solo cuando corresponda (ver multi-tenant);
  - agregue `Content-Type: application/json` solo si hay cuerpo;
  - agregue `Idempotency-Key` solo en `POST /v1/orders`;
  - parsee errores `{ "message": "..." }` y los convierta en un error tipado con
    `status`, `message` y `requestId` si está disponible;
  - maneje `AbortController`/timeouts y no deje peticiones huérfanas al navegar.
- Tipa todos los modelos, enums y respuestas según `docs/API.md`. Valida datos
  externos en el borde (esquema runtime o guardas de tipo); no uses `as` ciego.
  Mapea la respuesta de la API a modelos de vista cuando ayude a aislar la UI de
  cambios de contrato.
- La API responde `429` con `Retry-After`: respétalo con backoff y no hagas
  polling agresivo. El límite por defecto es 100 requests/minuto por IP.
- La API limita por IP: si todo el tráfico pasa por un proxy en el servidor
  Fresh, todos los usuarios comparten la cuota. Por defecto, las rutas de auth
  van por el servidor y las llamadas de datos pueden salir del navegador con el
  access token en memoria; si se opta por un BFF total, asume y documenta esa
  consecuencia.

### Autenticación y sesión

- Implementa `login`, `refresh` y `logout` en rutas de servidor propias que
  hablen con `/v1/auth/*`.
- **Refresh token:** en cookie `HttpOnly`, `Secure` en producción,
  `SameSite=Lax` o `Strict`, con `Path` acotado. Nunca en `localStorage`,
  `sessionStorage`, IndexedDB, URL, HTML ni logs.
- **Access token:** 15 minutos, solo en memoria del cliente. Al recargar,
  solicita uno nuevo a la ruta de refresh; no lo persistas.
- `POST /v1/auth/refresh` **rota ambos tokens**: guarda siempre el par nuevo.
  Usa refresh single-flight: peticiones concurrentes comparten la misma promesa.
- Ante `401` en una llamada de datos: refresca una vez, reintenta la petición
  original una sola vez. Si el refresh falla, limpia la sesión y redirige al
  login. Nunca reintentes el refresh en bucle.
- No existe `GET /v1/auth/me`. Para la UI, decodifica en base64url el payload
  del `access_token` y lee `user_id`, `store_id`, `role`, `type` y `exp`.
  Verifica `type === "access"` y la expiración; usa esos datos solo para
  presentación y navegación. La autorización real la hace la API en cada
  petición.
- Roles: `superadmin` (`store_id: null`), `store_owner` y `sales_agent`. No
  infieras permisos por el nombre de la tienda ni por datos del cliente.
- Protege las mutaciones con cookie de sesión contra CSRF (SameSite + validación
  de `Origin`/`Sec-Fetch-Site` o token anti-CSRF). `logout` debe ser `POST`.
- Aplica una CSP razonable y evita `dangerouslySetInnerHTML`; si algún día es
  imprescindible, sanitiza primero.
- **Nunca** llames al webhook de Telegram desde el frontend ni muestres
  `SERVICE_TOKEN`.

### Multi-tenant y roles

| Actor                         | Cómo resolver la tienda        | Regla de frontend                                                                                                                                              |
| ----------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `superadmin`                  | `store_id` es `null` en el JWT | Debe enviar `X-Store-ID: <entero positivo>` en todos los endpoints de tienda. Excepción: `GET/PATCH /v1/stores/:id` toman el ID de la ruta y no llevan header. |
| `store_owner` / `sales_agent` | `store_id` del JWT             | No envíes `X-Store-ID` ni `?store_id=`; la API usa el de su JWT. Si se envía otro, responde `403 "forbidden to access another store"`.                         |

- El header `X-Store-ID` tiene prioridad sobre `?store_id=`; no envíes ambos. Un
  valor no numérico o `<= 0` produce `400 "invalid store id"`. Valida el
  selector antes de llamar.
- El selector de tienda solo existe para `superadmin`. Al cambiar de tienda,
  limpia caché, señales y datos de la tienda anterior y vuelve a pedir todo lo
  necesario; nunca muestres datos de la tienda A bajo la tienda B.
- Un `store_owner`/`sales_agent` no puede cambiar de tienda desde la UI. Ante un
  `403` de tienda ajena, muestra un error de permisos; no reintentes ni pruebes
  otras tiendas.
- `sales_agent` no puede mutar productos, stock, zonas de envío ni configuración
  de tienda, y no recibe `bot_token_preview`. Oculta o deshabilita esas acciones
  con una explicación clara y maneja el `403 "insufficient role"` si ocurre.
- `SERVICE_TOKEN` es solo para bot/servicios internos; el frontend nunca lo usa.

### Decimales, fechas y campos opcionales

- **Dinero en responses:** todos los campos monetarios (`base_price`,
  `additional_price`, `subtotal`, `delivery_cost`, `total`, `unit_price`,
  `total_line`, `price`, `ltv`, `total_income`, `sales_today`) son `string`.
  Tipifícalos como `string`.
- **Dinero en requests:** `base_price`, `additional_price` y `price` aceptan
  `number` o `string`; envía strings decimales consistentes (por ejemplo
  `"220.50"`), nunca valores con coma decimal.
- **Aritmética:** no sumes ni multipliques montos en punto flotante. Convierte a
  unidades menores enteras (céntimos) o usa una librería decimal; formatea solo
  al mostrar, con `Intl.NumberFormat` y la moneda de la tienda
  (`StoreResponse.currency`, por defecto `BOB`). No uses `parseFloat` para
  calcular totales.
- **`null` vs `undefined`:** los campos anulables (`T | null`) siempre vienen
  presentes; los `omitempty` (`?: T`) se omiten. No asumas `[]` en
  `Product.variants`, `Order.items` ni `Order.customer`; si no vienen, trátalos
  como ausentes y muestra el estado correspondiente. Los endpoints de listado sí
  devuelven siempre `[]`.
- `POST /v1/orders` devuelve `items` pero **no** `customer`;
  `ProductVariant.product` solo viene precargado en
  `GET /v1/variants/low-stock`; `StoreResponse.bot_token_preview` se omite según
  `has_bot_token` y rol.
- **Fechas:** `created_at` y `updated_at` vienen en ISO 8601 UTC. Parsea con
  `new Date(...)` y formatea con `Intl.DateTimeFormat` en la zona horaria local.
  `sales_today` se calcula desde las 00:00 UTC del día actual: no lo presentes
  como "hoy" local sin aclarar la zona.
- **Catálogo administrativo:** `GET /v1/products` filtra `active` por defecto.
  Usa `status=all` para listar activos e inactivos; `status=inactive` para solo
  inactivos.

### Reglas de pedidos, stock y configuración

- La máquina de estados de `OrderStatus` es la de `docs/API.md`:
  `draft → pending_payment|paid|cancelled`; `pending_payment → paid|cancelled`;
  `paid → processing|shipped|cancelled`; `processing → shipped|cancelled`;
  `shipped → delivered|returned`. `delivered`, `cancelled` y `returned` son
  terminales.
- La UI solo ofrece transiciones válidas. Enviar el mismo estado actual es un
  no-op idempotente; no lo uses como botón de acción. Un
  `400 "invalid status transition"` se muestra como error de estado
  desactualizado y se refresca el pedido.
- **Crear pedido:** genera un `Idempotency-Key` con `crypto.randomUUID()` una
  vez por intención de checkout y reutilízalo en reintentos. Deshabilita el
  botón mientras la petición está en vuelo; no generes una clave nueva al hacer
  doble clic.
- **Stock insuficiente (`409`):** explica qué variante falló, refresca el stock
  real y conserva lo que la persona había elegido; no reintentes a ciegas.
- Al pasar un pedido a `paid`, `cancelled` o `returned`, la API actualiza LTV,
  stock y notificaciones por su cuenta. No dupliques esas mutaciones en el
  cliente; vuelve a consultar pedido, cliente, métricas, stock bajo y
  notificaciones.
- `PATCH /v1/orders/:id/status` y `POST /v1/orders/:id/shipping` pueden cambiar
  totales y envío: refresca el pedido después.
- Zonas de envío: `id: -1` es la zona virtual "Recojo en tienda"; no intentes
  editarla ni eliminarla. Para envío a domicilio usa zonas activas devueltas por
  `GET /v1/delivery-zones`.
- **Formularios de configuración:** distingue "omitir" de "enviar vacío". En
  `PATCH /v1/stores/:id`, `bot_token: ""` elimina el token, `qr_image_url: ""`
  lo limpia a `null`, `owner_telegram_id: 0` lo limpia a `null`, y `name: ""` se
  ignora. En `PATCH /v1/customers/:id`, omitir o enviar `null` conserva el
  valor; `""` sobrescribe `full_name`, `phone` o `address`; no envíes `""` en
  `email`. Envía solo los campos que la persona realmente cambió.
- **Chat:** `POST /v1/conversations/message` exige `store_id` distinto de 0 en
  el body aunque el handler lo sobrescriba; un `superadmin` igualmente debe
  enviar `X-Store-ID`. `order_id` y `qr_url` son opcionales.
  `intent: "order_failed"` llega con HTTP 200: no lo trates como error de red.
- `GET /ready` puede devolver
  `503 { "status": "error", "message": "database not responding" }`; es la única
  excepción al formato `{ "message": ... }`. No lo uses como pantalla de
  usuario.

### Errores y experiencia de fallo

- Traduce los errores de la API a mensajes en español accionables. No muestres
  el `message` crudo en inglés ni el detalle de un `500`; para `500` muestra un
  mensaje genérico con opción de reintentar y, si hace falta, el `X-Request-Id`
  para soporte.
- `400`: señala el campo o la acción y conserva lo escrito. `401`: refresh una
  vez y, si falla, login. `403`: permisos o tienda distinta, sin cerrar sesión.
  `404`: estado "no encontrado" con camino de vuelta. `409`: conflicto de stock
  o estado, refresca datos. `429`: espera `Retry-After`. `5xx` o red caída:
  mensaje claro y reintento manual.
- No dejes botones mudos: todo botón, enlace o formulario hace algo o está
  claramente deshabilitado con explicación.

## Tailwind CSS y diseño

### Regla de oro

El diseño visual se construye **exclusivamente con Tailwind CSS v4**. El único
archivo CSS permitido es `assets/styles.css` (importado desde `client.ts`) y
solo puede contener:

- `@import "tailwindcss";`
- bloques `@theme { ... }` para tokens de diseño (colores, fuentes, radios,
  sombras, animaciones);
- como excepción justificada, `@utility` para una utilidad realmente
  reutilizable que no se pueda expresar con utilidades existentes.

Prohibido:

- CSS propio, selectores propios, `.clase { ... }`, `@apply` como mecanismo de
  diseño, CSS modules, styled-components, Emotion, `<style>` o `style="..."`.
- Kits y librerías de UI (shadcn, DaisyUI, Mantine, Bootstrap, etc.) y librerías
  de iconos pesadas. Los iconos son SVG inline coherentes (rejilla de 24 o 32,
  mismo grosor de trazo).
- `tailwind.config.js`: en Tailwind v4 la configuración va en
  `assets/styles.css` con `@theme`.
- Clases dinámicas construidas con interpolación (`bg-${color}-500`,
  `text-${size}`). Tailwind no las detecta: usa mapas con clases completas.
- Clases heredadas como `.fresh-gradient` (deuda de la plantilla): no las
  reutilices; al tocar esa vista, reemplázalas por utilidades.

### Tokens y sistema visual

- Define los tokens con `@theme` (por ejemplo `--color-brand-600`,
  `--font-display`, `--radius-card`, `--shadow-card`) y úsalos como utilidades
  (`bg-brand-600`, `font-display`, `rounded-card`).
- Un solo origen para color, radio, sombra y espaciado. Mantén un acento
  principal y como máximo cinco tamaños tipográficos por pantalla.
- Tipografías: del sistema o archivos locales del repositorio; no dependas de
  Google Fonts ni de una red para renderizar.
- Evita el aspecto de plantilla: sin degradados violeta-azul por defecto, sin
  pilas de tarjetas redondeadas sin jerarquía, sin emojis como iconos, sin cajas
  grises donde va una imagen. El mundo visual y los tres adjetivos de la tesis
  se deciden antes de la primera pantalla.

### Patrones y componentes

- Repite con componentes Preact, no con CSS: `Button`, `Input`, `Badge`,
  `Modal`, `Table`, `EmptyState`, `ErrorState`, `Skeleton`, etc., con variantes
  tipadas (`variant`, `size`, `tone`) que devuelvan clases Tailwind completas.
- No crees un componente por cada combinación de clases; extrae solo lo que se
  repite o tiene comportamiento.
- Los componentes compartidos no conocen el cliente HTTP ni los tokens: reciben
  props y emiten eventos. Las islas orquestan datos y acciones.
- Estados de UI obligatorios por pantalla o flujo: carga (skeleton o spinner con
  texto), vacío (con el siguiente paso), error (causa + reintento), sin
  conexión, deshabilitado, éxito. Los formularios muestran errores por campo y
  un resumen si hay varios.
- Una sola acción primaria clara por pantalla; acciones destructivas con
  confirmación explícita y texto del botón que diga qué hace.

### Responsive y accesibilidad

- Diseña mobile-first y verifica **390 px, 768 px y 1440 px**. Sin scroll
  horizontal de página; tablas anchas con contenedor desplazable o vista de
  tarjetas en móvil.
- Objetivos táctiles de al menos **44 × 44 px**; no dejes botones icono sin
  `aria-label`.
- HTML semántico: `header`, `nav`, `main`, `section`, `footer`, `button`, `a`,
  `label`. Un `h1` por página y jerarquía de encabezados sin saltos. El
  documento debe declarar `lang="es"` (o el idioma real de la UI).
- Todos los campos tienen `label` asociado (visible o `sr-only`), `name`, tipo
  correcto y texto de ayuda/error conectado con `aria-describedby`. Los mensajes
  de error usan `aria-live` cuando corresponde.
- Foco visible con `focus-visible:` en todos los controles; navegación completa
  por teclado; orden de tabulación lógico; `Escape` cierra modales y menús; el
  foco vuelve al disparador.
- Contraste mínimo AA: 4.5:1 en texto normal y 3:1 en texto grande y controles.
  No comuniques estado solo con color: agrega texto o icono con etiqueta.
- Respeta `prefers-reduced-motion` con `motion-safe:`/`motion-reduce:`. Las
  animaciones no son la única señal de que algo pasó.
- Imágenes con `alt` significativo (o `alt=""` si son decorativas) y dimensiones
  explícitas para evitar saltos de layout.
- Copy en español claro, sin jerga técnica ni mensajes internos. Los números,
  monedas y fechas se formatean con `Intl` según la configuración de la tienda.

## Calidad, pruebas y entrega

### Antes de decir "listo"

1. `deno task check` pasa (formato, lint y tipos) y la suite
   `tests/must_not_break_test.ts` pasa sin fallos (`deno test -A`).
2. `deno task build` pasa y, cuando sea posible, la app se prueba servida desde
   el build (`deno task start`) y no solo en desarrollo.
3. El flujo principal funciona de extremo a extremo con la API real en
   `http://localhost:8080` (o la URL configurada). Si la API no está disponible,
   dilo y prueba con un mock identificado como tal; no afirmes que se probó en
   vivo.
4. Se verificaron los estados de carga, vacío, error, sin conexión, lento y
   deshabilitado, además de la consola limpia.
5. Se revisó a 390, 768 y 1440 px, con teclado y foco visible.
6. La prueba de lo que no debe romperse pasó y se demostró que puede fallar.
7. La revisión independiente se hizo y sus hallazgos se corrigieron o se
   reportaron.
8. No quedan servidores de desarrollo corriendo.

### Casos que siempre hay que probar si el cambio los toca

- **Sesión:** login correcto e incorrecto, refresh con rotación de ambos tokens,
  expiración del access token, logout, recarga de página y refresh fallido
  (limpieza de sesión sin bucles).
- **Multi-tenant:** `superadmin` sin `X-Store-ID` no debe llegar a la API (el
  cliente lo exige); `superadmin` con tienda seleccionada;
  `store_owner`/`sales_agent` sin header y con `403` si intentan otra tienda;
  cambio de tienda sin datos residuales.
- **Roles:** `sales_agent` no ve ni ejecuta acciones de administración; si
  fuerza la petición, maneja `403 "insufficient role"`.
- **Dinero:** suma de líneas, subtotal, envío y total con decimales; formato de
  moneda; nada de errores de punto flotante.
- **Pedidos:** doble clic en crear pedido con una sola clave de idempotencia;
  `409` de stock; transiciones válidas e inválidas; estados terminales; refresco
  tras `paid`/`cancelled`/`returned`.
- **Resiliencia:** `429` con `Retry-After`, `500` genérico, timeout, red caída,
  respuesta lenta y reintento manual.
- **Formularios:** error de validación conserva lo escrito; campos opcionales no
  se envían si no cambiaron; reglas de vacío/omitir de tienda y clientes.

### Definition of done (resumen 100x)

- El momento prometido funciona con datos reales y se puede usar sin ayuda.
- No hay pantallas muertas, botones sin efecto ni enlaces "próximamente".
- El diseño tiene una tesis propia, arte real, copy real y todos los estados
  diseñados.
- Lo que no debe romperse tiene una prueba que pasó después de demostrar que
  puede fallar.
- Un revisor con ojos frescos lo vio y no quedan hallazgos abiertos sin
  explicar.
- El reporte final dice qué se hizo, cómo se verificó (comandos y resultados),
  qué no se probó y qué supuestos se tomaron.

### Anti-patrones prohibidos

- `fetch` suelto en componentes o islas; URLs de la API duplicadas.
- Endpoints, campos o estados inventados; tipos copiados "a ojo" sin contrastar
  `docs/API.md`.
- Tokens en `localStorage`/`sessionStorage`, `SERVICE_TOKEN` en el bundle,
  secretos en logs o URLs.
- Enviar `X-Store-ID` como `store_owner`/`sales_agent` u olvidarlo como
  `superadmin`.
- Tratar decimales de la API como `number` o sumar dinero con floats.
- Reintentar indefinidamente un `401`/`429`/`5xx`; crear pedidos con una clave
  de idempotencia nueva tras un error de red.
- Estilos fuera de Tailwind, componentes de UI de terceros, emojis como iconos,
  assets placeholder.
- Colores o utilidades de Tailwind construidos dinámicamente por interpolación.
- Ocultar errores, inventar resultados de pruebas o afirmar que algo funciona
  sin haberlo usado.
- Implementar features no pedidas, refactors masivos de paso o push/despliegues
  sin autorización.
