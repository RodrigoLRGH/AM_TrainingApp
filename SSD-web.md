# Training App Web: Documento de diseño de software (SDD)

Dec 7, 2026 · @Wax

## 1. Introducción

La versión web de Training App será una aplicación React que consume la misma API de NestJS que la app Expo. Esta primera versión cubre solo el trabajo del instructor desde una computadora; la vista del cliente queda documentada como versión futura.

### 1.1 Propósito

Este documento describe cómo se construirá el frontend web: su arquitectura, las tecnologías elegidas y por qué, la estructura del código, el contrato con el backend, la seguridad y el plan de implementación. Sirve de guía para programarlo y de registro de las decisiones tomadas.

### 1.2 Alcance

La web reutiliza el backend existente y no duplica reglas de negocio. Lo que depende del hardware del teléfono se queda solo en la app móvil.

**Esta versión implementa solo al instructor.** Lo que corresponde al cliente (columna "Cliente (versión futura)", rutas `/cliente/*` y la fase 5 del plan) se deja descrito para no rehacer el diseño después, pero no se programa. El cliente sigue usando la app móvil.

| Área | Instructor | Cliente (versión futura) | Notas |
| --- | --- | --- | --- |
| Inicio de sesión y registro | Sí | Sí | Instructor con correo y contraseña. El inicio de sesión del cliente, con código de 6 caracteres, queda para después |
| Clientes | Sí | No | Crear, activar y desactivar, ver detalle |
| Plantillas y asignación | Sí | No | Crear, editar, eliminar, asignar con fecha y ajustar ejercicios por cliente |
| Rutinas | Ver las asignadas | Sí | El instructor las ve en el detalle de cada cliente; marcar ejercicios y calificar es del cliente y queda para después |
| Asistencia | Sí | No | Ubicación del gimnasio, QR imprimible e historial; el registro del cliente sigue en el móvil |
| Progreso y calificaciones | Sí | Sí | El instructor ve las gráficas de mediciones y las calificaciones de cada cliente; el cliente las registra en el móvil |
| Estadísticas | Sí | No | Panel con selector de periodo |
| Avisos | Sí | Sí | El instructor los publica; el cliente los lee en el móvil |
| Running en vivo, escáner QR, asistencia automática | No | No | Requieren GPS, cámara y la app abierta en el teléfono |
| Notificaciones push y modo sin conexión | No | No | Quedan fuera de esta versión |

### 1.3 Definiciones

| Término | Significado |
| --- | --- |
| SDD | Documento de diseño de software (este documento) |
| SPA | Aplicación de una sola página que carga una vez y navega sin recargar |
| JWT | Token firmado que el backend entrega al iniciar sesión |
| DTO | Objeto que define y valida los datos de cada petición en el backend |
| RF, RNF, RU | Requisitos funcionales, no funcionales y de usabilidad del documento de requisitos |

### 1.4 Referencias

