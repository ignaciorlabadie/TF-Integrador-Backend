# Sistema de Turnos

Sistema web para la gestión de turnos de un consultorio médico y administración interna de profesionales.

El proyecto está diseñado para facilitar la organización de las consultas médicas y automatizar la gestión de cobros de los consultorios, estructurando el acceso mediante un sistema de roles y permisos. <!-- roles/perfiles -->

Proyecto correspondiente a la Tecnicatura Universitaria en Programación.

## Perfiles de Usuario

El sistema cuenta con tres niveles de acceso, cada uno con responsabilidades y vistas específicas:

- **Paciente:**
    - Acceso al portal web público.
    - Visualización de la cartilla de profesionales, terapias ofrecidas y disponibilidad horaria.
    - Gestión de perfil personal para visualizar sus turnos agendados (historial de turnos pasados y próximos).
    - Cancelación de turnos de forma autónoma desde el sistema con hasta 24 horas de anticipación (las cancelaciones con menor tiempo de aviso deben derivarse a través de WhatsApp).
- **Profesional:**
    - Gestión de agenda personal (visualización, creación y modificación de turnos de sus pacientes).
    - Visualización de agendas de otros colegas para facilitar la asignación de turnos.
    - _Nota: No poseen permisos para modificar la vista pública ni los valores de las terapias._
- **Administrador:**
    - Control total sobre el sistema y visión global de todos los pacientes y agendas profesionales.
    - Modificación de la información pública de la página (horarios de los profesionales y actualización de los valores de las terapias).
    - **Módulo de Gestión Administrativa:** Acceso exclusivo a un panel de liquidación para gestionar los cobros a los profesionales. El sistema calcula los montos a abonar en base a los módulos de horas asignadas (por ejemplo, módulos de 4 horas semanales), contabilizando la totalidad del módulo independientemente del nivel de ocupación (turnos efectivos).

## Integrantes

- Foricher Castellón, Juan.
- Franco, Adrian Emmanuel.
- Ramirez Labadie, Ignacio.
- Stallone, Ramiro.

## Tecnologías

- Node.js 24.20.0
- TypeScript
- Express
- Sequelize
- PostgreSQL
- Docker

## Requisitos

Antes de comenzar, es necesario tener instalado:

- Node.js 24.20.0 (si usás `nvm`, ejecutá `nvm use` para tomar `.nvmrc`)
- npm
- Git
- Docker con Docker Compose v2 (`docker compose`)
- Los puertos `3000` (API), `5432` (PostgreSQL), `5433` (PostgreSQL de tests E2E) y `8080` (pgAdmin) libres

## Instalación

Clonar el repositorio:

```bash
git clone https://github.com/ignaciorlabadie/TF-Integrador-Backend.git
```

Ingresar al proyecto:

```bash
cd TF-Integrador-Backend
```

Si usás `nvm`, seleccionar la versión indicada en `.nvmrc`:

```bash
nvm use
```

Crear el archivo de variables de entorno a partir del ejemplo:

```bash
cp .env.example .env
```

Completar en `.env` los valores necesarios. Como mínimo, definí `JWT_SECRET`.
Configurá también Brevo y Supabase si vas a probar emails o estudios.

> Para desarrollo local, `DATABASE_URL` debe quedar vacía o comentada: si tiene
> un valor, la API la usa en lugar de las variables `DB_*`.

Instalar las dependencias:

```bash
npm ci
```

## Ejecución

### Opción A: todo con Docker

Levantar PostgreSQL, la API y pgAdmin:

```bash
docker compose up --build
```

El servicio `app` carga todas las variables de `.env`. En Compose se fijan
`PORT=3000`, `DB_HOST=db` y `DB_PORT=5432` para la red interna de Docker.

En otra terminal, aplicar las migraciones y cargar los datos iniciales:

```bash
npm run db:migrate
npm run db:seed:all
```

> Los seeders son necesarios para crear el primer usuario `ADMIN`
> (`admin@tfi.local.com` / `Password123`). Si ya existe un administrador, podés
> omitirlos. Ejecutan `TRUNCATE ... CASCADE`, por lo que solo deben usarse en
> desarrollo.

