# Usuarios

Gestión de cuentas (`users`). Un usuario siempre tiene un rol:
`PACIENTE`, `PROFESIONAL` o `ADMIN`.

> El alta de **pacientes** no se hace por estos endpoints. Se realiza en
> [`POST /api/pacientes`](./pacientes.md#post-apipacientes) (registro público)
> o en [`POST /api/pacientes/admin`](./pacientes.md#post-apipacientesadmin)
> (alta por un `ADMIN`), que crean la cuenta y su perfil juntos.

## Resumen

| Método  | Ruta                           | Acceso                      | Descripción                             |
| ------- | ------------------------------ | --------------------------- | --------------------------------------- |
| `POST`  | `/api/usuarios`                | `ADMIN`                     | Crea una cuenta `PROFESIONAL` o `ADMIN` |
| `GET`   | `/api/usuarios`                | `ADMIN`                     | Lista todas las cuentas                 |
| `GET`   | `/api/usuarios/email/:email`   | `ADMIN`                     | Busca una cuenta por email              |
| `GET`   | `/api/usuarios/:id`            | `ADMIN` o el propio usuario | Obtiene una cuenta por ID               |
| `PUT`   | `/api/usuarios/:id`            | `ADMIN` o el propio usuario | Actualiza email, contraseña o estado    |
| `PATCH` | `/api/usuarios/:id/desactivar` | `ADMIN`                     | Desactiva una cuenta                    |
| `PATCH` | `/api/usuarios/:id/reactivar`  | `ADMIN`                     | Reactiva una cuenta                     |

### Baja de usuarios: lógica, no física

No hay `DELETE /api/usuarios/:id`. La "D" del CRUD de usuarios es una **baja
lógica**: `PATCH .../desactivar` pone `activo = false` y `PATCH .../reactivar`
la revierte. Es una decisión de diseño, no un faltante:

- **Integridad referencial.** Una cuenta está referenciada por el perfil de
  paciente o de profesional (`usuarioId`), y a través de ellos por turnos,
  agendas, estudios, tarifas y pagos. También la referencian los pagos que
  confirmó un `ADMIN` (`confirmadoPorUsuarioId`). Todas las claves foráneas
  usan `RESTRICT`, así que la base rechazaría el borrado de una cuenta con
  historial. Borrar en cascada no es una opción: se perdería la historia
  clínica y contable.
- **Historial y trazabilidad.** Los turnos pasados, los estudios y los pagos
  confirmados tienen que seguir mostrando quién los hizo, aunque esa persona
  ya no use el sistema.
- **Es reversible.** Una cuenta dada de baja por error se recupera con
  `reactivar`, sin volver a cargar datos ni perder relaciones.
- **El efecto es el mismo que un borrado para la seguridad.** Una cuenta
  inactiva no puede iniciar sesión ni recuperar la contraseña, y
  `verificarToken` rechaza con `401` cualquier token emitido antes de la
  desactivación.
- **El email queda reservado.** Mientras la cuenta exista, nadie puede
  registrarse con ese email y hacerse pasar por la persona dada de baja.

Para pacientes sí existe `DELETE /api/pacientes/:id`, pero solo cuando el
paciente no tiene historial (es el caso de un alta cargada por error). Con
historial responde `409` y la baja también es lógica (ver
[Pacientes](./pacientes.md)).

---

## POST /api/usuarios

Crea una cuenta de profesional o administrador. El rol **no** lo decide el
cliente libremente: el endpoint solo acepta `PROFESIONAL` o `ADMIN`.

**Acceso:** `Bearer` + rol `ADMIN`.

### Body

| Campo      | Tipo    | Obligatorio | Descripción                        |
| ---------- | ------- | ----------- | ---------------------------------- |
| `email`    | string  | Sí          | Email único de la cuenta           |
| `password` | string  | Sí          | Contraseña de 8 a 72 caracteres    |
| `rol`      | string  | Sí          | `PROFESIONAL` o `ADMIN`            |
| `activo`   | boolean | No          | Estado inicial. Por defecto `true` |

```json
{
    "email": "profesional@example.com",
    "password": "Password123",
    "rol": "PROFESIONAL"
}
```

Para pre-crear una cuenta inactiva:

```json
{
    "email": "profesional@example.com",
    "password": "Password123",
    "rol": "PROFESIONAL",
    "activo": false
}
```

### Respuesta `201`

```json
{
    "id": 6,
    "email": "profesional@example.com",
    "rol": "PROFESIONAL",
    "activo": true
}
```

La cuenta se crea con `emailVerificado = false` y se envía de forma asíncrona
un email de bienvenida a `email` con el enlace de verificación
`${FRONTEND_URL}/verificar-email?token=...` (también si se crea inactiva).
Hasta confirmarlo, el login responde `403` (ver
[`POST /api/auth/verificar-email`](./auth.md#post-apiauthverificar-email)). Un
fallo de envío no afecta la respuesta `201`.

### Errores

| Código | Mensaje                                                                                  | Causa                        |
| ------ | ---------------------------------------------------------------------------------------- | ---------------------------- |
| `400`  | `El email no tiene un formato válido`                                                    | Email inválido               |
| `400`  | `La contraseña debe tener entre 8 y 72 caracteres`                                       | Contraseña inválida          |
| `400`  | `El rol debe ser uno de: PACIENTE, PROFESIONAL, ADMIN`                                   | Rol desconocido              |
| `400`  | `El campo activo debe ser booleano`                                                      | `activo` no es boolean       |
| `400`  | `El alta de pacientes se realiza en POST /pacientes/admin (crea el usuario y su perfil)` | `rol: "PACIENTE"`            |
| `401`  | `Token de autorización requerido`                                                        | Falta el token               |
| `403`  | `No tenés permisos para realizar esta acción`                                            | El token no es de un `ADMIN` |
| `409`  | `El email ya está registrado`                                                            | El email ya existe           |

---

## GET /api/usuarios

Lista todas las cuentas, ordenadas por `id` ascendente. No incluye datos sensibles.

**Acceso:** `Bearer` + rol `ADMIN`.

### Filtros (query)

| Parámetro  | Tipo   | Descripción                                                                                                                                            |
| ---------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `busqueda` | string | Hasta 100 caracteres. Busca (sin distinguir mayúsculas) en `email` y `rol`. `activo` / `inactivo` filtran por estado. Si es numérico, también por `id` |

El frontend la usa con un debounce de 300 ms, para no consultar la base en cada tecla.

Ejemplo: `GET /api/usuarios?busqueda=admin`.

### Respuesta `200`

```json
[
    {
        "id": 1,
        "email": "admin@tfi.local.com",
        "rol": "ADMIN",
        "activo": true,
        "createdAt": "2026-10-10T12:00:00.000Z",
        "updatedAt": "2026-10-10T12:00:00.000Z"
    }
]
```

### Errores

| Código | Mensaje                                                 | Causa                                 |
| ------ | ------------------------------------------------------- | ------------------------------------- |
| `400`  | `La búsqueda debe ser un texto de hasta 100 caracteres` | `busqueda` repetida o demasiado larga |
| `401`  | `Token de autorización requerido`                       | Falta el token                        |
| `403`  | `No tenés permisos para realizar esta acción`           | El token no es de un `ADMIN`          |

---

## GET /api/usuarios/email/:email

Busca una cuenta por su email.

**Acceso:** `Bearer` + rol `ADMIN`.

### Parámetros

| Parámetro | Ubicación | Descripción    |
| --------- | --------- | -------------- |
| `email`   | path      | Email a buscar |

```http
GET /api/usuarios/email/profesional@example.com
```

### Respuesta `200`

```json
{
    "id": 6,
    "email": "profesional@example.com",
    "rol": "PROFESIONAL",
    "activo": true,
    "createdAt": "2026-10-10T12:00:00.000Z",
    "updatedAt": "2026-10-10T12:00:00.000Z"
}
```

### Errores

| Código | Mensaje                                       | Causa                              |
| ------ | --------------------------------------------- | ---------------------------------- |
| `400`  | `El email es obligatorio`                     | El parámetro está vacío            |
| `401`  | `Token de autorización requerido`             | Falta el token                     |
| `403`  | `No tenés permisos para realizar esta acción` | El token no es de un `ADMIN`       |
| `404`  | `Usuario no encontrado`                       | No existe una cuenta con ese email |

---

## GET /api/usuarios/:id

Obtiene una cuenta por su ID.

**Acceso:** `Bearer` + rol `ADMIN`, o el propio usuario autenticado.

### Parámetros

| Parámetro | Ubicación | Descripción             |
| --------- | --------- | ----------------------- |
| `id`      | path      | ID numérico del usuario |

### Respuesta `200`

```json
{
    "id": 1,
    "email": "admin@tfi.local.com",
    "rol": "ADMIN",
    "activo": true,
    "createdAt": "2026-10-10T12:00:00.000Z",
    "updatedAt": "2026-10-10T12:00:00.000Z"
}
```

### Errores

| Código | Mensaje                                       | Causa                              |
| ------ | --------------------------------------------- | ---------------------------------- |
| `400`  | `El ID debe ser un número entero positivo`    | `id` no es un entero positivo      |
| `401`  | `Token de autorización requerido`             | Falta el token                     |
| `403`  | `No tenés permisos para realizar esta acción` | No es `ADMIN` ni el propio usuario |
| `404`  | `Usuario no encontrado`                       | No existe una cuenta con ese ID    |

---

## PUT /api/usuarios/:id

Actualiza el email, la contraseña o el estado de una cuenta.

**Acceso:** `Bearer` + rol `ADMIN`, o el propio usuario autenticado.

> Solo un `ADMIN` puede modificar el campo `activo`. Un usuario común puede
> cambiar su email y su contraseña, pero no activarse o desactivarse.
>
> Para cambiar el email o la contraseña de **la propia cuenta** (cualquier rol,
> incluido `ADMIN`) hay que enviar `passwordActual`. Así, un token robado no
> alcanza para apropiarse de la cuenta. Un `ADMIN` que edita otra cuenta no
> la necesita.
>
> Si el email cambia, la cuenta vuelve a `emailVerificado = false` y se envía
> un enlace de confirmación a la nueva dirección (igual que en el alta, ver
> [`POST /api/auth/verificar-email`](auth.md#post-apiauthverificar-email)).
> La sesión actual sigue funcionando, pero el próximo login responde `403`
> hasta confirmar. Enviar el mismo email (aunque cambien mayúsculas o
> espacios) no dispara una nueva verificación.

### Body

Se debe enviar al menos uno de los campos:

| Campo            | Tipo    | Obligatorio                        | Descripción                           |
| ---------------- | ------- | ---------------------------------- | ------------------------------------- |
| `email`          | string  | No                                 | Nuevo email único                     |
| `password`       | string  | No                                 | Nueva contraseña de 8 a 72 caracteres |
| `activo`         | boolean | No                                 | Solo `ADMIN`                          |
| `passwordActual` | string  | Si cambia email o password propios | Contraseña actual de la cuenta        |

```json
{
    "password": "NuevaPassword123",
    "passwordActual": "Password123"
}
```

### Respuesta `200`

Devuelve la cuenta actualizada con los atributos públicos:

```json
{
    "id": 1,
    "email": "admin@tfi.local.com",
    "rol": "ADMIN",
    "activo": true,
    "createdAt": "2026-10-10T12:00:00.000Z",
    "updatedAt": "2026-11-06T12:00:00.000Z"
}
```

### Errores

| Código | Mensaje                                                                         | Causa                                                                          |
| ------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `400`  | `Datos de actualización inválidos`                                              | No se envió ningún campo o alguno es inválido                                  |
| `400`  | `Para cambiar tu email o tu contraseña tenés que ingresar tu contraseña actual` | Cambia sus propias credenciales sin `passwordActual`                           |
| `400`  | `La contraseña actual es incorrecta`                                            | `passwordActual` no coincide                                                   |
| `401`  | `Token de autorización requerido`                                               | Falta el token                                                                 |
| `403`  | `No tenés permisos para realizar esta acción`                                   | No es `ADMIN` ni el propio usuario, o intenta cambiar `activo` sin ser `ADMIN` |
| `404`  | `Usuario no encontrado`                                                         | No existe una cuenta con ese ID                                                |
| `409`  | `El email ya está registrado`                                                   | El nuevo email pertenece a otra cuenta                                         |
| `409`  | `No podés desactivar tu propia cuenta`                                          | Envía `activo: false` para su propia cuenta                                    |

---

## PATCH /api/usuarios/:id/desactivar

Desactiva una cuenta. **No la elimina**: solo cambia `activo` a `false`. Un
usuario desactivado no puede iniciar sesión.

**Acceso:** `Bearer` + rol `ADMIN`.

### Respuesta `200`

```json
{
    "id": 6,
    "email": "profesional@example.com",
    "rol": "PROFESIONAL",
    "activo": false,
    "createdAt": "2026-10-10T12:00:00.000Z",
    "updatedAt": "2026-11-06T12:00:00.000Z"
}
```

> Nadie puede desactivar su propia cuenta. Como solo un `ADMIN` activo puede
> desactivar cuentas, esto asegura que siempre quede al menos un `ADMIN`
> activo en el sistema.

### Errores

| Código | Mensaje                                       | Causa                               |
| ------ | --------------------------------------------- | ----------------------------------- |
| `400`  | `El ID debe ser un número entero positivo`    | `id` no es un entero positivo       |
| `401`  | `Token de autorización requerido`             | Falta el token                      |
| `403`  | `No tenés permisos para realizar esta acción` | El token no es de un `ADMIN`        |
| `404`  | `Usuario no encontrado`                       | No existe una cuenta con ese ID     |
| `409`  | `El usuario ya está desactivado`              | La cuenta ya tenía `activo: false`  |
| `409`  | `No podés desactivar tu propia cuenta`        | El `id` es el del usuario del token |

---

## PATCH /api/usuarios/:id/reactivar

Reactiva una cuenta desactivada.

**Acceso:** `Bearer` + rol `ADMIN`.

### Respuesta `200`

```json
{
    "id": 6,
    "email": "profesional@example.com",
    "rol": "PROFESIONAL",
    "activo": true,
    "createdAt": "2026-10-10T12:00:00.000Z",
    "updatedAt": "2026-11-06T12:00:00.000Z"
}
```

### Errores

| Código | Mensaje                                       | Causa                             |
| ------ | --------------------------------------------- | --------------------------------- |
| `400`  | `El ID debe ser un número entero positivo`    | `id` no es un entero positivo     |
| `401`  | `Token de autorización requerido`             | Falta el token                    |
| `403`  | `No tenés permisos para realizar esta acción` | El token no es de un `ADMIN`      |
| `404`  | `Usuario no encontrado`                       | No existe una cuenta con ese ID   |
| `409`  | `El usuario ya está activo`                   | La cuenta ya tenía `activo: true` |