- Repositorio: [RodrigoLRGH/AM\_TrainingApp](https://github.com/RodrigoLRGH/AM_TrainingApp), con las carpetas `training-app-backend` y `training-app-mobile`.
- Documento de requisitos del proyecto, con los RF, RNF y RU numerados.
- Bitácora de uso de IA y diario de decisiones del proyecto.

## 2. Contexto, supuestos y restricciones

La web se apoya en un backend que ya existe y funciona, y por eso casi todo su diseño consiste en consumirlo bien. Los cambios obligatorios en el servidor son los de la sesión con cookie de refresco (sección 7.4).

### 2.1 Sistema actual

| Componente | Tecnología | Estado |
| --- | --- | --- |
| Backend | NestJS, Prisma 5.19, PostgreSQL, JWT con Passport | Completo, con módulos de auth, clientes, rutinas, asistencia, running, progreso, avisos y estadísticas |
| App móvil | Expo SDK 58, Expo Router, React Native Paper, TypeScript | En uso, con tema neutro (negro, blanco y grises) |
| Base de datos | PostgreSQL local con Docker; Neon en la nube | Neon para el despliegue |
| Hosting del backend | Render | Planeado |

La app móvil ya tiene una capa de API tipada (`src/api/*`) y los tipos de datos (`src/api/types.ts`). La web los toma como punto de partida.

### 2.2 Usuarios

- **Instructor:** usa la web en una computadora, con pantalla grande y teclado. Administra clientes, plantillas, asistencia y estadísticas.
- Cliente: usa el móvil. Su vista web queda para una versión futura.

### 2.3 Supuestos

Estos supuestos orientan el diseño. Si alguno cambia, la columna final dice qué se ajusta.

| ID | Supuesto | Si no se cumple |
| --- | --- | --- |
| S1 | La primera versión de la web es solo el panel del instructor | La vista del cliente se agrega como una fase nueva (sección 13) |
| S2 | El backend solo cambia para la sesión con cookie de refresco (sección 7.4) | Se agregan endpoints y se actualiza la sección 7 |
| S3 | Un solo idioma: español | Se añade una capa de traducciones desde el inicio |
| S4 | Navegadores actuales (Chrome, Edge, Firefox, Safari) | Se revisa el soporte de las librerías |
| S5 | Primero escritorio, pero usable en teléfono y tableta | El diseño responsivo pasa a ser requisito de primera fase |
| S6 | El código vive en el mismo repositorio, en la carpeta `training-app-web` | Se separa en otro repositorio y se publica un paquete de tipos |

### 2.4 Restricciones

- **Autenticación:** el backend entrega hoy un solo token JWT de 7 días, sin token de refresco. La web lo reemplaza por una sesión con cookie de refresco (secciones 5.3 y 7.4); la app móvil sigue igual.
- **CORS:** `main.ts` no lo habilita, así que el navegador bloquearía las peticiones directas a la API; la web lo evita con un proxy del mismo origen (sección 7.1).
- **Hosting gratuito:** el backend y la base se duermen tras un rato sin uso, y la primera petición puede tardar más de 10 segundos.
- **Tiempo y equipo:** es un proyecto académico con una sola persona, así que se prefieren herramientas conocidas y pocas dependencias.
- **Consistencia:** la web debe parecerse a la app móvil en colores, nombres y flujos.

## 3. Arquitectura

La web es un segundo cliente de la misma API que ya usa la app móvil: no hay servidor nuevo ni base de datos nueva. Todo lo que la web guarda o consulta pasa por NestJS, que valida el rol y los datos.

### 3.1 Vista general

&#91;embedded content: arquitectura · web, app móvil, API y base de datos\]

La web y la app móvil hablan con la misma API por HTTPS. La app móvil la llama directamente con su token; la web lo hace a través de un proxy /api del mismo origen, que le permite guardar la sesión en una cookie. La web solo agrega los mosaicos de OpenStreetMap para los mapas.

### 3.2 Capas del frontend

Cada capa solo llama a la que tiene debajo. Eso mantiene las páginas simples y deja la lógica en un solo lugar.

| Capa | Responsabilidad | Depende de |
| --- | --- | --- |
| Páginas y layouts | Unir hooks y componentes; sin lógica propia | Hooks y componentes |
| Componentes | Dibujar datos y avisar de eventos; sin llamadas HTTP | Tokens de Tailwind |
| Hooks por área | Lógica de cada pantalla: formularios, mutaciones y confirmaciones | TanStack Query y capa de API |
| Capa de API | Funciones tipadas por módulo, con axios y el token | Backend |
| Sesión | Token de acceso en memoria, refresco silencioso y cierre de sesión | Interceptor de axios y cookie de refresco |

### 3.3 Flujo de una acción: asignar una plantilla

1. `AssignTemplatePage` muestra `AssignTemplateForm` y no contiene lógica.
2. `useAssignTemplate` valida los datos con Zod y llama a `assignTemplate`.
3. axios agrega el token y envía `POST /routines/:id/assign`.
4. NestJS valida el DTO, comprueba que los clientes sean propios y activos, y crea una copia de la rutina por cliente.
5. TanStack Query invalida las rutinas del cliente, la lista se actualiza y el hook muestra la confirmación y vuelve a la lista de plantillas.

## 4. Decisiones de tecnología

La web se hará como una SPA con React, Vite y TypeScript, en un proyecto aparte de la app Expo. Es la opción que mejor sirve al uso de escritorio del instructor y la que menos complica el despliegue.

### 4.1 Enfoque de la aplicación

| Opción | A favor | En contra | Veredicto |
| --- | --- | --- | --- |
| A. Expo Web (`react-native-web`) | Reutiliza casi todo el código móvil; `app.json` ya tiene salida web | `react-native-maps`, `expo-camera` y las notificaciones no funcionan en web; los componentes de Paper se ven como una app móvil estirada, sin tablas ni atajos de teclado; paquete grande | Descartada para el panel del instructor |
| B. React + Vite (SPA) | Interfaz pensada para escritorio; despliegue como archivos estáticos; compilación rápida; mismo lenguaje y librerías que la app (React, TypeScript, axios) | Hay que reescribir las pantallas; los tipos se copian | **Elegida** |
| C. Next.js | Renderizado en servidor, buen SEO | La app está detrás de un login y no necesita SEO; agrega un servidor de Node que mantener y desplegar | Descartada |

### 4.2 Pila elegida

| Área | Elección | Alternativas | Razón |
| --- | --- | --- | --- |
| Lenguaje | TypeScript en modo estricto, sin `any` | JavaScript | Misma regla que la app móvil; los tipos del backend se reutilizan |
| Framework | React con Vite | Next.js, Angular | Ver 4.1 |
| Rutas | React Router | TanStack Router | Es el estándar de React, con rutas anidadas y protegidas por rol |
| Datos del servidor | TanStack Query | Estado propio con `useEffect` | Caché, recarga, estados de carga y error sin escribirlos en cada pantalla |
| Cliente HTTP | axios | `fetch` | Mismos interceptores que `api/client.ts` de la app móvil |
| Componentes | Tailwind CSS con shadcn/ui | MUI (Material UI), Ant Design | Estilos por clases de utilidad y componentes accesibles (Radix) que se copian al proyecto y se editan. La paleta neutra se vuelve tokens CSS. Se pierde el parecido directo con React Native Paper, y los componentes se arman en lugar de importarse |
| Formularios | React Hook Form con Zod | `useForm` propio | Validación por esquema; los mensajes siguen las reglas de los DTO del backend |
| Gráficas | Recharts | SVG propio, Chart.js | Gráficas de línea y barras sin escribir el dibujo a mano |
| Mapas | Leaflet con OpenStreetMap | Google Maps | Gratuito y sin clave; sirve para elegir la ubicación del gimnasio y ver el recorrido de una carrera |
| QR | `qrcode.react` | Generar en el backend | El código se dibuja en el navegador y se imprime |
| Fechas | `dayjs` con configuración en español | `date-fns` | Pequeña y suficiente para formatear y comparar días |
| Pruebas | Vitest, Testing Library, MSW; Playwright para flujos clave | Jest | Vitest comparte la configuración de Vite |
| Calidad | ESLint y Prettier | oxlint | Reglas de React y de accesibilidad ya disponibles |
| Gestor de paquetes | npm | pnpm | El resto del repositorio ya usa npm |

Las versiones exactas se fijan al crear el proyecto, con las vigentes ese día y sin rangos abiertos en `package.json`.

## 5. Diseño detallado

La web repite el patrón de la app móvil: las páginas son delgadas, la lógica vive en hooks por área y la vista en componentes. Así una persona que conoce la app encuentra cada cosa en el mismo lugar.

### 5.1 Estructura del proyecto

```text
training-app-web/
├── index.html
├── vite.config.ts            Plugin de Tailwind y proxy /api
├── vercel.json               Reenvío /api/* y regla de SPA
├── components.json           Configuración de shadcn/ui
├── .env.example              VITE_API_URL (solo desarrollo)
└── src/
    ├── main.tsx              Arranque: proveedores y router
    ├── index.css             @import 'tailwindcss' y tokens de la paleta en @theme
    ├── router.tsx            Tabla de rutas y guardas por rol
    ├── api/                  client.ts, errors.ts, types.ts y un archivo por módulo
    ├── auth/                 AuthContext, token en memoria, RequireRole
    ├── features/             Hooks por área: clients, routines, attendance, progress,
    │                         ratings, stats, announcements, running, forms
    ├── components/ui/        Piezas de shadcn/ui (Button, Dialog, Table, Select...)
    ├── components/           Piezas propias reutilizables y por área
    ├── layouts/              InstructorLayout, ClientLayout, AuthLayout
    ├── pages/                Una página por ruta; solo une hooks y componentes
    └── utils/                cn(), formato de fechas, distancias y duraciones
```

### 5.2 Rutas y control de acceso

Cada ruta pertenece a un rol. `RequireRole` envía al login a quien no tiene sesión y a su propio inicio a quien entra a una ruta de otro rol. En esta versión solo se programan las rutas del instructor; las del cliente están marcadas como futuras y no se crean. Si un cliente entra por la web, el login le indica que use la app móvil.

| Ruta | Rol | Página |
| --- | --- | --- |
| `/login`, `/registro` | Público | Inicio de sesión y registro del instructor |
| `/instructor/clientes` | Instructor | Lista con filtros, alta y activar o desactivar |
| `/instructor/clientes/:id` | Instructor | Detalle con pestañas Rutinas, Calificaciones y Progreso |
| `/instructor/plantillas` | Instructor | Lista de plantillas con editar, eliminar y asignar |
| `/instructor/plantillas/nueva` | Instructor | Formulario de plantilla |
| `/instructor/plantillas/:id/editar` | Instructor | Edición de plantilla o rutina asignada |
| `/instructor/plantillas/:id/asignar` | Instructor | Clientes, fecha y ajuste de ejercicios por cliente |
| `/instructor/asistencia` | Instructor | Pestañas Gimnasio (mapa y QR) y Registros |
| `/instructor/estadisticas` | Instructor | Panel con selector de periodo |
| `/instructor/avisos`, `/instructor/avisos/nuevo` | Instructor | Lista y publicación de avisos |
| `/cliente/rutinas`, `/cliente/rutinas/:id` | Cliente (futuro) | Rutinas, marcar ejercicios, calificar la sesión |
| `/cliente/progreso` | Cliente (futuro) | Mediciones y gráfica |
| `/cliente/carreras` | Cliente (futuro) | Historial y detalle con mapa, solo lectura |
| `/cliente/avisos` | Cliente (futuro) | Avisos del instructor |
| `/perfil` | Instructor | Datos de la cuenta y cierre de sesión |

### 5.3 Autenticación y sesión

La web usa dos tokens de vida distinta, y ninguno queda en `localStorage`:

- **Token de acceso:** JWT de 15 minutos. Vive solo en memoria, en una variable del módulo de sesión. Se pierde al recargar la página y se recupera con el refresco silencioso.
- **Token de refresco:** cadena opaca aleatoria de 7 días. Viaja únicamente en la cookie `refresh_token` (`HttpOnly`, `Secure`, `SameSite=Lax`), que JavaScript no puede leer.
- **Rol y nombre:** llegan en `user` con el login y con cada refresco, y se guardan en el estado de `AuthContext`, no en almacenamiento del navegador.

El login responde `{ accessToken, user: { id, role, name } }`, igual que hoy, y además fija la cookie cuando la petición lleva el encabezado `X-Client: web` (sección 7.4).

1. `AuthContext` expone `session`, `signIn`, `signOut` y `isRestoring`. Al arrancar llama a `POST /auth/refresh`: si responde 200 restaura la sesión con el token y el usuario nuevos; si responde 401 muestra el login. Mientras `isRestoring` es verdadero se muestra una pantalla de carga, para que no parpadee el login.
2. Un interceptor de petición agrega `Authorization: Bearer <token>` con el token que está en memoria. Todas las peticiones usan `withCredentials: true` para que el navegador envíe la cookie a `/auth/refresh` y `/auth/logout`.
3. Un interceptor de respuesta atiende los 401 de cualquier ruta que no sea `/auth/*`: llama una sola vez a `POST /auth/refresh` (las demás peticiones fallidas esperan la misma promesa), reintenta la original con el token nuevo y sigue. Si el refresco también falla, cierra la sesión, vacía la caché de datos y lleva al login con el mensaje del servidor. El mensaje genérico `Unauthorized` no se muestra.
4. Con varias pestañas abiertas, el refresco se envuelve en `navigator.locks.request('auth-refresh', …)` para que dos pestañas no roten el token a la vez. Como respaldo, el servidor tolera 10 segundos de gracia (sección 7.4).

   Al cerrar sesión, la web llama a `POST /auth/logout`, que revoca el token de refresco y borra la cookie; después vacía la memoria y la caché. Si el instructor desactiva a un cliente, el servidor revoca sus tokens de refresco: su siguiente refresco devuelve 401 con el texto "Tu cuenta está desactivada", y ese texto aparece en el login.

&#91;embedded content: refresco silencioso tras un 401 · 3 participantes, 7 mensajes\]

El usuario no ve nada de este intercambio: la petición original se repite con el token nuevo y la pantalla se actualiza como siempre.

### 5.4 Capa de API

- `api/client.ts` crea la instancia de axios con `baseURL` igual a `/api` (mismo origen, sección 7.1), `withCredentials: true`, el encabezado fijo `X-Client: web` y un timeout de 30 segundos, para tolerar el arranque lento del hosting gratuito. `VITE_API_URL` ya no se usa en el navegador: solo configura el destino del proxy.
- Hay un archivo por módulo (`auth`, `clients`, `routines`, `attendance`, `running`, `measurements`, `ratings`, `stats`, `announcements`) con funciones tipadas, `api.get<T>`, igual que en la app.
- `api/types.ts` se copia de la app móvil al crear el proyecto. Los tipos de `Role`, `AuthResponse`, `Client`, `Exercise`, `Routine`, `GymConfig` y los demás se mantienen idénticos.
- `getErrorMessage` convierte el error en texto. Cuando el backend devuelve `message` como arreglo (errores de validación), une los mensajes; cuando no hay respuesta, dice "Sin conexión con el servidor".

### 5.5 Estado y datos

TanStack Query guarda lo que viene del servidor; no se usa un gestor de estado global adicional. La sesión va en el contexto y el estado de formularios en cada formulario.

| Clave de consulta | Endpoint | Se invalida al |
| --- | --- | --- |
| `clients` | `GET /clients` | Crear, activar o desactivar un cliente |
| `templates` | `GET /routines` (plantillas) | Crear, editar o eliminar una plantilla |
| `routines`, `client`, id | `GET /routines` con el cliente | Asignar, editar o eliminar una rutina |
| `routines`, `me` | `GET /routines/me` | Marcar un ejercicio o calificar |
| `gym` | `GET /attendance/gym` | Guardar ubicación o generar el QR |
| `attendance` | `GET /attendance/calendar` | Entrar a la pestaña Registros |
| `stats`, periodo | `GET /stats/dashboard` | Cambiar el periodo |
| `measurements`, `me` o cliente | `GET /measurements/me`, `GET /clients/:id/measurements` | Registrar una medición |
| `ratings`, cliente | `GET /clients/:id/session-ratings` | Al recibir una nueva calificación |
| `announcements` | `GET /announcements`, `GET /announcements/me` | Publicar un aviso |

Los hooks de mutación llaman a `invalidateQueries` sobre las claves de la tabla. No hay actualización optimista, salvo al marcar un ejercicio, donde la casilla cambia al instante y se revierte si el servidor falla.

### 5.6 Formularios y validación

Cada formulario usa React Hook Form con un esquema de Zod. Los esquemas repiten las reglas de los DTO del backend para avisar antes de enviar; el servidor sigue siendo la autoridad y sus mensajes se muestran si rechaza algo.

| Campo | Regla |
| --- | --- |
| Nombre | Mínimo 2 caracteres |
| Correo | Formato de correo válido |
| Contraseña | Mínimo 8 caracteres |
| Código de cliente | Exactamente 6 caracteres |
| Título de rutina | Mínimo 2 caracteres |
| Ejercicio | Nombre de al menos 2 caracteres; series y repeticiones, enteros desde 1 |
| Rutina o plantilla | Al menos un ejercicio |
| Asignación | Al menos un cliente y una fecha válida |
| Esfuerzo de la sesión | Entero de 1 a 5 |
| Radio del gimnasio | Entero de 10 metros o más |

### 5.7 Estados de carga y errores

- Cada lista y cada detalle muestran un indicador mientras cargan, un mensaje con botón de reintento si fallan y un texto claro si están vacías.
- Si una petición tarda más de 3 segundos, aparece el aviso "El servidor está despertando, puede tardar unos segundos".
- Un límite de errores (`ErrorBoundary`) en el layout evita que un fallo de una pantalla deje la página en blanco.
- Las confirmaciones destructivas (eliminar, desactivar, cerrar sesión) usan el AlertDialog de shadcn/ui, como AppAlert en la app móvil.

## 6. Diseño de interfaz

La web se ve como la app: misma paleta neutra, mismos nombres y mismos flujos. Cambia lo que el escritorio hace mejor, que son las tablas, los diálogos y las vistas con varias columnas.

### 6.1 Sistema de diseño

| Elemento | Decisión |
| --- | --- |
| Colores | Los de theme.ts de la app: primario #111111, secundario #525252, fondo #FFFFFF, superficies #F0F0F0, líneas #D4D4D4. Se declaran una sola vez como variables CSS en el bloque `@theme` de `index.css` (por ejemplo `--color-primary`) |
| Uso del color | Siempre con clases semánticas (`bg-primary`, `text-muted`, `border-line`), nunca valores fijos como `bg-[#111111]` dentro de un componente |
| Tipografía | Fuente del sistema, con la escala de tamaños de Tailwind (`text-sm` a `text-3xl`) |
| Estilos | Clases de Tailwind ordenadas con `prettier-plugin-tailwindcss`; clases condicionales con `cn()` (clsx y tailwind-merge); sin any ni as const |
| Estados de color | Activo y desactivado se distinguen con texto y ícono, no solo con color |
| Modo oscuro | Fuera de esta versión |

### 6.2 Estructura de pantalla

- **Instructor:** barra lateral fija con Clientes, Plantillas, Asistencia, Estadísticas y Avisos; arriba, el nombre de la persona y el botón de cerrar sesión. El contenido ocupa hasta 1200 px de ancho.
- Cliente (versión futura): barra superior con Rutinas, Progreso, Carreras y Avisos, y un contenido de una sola columna.
- **Pantallas angostas:** la barra lateral se convierte en un menú que se abre con un botón, y las tablas pasan a tarjetas.

### 6.3 Componentes con equivalente en la app

| Web | App móvil | Cambio principal |
| --- | --- | --- |
| `ClientTable` | `ClientCard` | Tabla con nombre, código, estado y menú de acciones por fila |
| `TemplateCard` | `TemplateCard` | Igual, con menú de editar, eliminar y asignar |
| `TemplateForm`, `ExerciseListEditor` | `TemplateForm`, `ExerciseListEditor` | Ejercicios en filas editables, con teclado |
| `AssignTemplateForm` | `AssignTemplateForm` | Selector de clientes con casillas y campo de fecha nativo |
| `GymLocationCard` | `GymLocationCard` | Mapa de Leaflet donde se hace clic para fijar la ubicación |
| `GymQrCard` | `GymQrCard` | QR grande con botón de imprimir |
| `MeasurementChart` | `MeasurementChart` | Recharts con selector de medida |
| `StatCard`, `PeriodSelector` | Igual | Tarjetas y selector, sin cambios de concepto |
| `RunMap` | `RunMap` | Leaflet con la ruta dibujada, solo lectura |
| `AppDialog` | `AppAlert` | AlertDialog de shadcn/ui con la misma firma de botones |

### 6.4 Responsividad

Se usan los puntos de corte de Tailwind, con el diseño móvil por defecto y ajustes hacia arriba: menos de 640 px (teléfono), de 640 a 1024 px (tableta, `sm` y `md`) y desde 1024 px (escritorio, `lg`). El diseño se piensa para escritorio, pero las clases se escriben de menor a mayor. Por debajo de `lg` la barra lateral se oculta y las tablas se muestran como listas de tarjetas.

### 6.5 Accesibilidad

- Todo se puede usar con teclado, con foco visible y orden lógico de tabulación.
- Cada campo tiene etiqueta asociada y los errores se leen con `aria-describedby`.
- Los diálogos devuelven el foco al elemento que los abrió.
- El contraste de texto sobre fondo cumple el mínimo de 4.5 a 1 de WCAG AA; la paleta neutra lo facilita.
- Los mapas y las gráficas tienen un resumen en texto para lectores de pantalla.

## 7. Contrato con el backend

La web usa los endpoints del instructor que ya existen y 2 nuevos (`POST /auth/refresh` y `POST /auth/logout`). Los endpoints de la vista del cliente no se usan en esta versión. En el servidor cambian tres cosas: la sesión con cookie de refresco (7.4), la tabla que guarda los tokens (7.5) y un proxy del mismo origen en el hosting de la web (7.1), que evita habilitar CORS.

### 7.1 Mismo origen: proxy /api en lugar de CORS

La web llama siempre a rutas relativas `/api/...` de su propio dominio, y el hosting las reenvía a la API. Así el navegador nunca ve un segundo origen: la cookie de refresco es de primera parte, `SameSite=Lax` basta, y no hace falta CORS. En desarrollo lo hace el proxy de Vite:

```typescript
// vite.config.ts
server: {
  proxy: {
    '/api': {
      target: process.env.VITE_API_URL ?? 'http://localhost:3000',
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/api/, ''),
    },
  },
},
```

En producción se usa una regla del hosting. En Vercel, `vercel.json` (la segunda regla devuelve `index.html` para las rutas de React Router); en Netlify, la línea `/api/*  https://tu-api.onrender.com/:splat  200` en `_redirects`:

```json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://tu-api.onrender.com/:path*" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

Si la web llamara a la API desde otro dominio, la cookie sería de terceros: habría que usar `SameSite=None; Secure` y CORS con `credentials: true`, y Safari y los navegadores que bloquean cookies de terceros la rechazarían. Por eso se descarta. La app móvil no se ve afectada, porque no usa el proxy.

### 7.2 Endpoints que consume la web

| Módulo | Endpoint | Uso en la web |
| --- | --- | --- |
| Auth | `POST /auth/instructor/register`, `POST /auth/instructor/login`, `POST /auth/refresh`, `POST /auth/logout` | Registro, inicio y cierre de sesión del instructor, y refresco silencioso |
| Clientes | `POST /clients`, `GET /clients`, `PATCH /clients/:id/activate`, `PATCH /clients/:id/deactivate` | Lista, alta y estado de clientes |
| Rutinas | `POST /routines`, `GET /routines`, `PATCH /routines/:id`, `DELETE /routines/:id` | Plantillas y rutinas asignadas |
| Rutinas | `POST /routines/:id/assign` | Asignar con fecha y ajustes por cliente (`exercises` y `overrides`) |
| Rutinas | `GET /routines/me`, `PATCH /routines/exercises/:exerciseId/completed` | Vista del cliente (versión futura) |
| Asistencia | `GET /attendance/gym`, `POST /attendance/gym-location`, `POST /attendance/gym-qr`, `GET /attendance/calendar` | Pestañas Gimnasio y Registros |
| Running | `GET /running`, `GET /running/:id` | Historial y detalle de carreras del cliente |
| Progreso | `POST /measurements`, `GET /measurements/me`, `GET /clients/:clientId/measurements` | Mediciones y gráfica |
| Calificaciones | `POST /session-ratings`, `GET /session-ratings/me`, `GET /clients/:clientId/session-ratings` | Calificar y consultar |
| Avisos | `POST /announcements`, `GET /announcements`, `GET /announcements/me` | Publicar y leer |
| Estadísticas | `GET /stats/dashboard` | Panel del instructor |

No se usan `POST /push-token`, `POST /attendance/checkin/geo`, `POST /attendance/checkin/qr` ni `POST /running/start`, `/points` y `/finish`, porque corresponden a funciones que solo existen en el móvil.

### 7.3 Reglas del backend que la web respeta

- Todos los datos se validan en el servidor con los DTO; un 400 trae `message` como arreglo y la web lo muestra completo.
- Una calificación por rutina: el segundo intento devuelve 409 y la web oculta el botón cuando ya hay calificación.
- Un cliente desactivado recibe 401 en cada petición, porque el servidor lo comprueba en la base de datos.
- Solo se asignan rutinas a clientes propios y activos; si no, el servidor responde 403.
- El refresco rota el token: cada `POST /auth/refresh` revoca el token usado y entrega uno nuevo, de modo que una cookie robada solo sirve una vez (sección 7.4).

### 7.4 Sesión con cookie de refresco

El backend distingue a la web de la app móvil por el encabezado `X-Client: web`. Sin él, el login responde como hoy (JWT de 7 días, sin cookie), así que la app móvil no necesita ningún cambio.

| Endpoint | Comportamiento con `X-Client: web` |
| --- | --- |
| `POST /auth/instructor/register`, `POST /auth/instructor/login`, `POST /auth/client/login` | Responde `{ accessToken, user }` con un JWT de 15 minutos y fija la cookie `refresh_token`. |
| `POST /auth/refresh` | Lee la cookie, comprueba el hash en la base de datos, revoca ese token y entrega un `accessToken` nuevo, el `user` y una cookie nueva. Responde 401 si la cookie falta, venció, fue revocada o el usuario está desactivado. |
| `POST /auth/logout` | Revoca el token de la cookie y la borra. Responde 204 aunque no hubiera sesión. |

La cookie se fija así:

- `HttpOnly`: JavaScript no puede leerla, así que un XSS no puede robar el token de refresco.
- `Secure` en producción (variable `COOKIE_SECURE`); en `localhost` los navegadores la aceptan sin HTTPS.
- `SameSite=Lax`, posible gracias al proxy del mismo origen (sección 7.1).
- `Path` configurable con `COOKIE_PATH`, para que solo viaje a las rutas de autenticación. Detrás del proxy el navegador ve `/api/auth`, no `/auth`, y eso pasa tanto con el proxy de Vite en local como con el del hosting, así que vale `/api/auth` en ambos (es el valor por defecto). Solo se cambia a `/auth` para probar llamando a la API directamente, sin proxy.
- `Max-Age` de 7 días, igual que la vigencia del token en la base de datos.

**Rotación y detección de reuso.** Cada refresco revoca el token usado y guarda en `replacedBy` el que lo sustituye. Si llega un token ya revocado, el servidor revoca todos los tokens de ese usuario y responde 401: alguien copió la cookie. Para no castigar a dos pestañas que refrescan casi a la vez, un reuso dentro de los 10 segundos posteriores a la rotación se responde con 401 sin revocar nada.

**CSRF.** El refresco es un `POST`, la cookie es `SameSite=Lax` y el servidor exige el encabezado `X-Client: web`, que un formulario de otro sitio no puede enviar. Los demás endpoints no leen la cookie: usan el token de acceso en el encabezado `Authorization`, así que no son vulnerables a CSRF.

### 7.5 Cambios en el backend

- **Modelo nuevo en Prisma.** Se guarda solo el hash SHA-256 del token, nunca el token:

```prisma
model RefreshToken {
  id         String    @id @default(uuid())
  tokenHash  String    @unique
  userId     String
  user       User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  expiresAt  DateTime
  revokedAt  DateTime?
  replacedBy String?
  createdAt  DateTime  @default(now())

  @@index([userId])
}
```

- **Generación.** `crypto.randomBytes(32).toString('base64url')`: 256 bits aleatorios, sin información dentro.
- **Servicio.** `AuthService` gana `issueRefresh`, `rotate` y `revokeAll`. `JwtStrategy` no cambia: sigue comprobando en la base de datos que el usuario exista y esté activo en cada petición.
- **Desactivar a un cliente** (`PATCH /clients/:id/deactivate`) llama a `revokeAll` para ese usuario.
- **Cookies.** Se instala `cookie-parser` y se registra en `main.ts`.
- **Limpieza.** Una tarea diaria borra los tokens vencidos hace más de 30 días. Se hace con un `setInterval` en `AuthService` (al arrancar y cada 24 horas), sin agregar `@nestjs/schedule`.
- **Encabezado obligatorio.** `POST /auth/refresh` y `POST /auth/logout` responden 403 sin `X-Client: web`.
- **Cliente desactivado.** El refresco comprueba `active` antes que la revocación, para que el mensaje sea "Tu cuenta está desactivada" y no el de sesión inválida.
- **Variables nuevas:** `JWT_ACCESS_EXPIRES_IN` (`15m` para la web), `REFRESH_TTL_DAYS` (`7`), `COOKIE_PATH` y `COOKIE_SECURE`.

## 8. Seguridad

El riesgo principal de la web es que alguien logre ejecutar código en la página (XSS). El diseño limita el daño: el token de larga vida está en una cookie `HttpOnly` que el código no puede leer, y el de acceso dura 15 minutos y solo vive en memoria.

| Tema | Medida |
| --- | --- |
| Almacenamiento del token | Acceso de 15 minutos en memoria y refresco de 7 días en cookie `HttpOnly`; nada en `localStorage`. Un XSS puede usar la sesión mientras la página esté abierta, pero no puede llevarse el token de refresco |
| Prevención de XSS | Sin `dangerouslySetInnerHTML`; React escapa el contenido; pocas dependencias y `npm audit` en cada entrega |
| Cabeceras | Política de seguridad de contenido (CSP) configurada en el hosting, con `default-src 'self'` y excepciones solo para los mosaicos de OpenStreetMap |
| Robo de la cookie | Rotación de un solo uso con detección de reuso: una cookie copiada deja de servir tras el siguiente refresco y, si se reusa, se revocan todas las sesiones del usuario (sección 7.4) |
| Mismo origen y CSRF | Proxy `/api`: no se habilita CORS. La cookie es `SameSite=Lax` y el refresco exige el encabezado `X-Client: web` |
| Transporte | Solo HTTPS en producción. La geolocalización del navegador también lo exige |
| Autorización | Las guardas de ruta de React solo ordenan la navegación. Quien decide el acceso es el backend con `JwtAuthGuard` y `RolesGuard` |
| Código de cliente | Se trata como una credencial: se muestra con botón de copiar y no se escribe en consola ni en registros |
| Secretos | Todo `VITE_*` queda visible en el navegador, así que la web solo guarda la URL pública de la API |
| Cierre de sesión | Revoca el token de refresco en el servidor, borra la cookie y vacía la memoria y la caché de datos |
| Fuerza bruta | El login no tiene límite de intentos. Se recomienda agregarlo en el backend, por ejemplo con `@nestjs/throttler` |

## 9. Requisitos no funcionales y de calidad

Los objetivos de esta tabla son propuestos para este proyecto y se pueden ajustar. Cada uno dice cómo se comprueba.

| Área | Objetivo | Cómo se mide |
| --- | --- | --- |
| Rendimiento de carga | Pantalla de login usable en menos de 3 s en una conexión 4G simulada | Lighthouse en Chrome |
| Tamaño inicial | Menos de 300 KB comprimidos en la carga inicial; mapas y gráficas se cargan solo al entrar a su pantalla (`React.lazy`) | Informe del build de Vite |
| Respuesta de la interfaz | Cada acción da una reacción visible en menos de 100 ms: botón deshabilitado, indicador o cambio de estado | Revisión manual con las herramientas del navegador |
| Compatibilidad | Últimas dos versiones de Chrome, Edge, Firefox y Safari | Prueba manual y Playwright en Chromium y Firefox |
| Accesibilidad | WCAG 2.1 nivel AA y puntaje de accesibilidad de Lighthouse de 90 o más | Lighthouse y revisión con teclado |
| Responsividad | Sin desplazamiento horizontal desde 360 px de ancho | Emulación de dispositivos en el navegador |
| Mantenibilidad | TypeScript estricto, sin `any`, ESLint sin errores, páginas de menos de 100 líneas | `tsc --noEmit` y `eslint` en cada entrega |
| Coherencia con la app | Mismos nombres, colores y flujos que la app móvil | Revisión lado a lado de cada pantalla |
| Disponibilidad | Depende del hosting gratuito; la web avisa cuando el servidor tarda en despertar | Prueba con el backend dormido |

## 10. Estrategia de pruebas

Las pruebas se concentran donde un error cuesta más: la sesión, las rutas por rol y los formularios que escriben datos. Lo visual se revisa a mano.

| Nivel | Qué cubre | Herramienta |
| --- | --- | --- |
| Unidad | Esquemas de Zod, `getErrorMessage`, formato de fechas, distancias y duraciones | Vitest |
| Componentes y hooks | Login del instructor, RequireRole, formulario de plantilla, asignación y refresco de sesión; con el servidor simulado | Testing Library y MSW |
| Extremo a extremo | Flujos completos contra un backend local con datos de prueba | Playwright |
| Contrato | Que los tipos de `api/types.ts` sigan coincidiendo con las respuestas reales | Revisión al cambiar el backend |
| Manual | Teclado, responsividad, impresión del QR y backend dormido | Lista de verificación |

### 10.1 Flujos extremo a extremo

1. **Instructor:** se registra, crea un cliente, crea una plantilla con dos ejercicios, la asigna al cliente con fecha y ve la rutina en el detalle del cliente.
2. Sesión: el instructor recarga la página y sigue dentro; después de cerrar sesión, la cookie ya no sirve para refrescar.
3. Cliente desactivado: el instructor lo desactiva y la prueba comprueba, por API, que el refresco de ese cliente devuelve 401 con "Tu cuenta está desactivada".
4. Ruta protegida: sin sesión, abrir una ruta de instructor lleva al login.

### 10.2 Datos de prueba

Las pruebas usan el script `seed-demo.ps1`, que crea un instructor, tres clientes, plantillas, rutinas, mediciones, una carrera y un aviso. Cada ejecución de Playwright arranca con una base limpia.

### 10.3 Verificación del proxy y de la cookie

Antes de programar pantallas se comprueba, con el proxy de Vite encendido, que el login fija la cookie y que el refresco la acepta:

```powershell
$h = @{ "X-Client" = "web" }
Invoke-RestMethod -Uri "http://localhost:5173/api/auth/instructor/login" -Method POST `
  -Headers $h -ContentType "application/json" -SessionVariable s `
  -Body '{"email":"<correo>","password":"<contraseña>"}'
$s.Cookies.GetCookies("http://localhost:5173/api/auth/refresh")
Invoke-RestMethod -Uri "http://localhost:5173/api/auth/refresh" -Method POST -Headers $h -WebSession $s
```

Debe aparecer la cookie `refresh_token` con `HttpOnly` y la ruta `/api/auth`, y el refresco debe devolver un `accessToken` nuevo. Si se repite el refresco con la cookie vieja, debe responder 401.

## 11. Despliegue y entornos

La web se publica como archivos estáticos en un hosting gratuito, y la API y la base de datos siguen donde están. Cambian unas pocas variables de entorno y una regla de reenvío hacia la API.

| Entorno | Web | API | Base de datos |
| --- | --- | --- | --- |
| Local | Vite en `http://localhost:5173` | `http://localhost:3000` | PostgreSQL en Docker |
| Producción | Hosting estático (Vercel o Netlify) | Render | Neon |

### 11.1 Variables de entorno

| Variable | Dónde | Valor |
| --- | --- | --- |
| `VITE_API_URL` | Web | Solo en desarrollo: destino del proxy de Vite (por defecto `http://localhost:3000`). En producción el destino va en la regla de reenvío del hosting |
| `COOKIE_PATH` | Backend | Ruta de la cookie de refresco: `/api/auth` en local y en producción, porque la web siempre pasa por el proxy (sección 7.4). `/auth` solo para probar contra la API sin proxy |
| COOKIE\_SECURE | Backend | true en producción (HTTPS); false en local |
| JWT\_ACCESS\_EXPIRES\_IN | Backend | Vigencia del token de acceso de la web; 15m. La app móvil sigue con JWT\_EXPIRES\_IN |
| REFRESH\_TTL\_DAYS | Backend | Vigencia del token de refresco en días; por defecto 7 |

### 11.2 Publicación de la web

1. En el hosting se conecta el repositorio y se elige la carpeta `training-app-web` como raíz.
2. Comando de compilación: `npm run build`. Carpeta de salida: `dist`.
3. En la regla de reenvío `/api/*` se escribe la URL de la API de Render (sección 7.1).
4. Se configura la regla de reescritura que devuelve `index.html` para cualquier ruta, porque en una SPA las direcciones como `/instructor/clientes` no existen como archivos.
5. En Render se definen `COOKIE_PATH=/api/auth` y `COOKIE_SECURE=true`, y se reinicia la API.

### 11.3 Integración continua

Una acción de GitHub corre en cada pull request: `tsc --noEmit`, ESLint, Vitest y `npm run build`. Playwright corre antes de publicar una versión, no en cada commit. Si una publicación falla, se vuelve a desplegar la anterior desde el panel del hosting.

## 12. Trazabilidad con los requisitos

La tabla enlaza cada funcionalidad con su pantalla y su módulo en la web. Se agrupa por funcionalidad y no por número de requisito, porque la numeración RF, RNF y RU está en el documento de requisitos y debe copiarse de ahí al completar esta tabla.

| Funcionalidad | Ruta web | Hook principal | Fase |
| --- | --- | --- | --- |
| Registro e inicio de sesión del instructor | `/registro`, `/login` | `useLogin`, `useRegister` | 1 |
| Inicio de sesión del cliente por código | `/login` | `useLogin` | 5 (futura) |
| Sesión persistente y cierre de sesión | Todas | `AuthContext`, `useLogout` | 1 |
| Crear, activar y desactivar clientes | `/instructor/clientes` | `useClients` | 2 |
| Crear, editar y eliminar plantillas | `/instructor/plantillas` | `useTemplates`, `useNewTemplate`, `useEditTemplate` | 2 |
| Asignar plantilla con fecha y ajustes por cliente | `/instructor/plantillas/:id/asignar` | `useAssignTemplate` | 2 |
| Editar y eliminar rutinas asignadas | `/instructor/clientes/:id` | `useClientRoutines` | 2 |
| Configurar el gimnasio y generar el QR | `/instructor/asistencia` | `useGymSetup` | 3 |
| Historial de asistencia | `/instructor/asistencia` | `useAttendanceHistory` | 3 |
| Calificaciones de sesión por cliente | `/instructor/clientes/:id` | `useClientRatings` | 3 |
| Progreso físico de un cliente | `/instructor/clientes/:id` | `useClientMeasurements` | 3 |
| Estadísticas del instructor | `/instructor/estadisticas` | `useDashboard` | 3 |
| Avisos del instructor | `/instructor/avisos` | `useAnnouncements`, `useNewAnnouncement` | 3 |
| Ver rutinas y marcar ejercicios | `/cliente/rutinas` | `useMyRoutines`, `useRoutineDetail` | 5 (futura) |
| Calificar la sesión | `/cliente/rutinas/:id` | `useRateSession` | 5 (futura) |
| Mediciones y gráfica del cliente | `/cliente/progreso` | `useMeasurements` | 5 (futura) |
| Historial de carreras con mapa | `/cliente/carreras` | `useRunHistory` | 5 (futura) |
| Avisos del cliente | `/cliente/avisos` | `useAnnouncements` | 5 (futura) |
| Validación de formularios | Todas | Esquemas de Zod por formulario | 1 a 4 |

Lo que la web no cubre, aunque exista en la app, es el registro de carreras en vivo, el escáner QR, la asistencia automática, las notificaciones push y el modo sin conexión (sección 1.2).

## 13. Riesgos y plan de implementación

El mayor riesgo es de alcance: querer igualar toda la app móvil. El plan avanza por fases cortas, y cada una termina con un criterio de salida que se puede comprobar.

### 13.1 Riesgos

La probabilidad y el impacto son estimaciones de quien escribe este documento.

| Riesgo | Probabilidad | Impacto | Mitigación |
| --- | --- | --- | --- |
| El proxy /api o la cookie mal configurados rompen el login | Media | Alto | Verificar proxy y cookie (sección 10.3) antes de programar pantallas |
| El backend dormido hace que la web parezca rota | Alta | Medio | Tiempo de espera de 30 s y aviso "El servidor está despertando" |
| Los tipos de la web, la app y el backend se desfasan | Media | Medio | Copiar `types.ts` al inicio y revisarlo cada vez que cambie un DTO; a futuro, un paquete compartido |
| Robo de la sesión por XSS o de la cookie | Baja | Alto | Medidas de la sección 8 y revisión de dependencias |
| El alcance crece hasta igualar la app móvil | Media | Medio | La sección 1.2 fija el alcance y cada fase tiene criterio de salida |
| Dos frontends son más trabajo de mantener | Alta | Medio | Mismas carpetas, mismos nombres de hooks y misma paleta, para que un cambio se haga igual en ambos |
| Límites de uso de los mosaicos de OpenStreetMap | Baja | Bajo | Uso moderado; si hiciera falta, cambiar de proveedor de mosaicos |

### 13.2 Plan por fases

&#91;embedded content: plan por fases · 6 fases, cada una con su criterio de salida\]

Las fases van en orden: no se empieza una hasta cumplir el criterio de la anterior. La fase 0 es la más corta y evita el error más costoso, descubrir un fallo de proxy o de cookie con pantallas ya hechas. El plan no tiene fechas porque depende del tiempo disponible de quien lo programe.

## 14. Decisiones abiertas

Estas decisiones no se pueden tomar solo con la información actual. Cada una indica qué recomienda este documento mientras no se confirme otra cosa.

| ID | Pregunta | Recomendación actual | Afecta a |
| --- | --- | --- | --- |
| P1 | ¿La web incluye al cliente o solo al instructor? | Decidido: solo el instructor en esta versión; la vista del cliente es la fase 5, futura | Secciones 1.2, 5.2 y 13 |
| P2 | ¿El instructor podrá ver las carreras de sus clientes? | No, hasta que exista un endpoint para ello. Hoy `GET /running` devuelve las del propio usuario | Sección 7.2 |
| P3 | ¿Dónde se guarda la sesión de la web? | Decidido: acceso en memoria y refresco en cookie `HttpOnly`, con proxy del mismo origen (secciones 5.3 y 7.4) | Secciones 5.3, 7 y 8 |
| P4 | ¿Tailwind con shadcn/ui o una librería de componentes completa? | Decidido: Tailwind con shadcn/ui. MUI queda como alternativa si armar los componentes consume demasiado tiempo | Sección 4.2 |
| P5 | ¿Compartir los tipos como paquete en lugar de copiarlos? | Copiar al inicio; paquete con `npm workspaces` si los desfases se repiten | Secciones 5.4 y 13.1 |
| P6 | ¿Hosting de la web: Vercel, Netlify o el mismo Render? | Vercel o Netlify, por su reescritura de rutas lista para SPA | Sección 11 |
| P7 | ¿La web permite imprimir el QR del gimnasio como cartel? | Sí, con una hoja de estilos de impresión; es la función que más aprovecha la pantalla grande | Sección 6.3 |
| P8 | ¿Se limita el número de sesiones abiertas por usuario? | No en la primera versión; basta con la rotación, la revocación al desactivar y la limpieza diaria | Sección 7.5 |