La API queda disponible en `http://localhost:3000/api`, el healthcheck en
`http://localhost:3000/health` y Swagger en `http://localhost:3000/api-docs`.
pgAdmin queda en `http://localhost:8080` con las credenciales
`PGADMIN_DEFAULT_*` de `.env`.

> `/health` solo verifica la conexión con PostgreSQL, no que las migraciones
> estén aplicadas. Ejecutá las migraciones antes de probar los endpoints.

También se pueden ejecutar dentro del contenedor:

```bash
docker compose exec app npm run db:migrate
docker compose exec app npm run db:seed:all
```

### Opción B: API local con hot reload

Para desarrollar con `npm run dev`, levantá solo PostgreSQL en Docker:

```bash
docker compose up -d db
npm run db:migrate
npm run db:seed:all
npm run dev
```

> No levantes el servicio `app` al mismo tiempo: la API local y el contenedor
> usan el puerto `3000`. Si ya está corriendo, ejecutá
> `docker compose stop app`.

Para probar el build compilado en lugar de `npm run dev`:

```bash
npm run build
npm start
```

### Migraciones y seeders

- `npm run db:migrate` aplica las migraciones pendientes.
- `npm run db:seed:all` carga los datos iniciales y crea el primer `ADMIN`.
- Para reiniciar los datos de prueba, ejecutá `npm run db:seed:undo:all` y
  después `npm run db:seed:all`. Volver a ejecutar `db:seed:all` no trunca las
  tablas ni repite los seeders ya aplicados.
- Los comandos `db:*` usan `src/config/config.js`, que define los entornos
  `development` y `test`. En local mantené `NODE_ENV=development`; `production`
  es para Render.
- Si `DATABASE_URL` tiene un valor, los comandos ejecutados en el host apuntan a
  esa base remota, mientras que la app en Docker usa el PostgreSQL local. Para
  desarrollo local dejá `DATABASE_URL` vacía o comentada.

## Tests

### Unitarios e integración

Usan Vitest + Supertest con modelos y base mockeados, por lo que no necesitan
PostgreSQL:

```bash
npm test
npm run test:watch
npm run test:coverage
```

`npm run check` ejecuta formato, lint, estos tests y el build.

### End-to-end (E2E)

Los tests E2E están en `tests/e2e/` y ejercitan la API real con Supertest contra
una base PostgreSQL dedicada, sin mocks. Cubren login y roles, alta pública de
pacientes, creación de profesionales y agendas, y el ciclo completo de un turno:
creación, listado con filtros, conflicto de horario y cancelación. También hay
dos tests de journey completo: reserva de principio a fin y recuperación de
contraseña.

La base de tests es el servicio `db-test` de `docker-compose.yml` (PostgreSQL
16 en el puerto `5433`, sin volumen persistente). **Nunca apuntes estos tests a
la base de desarrollo**: el harness ejecuta `TRUNCATE ... RESTART IDENTITY
CASCADE` antes de cada caso y crea su propio usuario `ADMIN`.

Primera vez:

```bash
cp .env.e2e.example .env.e2e
docker compose up -d db-test
npm run db:migrate:test
npm run test:e2e
```

Para volver a correrlos alcanza con `npm run test:e2e` (o
`npm run test:e2e:watch` en modo watch). `.env.e2e` es opcional: sin él se usan
los valores por defecto de `vitest.e2e.config.ts` (base `tfi_turnos_test` en
`localhost:5433`, usuario y contraseña `postgres`, JWT de prueba y valores
dummy de Supabase).

El envío de emails se mockea en `tests/e2e/setup.ts`: no hace falta configurar
Brevo y la salida de la suite no incluye errores de envío.

`npm test` excluye explícitamente `tests/e2e/`, así que el job `quality` de CI
sigue sin necesitar base de datos. El workflow `.github/workflows/ci.yml` tiene
un job `e2e` separado con un servicio `postgres:16` que aplica las migraciones
y corre la suite.

## Ambientes

| Ambiente            | API                                              | Healthcheck                                         |
| ------------------- | ------------------------------------------------ | --------------------------------------------------- |
| Local               | `http://localhost:3000/api`                      | `http://localhost:3000/health`                      |
| Producción (Render) | `https://tf-integrador-backend.onrender.com/api` | `https://tf-integrador-backend.onrender.com/health` |

En local, la API usa las variables `DB_*` del archivo `.env` (con Docker, `app`
recibe todo `.env` y Compose fija `DB_HOST=db` y `DB_PORT=5432`). En Render se
usa `DATABASE_URL` (PostgreSQL en Neon) y las variables se configuran en el
panel del servicio.

### Variables de entorno

Los archivos `.env.example` y `.env.e2e.example` enumeran las variables usadas
por el proyecto. Según el entorno, se agrupan de la siguiente manera.

#### Producción (Render)

| Variable                       | Descripción                                                                                                                                                                        | Default / obligatoriedad                                                        |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `NODE_ENV`                     | `production` en Render. Solo con `development` se registra el SQL; fuera de `development` se exige Supabase y con `test` no corren recordatorios                                   | Opcional; si falta, Supabase interpreta `development`                           |
| `PORT`                         | Puerto HTTP del servidor                                                                                                                                                           | `3000` (Render normalmente lo inyecta)                                          |
| `DATABASE_URL`                 | Cadena de conexión a PostgreSQL (Neon). Tiene prioridad sobre `DB_*` y fuerza SSL con `rejectUnauthorized: true`                                                                   | Obligatoria en Render; sin ella se intenta `localhost` y el servidor no escucha |
| `JWT_SECRET`                   | Clave para firmar y verificar los tokens JWT                                                                                                                                       | Obligatoria al iniciar sesión y en rutas protegidas; no se valida al arrancar   |
| `JWT_EXPIRES_IN`               | Duración del token JWT                                                                                                                                                             | `1d`                                                                            |
| `BCRYPT_SALT_ROUNDS`           | Rondas de hash de bcrypt                                                                                                                                                           | `10`; solo se aceptan enteros entre `4` y `15`, si no se usa `10`               |
| `FRONTEND_URL`                 | Base del frontend para los enlaces de recuperación (`/reset-password`) y verificación de email (`/verificar-email`). En producción: `https://trabajo-final-integrador.netlify.app` | Necesaria para esos emails; se ignoran las barras finales                       |
| `RESET_TOKEN_TTL_MINUTES`      | Minutos de validez del token de recuperación                                                                                                                                       | `30`; debe ser entero positivo, si no se usa `30`                               |
| `VERIFICACION_EMAIL_TTL_HORAS` | Horas de validez del enlace de verificación de email                                                                                                                               | `48`; debe ser entero positivo, si no se usa `48`                               |
| `BREVO_API_KEY`                | API key de Brevo para enviar emails                                                                                                                                                | Opcional para arrancar; sin ella los envíos fallan y se registran en consola    |
| `EMAIL_FROM`                   | Remitente verificado en Brevo                                                                                                                                                      | Necesario para enviar emails                                                    |
| `EMAIL_FROM_NAME`              | Nombre visible del remitente                                                                                                                                                       | `Sistema de Turnos`                                                             |
| `SUPABASE_URL`                 | URL del proyecto de Supabase (estudios)                                                                                                                                            | Obligatoria fuera de `development`; en local, sin ella los uploads dan `503`    |
| `SUPABASE_SERVICE_ROLE_KEY`    | Service role key de Supabase (estudios)                                                                                                                                            | Igual que `SUPABASE_URL`                                                        |
| `SUPABASE_BUCKET`              | Bucket de almacenamiento de estudios                                                                                                                                               | `estudios-medicos`                                                              |
| `SUPABASE_SIGNED_URL_TTL`      | Segundos de validez de las URLs firmadas                                                                                                                                           | `3600` (se convierte con `Number()`)                                            |

> `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` son obligatorias cuando
> `NODE_ENV` no es `development`: la aplicación no inicia si faltan. En
> desarrollo la aplicación arranca sin ellas, pero subir estudios responde
> `503`.

#### Base de datos local / Docker

Estas variables se usan solo cuando `DATABASE_URL` está vacía o comentada. En
`docker compose`, `DB_HOST` se fija en `db` y `DB_PORT` en `5432`.

| Variable      | Descripción                | Default      |
| ------------- | -------------------------- | ------------ |
| `DB_HOST`     | Host de PostgreSQL         | `localhost`  |
| `DB_PORT`     | Puerto de PostgreSQL       | `5432`       |
| `DB_NAME`     | Nombre de la base de datos | `tfi_turnos` |
| `DB_USER`     | Usuario de PostgreSQL      | `postgres`   |
| `DB_PASSWORD` | Contraseña de PostgreSQL   | `postgres`   |

#### Base de datos de tests (E2E)

Estas variables se leen de `.env.e2e` (o del entorno) y las usan
`npm run db:migrate:test` y la suite E2E. Si faltan, se aplican los defaults.

| Variable                    | Descripción                                    | Default                    |
| --------------------------- | ---------------------------------------------- | -------------------------- |
| `E2E_DB_HOST`               | Host del PostgreSQL de tests                   | `localhost`                |
| `E2E_DB_PORT`               | Puerto del PostgreSQL de tests                 | `5433`                     |
| `E2E_DB_NAME`               | Nombre de la base de tests                     | `tfi_turnos_test`          |
| `E2E_DB_USER`               | Usuario del PostgreSQL de tests                | `postgres`                 |
| `E2E_DB_PASSWORD`           | Contraseña del PostgreSQL de tests             | `postgres`                 |
| `JWT_SECRET`                | Clave JWT usada por la API durante el E2E      | `secreto-de-e2e`           |
| `FRONTEND_URL`              | Base para los links de emails                  | `http://localhost:5173`    |
| `BCRYPT_SALT_ROUNDS`        | Rondas de hash (bajas para acelerar los tests) | `4`                        |
| `SUPABASE_URL`              | Valor dummy exigido fuera de `development`     | `https://test.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Valor dummy exigido fuera de `development`     | `service-role-de-prueba`   |

#### Recordatorios de turnos

| Variable                           | Descripción                                                                                   | Default / comportamiento                                                         |
| ---------------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `APP_TIMEZONE`                     | Zona horaria usada para calcular los recordatorios                                            | `America/Argentina/Buenos_Aires`                                                 |
| `RECORDATORIOS_TURNOS_HABILITADOS` | Habilita el job. Solo el string exacto `false` lo desactiva; `NODE_ENV=test` también lo omite | Habilitado si falta o tiene cualquier valor distinto de `false`                  |
| `RECORDATORIO_TURNO_INTERVALO_MS`  | Intervalo de ejecución en milisegundos                                                        | `600000` (10 minutos); si no es un número finito mayor que `0`, se usa ese valor |

`.env.example` deja los recordatorios deshabilitados en local porque requieren
Brevo para enviar emails.

#### Google reCAPTCHA v2

`POST /api/auth/login` y `POST /api/pacientes` (registro) exigen un token de
reCAPTCHA v2 (casilla "No soy un robot") en el campo `recaptchaToken` del body.
El middleware `verificarRecaptcha` lo valida contra Google antes de llegar al
controller.

| Variable               | Descripción                                                                                  | Default / comportamiento                                                   |
| ---------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `RECAPTCHA_HABILITADO` | Activa la verificación. Solo el string exacto `false` la desactiva (tests y E2E)             | Habilitada si falta o tiene cualquier valor distinto de `false`            |
| `RECAPTCHA_SECRET_KEY` | Secret key de reCAPTCHA v2 (consola de Google). Debe corresponder a la site key del frontend | Obligatoria si está habilitado; si falta, login y registro responden `500` |

Para obtener las claves:

1. Entrar a <https://www.google.com/recaptcha/admin/create> con una cuenta de
   Google y elegir **reCAPTCHA v2 → casilla "No soy un robot"** (no v3 ni
   invisible).
2. En dominios, registrar `localhost` y el dominio del frontend en producción
   (`trabajo-final-integrador.netlify.app`), sin protocolo ni puerto.
3. Cargar la **clave secreta** en `RECAPTCHA_SECRET_KEY` (`.env` local y
   Render) y la **clave del sitio** en `VITE_RECAPTCHA_SITE_KEY` del frontend.
   Ambas tienen que ser del mismo par.
4. Reiniciar el backend después de cambiar el `.env`.

> La site key de prueba que publica Google ya no funciona: el widget muestra
> "la clave del sitio web no es válida". Hay que usar claves propias, también en
> desarrollo.

#### pgAdmin (solo Docker local)

| Variable                   | Descripción                    |
| -------------------------- | ------------------------------ |
| `PGADMIN_DEFAULT_EMAIL`    | Email de acceso a pgAdmin      |
| `PGADMIN_DEFAULT_PASSWORD` | Contraseña de acceso a pgAdmin |

## Estructura del proyecto

```text
TF-Integrador-Backend/
├──.husky/
├──docs/
├──src/
│   ├── config/
│   ├── controllers/
│   ├── database/
│   │   ├── migrations/
│   │   └── seeders/
│   ├── docs/
│   ├── errors/
│   ├── middlewares/
│   ├── models/
│   ├── routes/
│   ├── services/
│   ├── types/
│   ├── utils/
│   ├── validators/
│   ├── app.ts
│   └── server.ts
├──tests/
│   ├── e2e/
│   │   └── helpers/
│   ├── helpers/
│   ├── integration/
│   └── unit/
├──.dockerignore
├──.env.example
├──.env.e2e.example
├──.gitignore
├──.nvmrc
├──.prettierignore
├──.prettierrc
├──docker-compose.yml
├──Dockerfile
├──eslint.config.js
├──package-lock.json
├──package.json
├──README.md
├──tsconfig.json
├──vitest.config.ts
└──vitest.e2e.config.ts
```

## Documentación

La documentación interactiva de la API (Swagger UI) está disponible en:

| Ambiente            | Swagger UI                                            | Contrato OpenAPI                                                   |
| ------------------- | ----------------------------------------------------- | ------------------------------------------------------------------ |
| Local               | `http://localhost:3000/api-docs`                      | `http://localhost:3000/api-docs/openapi.json`                      |
| Producción (Render) | `https://tf-integrador-backend.onrender.com/api-docs` | `https://tf-integrador-backend.onrender.com/api-docs/openapi.json` |

La especificación OpenAPI se genera con `swagger-jsdoc` a partir de las
anotaciones `@openapi` en `src/routes/`.

La documentación detallada de la API está en [`docs/`](./docs/README.md):

- [Autenticación](./docs/auth.md): login, perfil y recuperación de contraseña.
- [Usuarios](./docs/usuarios.md): alta y gestión de cuentas.
- [Pacientes](./docs/pacientes.md): registro, perfil propio y administración.
- [Roles](./docs/roles.md): roles disponibles y responsabilidades.
- [Profesionales](./docs/profesionales.md): perfiles y cuentas asociadas.
- [Turnos](./docs/turnos.md): creación, actualización y cancelación.
- [Agendas](./docs/agendas.md): disponibilidad semanal de profesionales.
- [Espacios](./docs/espacios.md): espacios físicos y ocupación.
- [Asignaciones de espacio](./docs/asignaciones-espacio.md): asignaciones fijas y específicas.
- [Tarifas por profesional](./docs/tarifas-profesional.md): precios vigentes por profesional o especialidad y tipo de espacio.
- [Pagos por profesional](./docs/pagos-profesional.md): cálculo, confirmación e historial de liquidaciones mensuales.
- [Estudios](./docs/estudios.md): estudios médicos, archivos y URL firmada.
- [Autorizaciones de estudio](./docs/autorizaciones-estudio.md): acceso de profesionales a estudios.
- [Modelo de datos](./docs/modelo-datos.md): tablas, relaciones y diagrama ER.

### Colección de Postman

En [`docs/postman/`](./docs/postman/) están la colección con las operaciones
de la API y un entorno para correrla en local:

- `TF-Integrador-Backend.postman_collection.json`
- `TF-Integrador-Backend.postman_environment.json` (entorno "TF Integrador - Local", opcional:
  la colección ya incluye las mismas variables)

Para usarla:

1. Levantar la API con la base migrada y los seeders (ver [Ejecución](#ejecución)).
2. Poner `RECAPTCHA_HABILITADO=false` en el `.env`: Postman no puede resolver
   el reCAPTCHA del login y del registro de pacientes.
3. Importar la colección en Postman y ejecutar **Auth > POST /auth/login**. El
   JWT queda guardado y lo usan el resto de los requests.

La colección se puede correr entera con el Runner y repetir: DNI, emails y
fechas se generan en cada envío, y los `DELETE` y las bajas actúan sobre los
registros que crea la propia colección (el paciente y el espacio de los seeders
que se desactivan se reactivan enseguida). La
descripción de la colección detalla las respuestas esperables según el rol y
los usuarios de prueba.

## Flujo de alta de usuarios

El rol de una cuenta **no lo decide el cliente**: se define por el endpoint que
se usa. Cada endpoint tiene una única semántica de rol.

| Endpoint                    | Acceso                 | Rol                                            | Crea                                           |
| --------------------------- | ---------------------- | ---------------------------------------------- | ---------------------------------------------- |
| `POST /api/pacientes`       | público                | `PACIENTE` (implícito)                         | `users` + `pacientes`, en una sola transacción |
| `POST /api/pacientes/admin` | `Bearer` + rol `ADMIN` | `PACIENTE` (implícito)                         | `users` + `pacientes`, en una sola transacción |
| `POST /api/usuarios`        | `Bearer` + rol `ADMIN` | `PROFESIONAL` o `ADMIN` (explícito en el body) | `users`                                        |
| `GET /api/roles`            | público                | —                                              | — (lista los roles disponibles)                |

Reglas principales:

- El registro público es **únicamente** el de pacientes (`POST /api/pacientes`),
  que crea el usuario y su perfil juntos. Un paciente siempre tiene perfil.
- Un administrador también puede dar de alta un paciente en
  `POST /api/pacientes/admin`: hace lo mismo que el registro público, pero en
  lugar de reCAPTCHA exige un token de `ADMIN`.
- Las cuentas `PROFESIONAL` y `ADMIN` las crea un administrador autenticado
  en `POST /api/usuarios`. El body incluye `rol` y, opcionalmente, `activo: false`
  para pre-crear una cuenta inactiva.
- Intentar dar de alta un paciente por `POST /api/usuarios` devuelve `400` con el
  mensaje indicando que el alta de pacientes se hace en `POST /api/pacientes/admin`.
- El primer usuario `ADMIN` se crea con los seeders
  (`admin@tfi.local.com` / `Password123`).
- La creación de usuario y perfil es atómica: si algo falla, no queda ni la
  cuenta ni el perfil.

Los payloads, respuestas y códigos de error están detallados en
[`docs/usuarios.md`](./docs/usuarios.md) y
[`docs/pacientes.md`](./docs/pacientes.md).

## Recuperación de contraseña

El flujo usa un token aleatorio de un solo uso, guardado hasheado en la base de
datos junto con su fecha de expiración.

| Endpoint                         | Acceso  | Descripción                                   |
| -------------------------------- | ------- | --------------------------------------------- |
| `POST /api/auth/forgot-password` | público | Solicita el envío del enlace de recuperación  |
| `POST /api/auth/reset-password`  | público | Establece la nueva contraseña usando el token |

El enlace enviado apunta a `${FRONTEND_URL}/reset-password?token=...`. Por
seguridad, `forgot-password` responde siempre `200` con un mensaje genérico,
exista o no el email, y el token expira según `RESET_TOKEN_TTL_MINUTES`.

El detalle del flujo, los payloads y las variables de entorno están en
[`docs/auth.md`](./docs/auth.md).

## Verificación de email

Toda cuenta nueva se crea con `emailVerificado = false` y recibe un email de
bienvenida con el enlace `${FRONTEND_URL}/verificar-email?token=...`. Hasta
confirmarlo, el login responde `403`. El enlace es de un solo uso y vence
según `VERIFICACION_EMAIL_TTL_HORAS` (48 por defecto). Si vence, restablecer
la contraseña también verifica el email.

| Endpoint                         | Acceso  | Descripción                    |
| -------------------------------- | ------- | ------------------------------ |
| `POST /api/auth/verificar-email` | público | Confirma el email con el token |

Detalle en [`docs/auth.md`](./docs/auth.md#post-apiauthverificar-email).

## Estado del proyecto

Proyecto en desarrollo.
