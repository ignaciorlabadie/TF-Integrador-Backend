# Pacientes

Registro y gestión de pacientes. Cada paciente tiene un perfil en `pacientes`
y una cuenta asociada en `users` con rol `PACIENTE`.

> El alta pública de un paciente crea **ambos registros en una sola
> transacción**: si falla cualquier paso, no queda ni la cuenta ni el perfil.

## Resumen

| Método   | Ruta                            | Acceso      | Descripción                                    |
| -------- | ------------------------------- | ----------- | ---------------------------------------------- |
| `POST`   | `/api/pacientes`                | Público     | Registra un paciente (cuenta + perfil)         |
| `POST`   | `/api/pacientes/admin`          | `ADMIN`     | Da de alta un paciente desde la administración |
| `GET`    | `/api/pacientes`                | `ADMIN`     | Lista todos los pacientes                      |
| `GET`    | `/api/pacientes/me`             | Autenticado | Devuelve el perfil del paciente autenticado    |
| `PUT`    | `/api/pacientes/me`             | Autenticado | Actualiza el perfil propio                     |
| `GET`    | `/api/pacientes/:id`            | `ADMIN`     | Obtiene un paciente por ID                     |
| `PUT`    | `/api/pacientes/:id`            | `ADMIN`     | Actualiza un paciente                          |
| `PATCH`  | `/api/pacientes/:id/desactivar` | `ADMIN`     | Baja lógica: desactiva la cuenta del paciente  |
| `PATCH`  | `/api/pacientes/:id/reactivar`  | `ADMIN`     | Reactiva la cuenta del paciente                |
| `DELETE` | `/api/pacientes/:id`            | `ADMIN`     | Elimina un paciente y su cuenta                |

> **Baja de un paciente.** Si el paciente no tiene historial (turnos ni
> estudios), `DELETE` borra el perfil y la cuenta. Si tiene historial, no se
> puede borrar sin perderlo: se lo desactiva con `PATCH .../desactivar`, que
> conserva todos sus registros y le impide usar el sistema.

> `GET /me` y `PUT /me` están pensados para usuarios con perfil de paciente.
> Si el usuario autenticado no tiene perfil de paciente (por ejemplo, un
> `ADMIN` o un `PROFESIONAL`), responden `404`.

---

## POST /api/pacientes

Registro público de pacientes. Crea la cuenta (`rol: PACIENTE`) y el perfil en
una transacción.

**Acceso:** público.

### Body

| Campo             | Tipo   | Obligatorio | Descripción                            |
| ----------------- | ------ | ----------- | -------------------------------------- |
| `email`           | string | Sí          | Email único de la cuenta               |
| `password`        | string | Sí          | Contraseña de 8 a 72 caracteres        |
| `nombre`          | string | Sí          | Entre 2 y 100 caracteres               |
| `apellido`        | string | Sí          | Entre 2 y 100 caracteres               |
| `dni`             | string | Sí          | Entre 7 y 8 dígitos, único             |
| `telefono`        | string | Sí          | Entre 6 y 25 dígitos, con `+` opcional |
| `fechaNacimiento` | string | Sí          | Fecha `YYYY-MM-DD`, no futura          |
| `direccion`       | string | Sí          | Entre 3 y 150 caracteres               |

```json
{
    "email": "paciente@example.com",
    "password": "Password123",
    "nombre": "Ana",
    "apellido": "Gomez",
    "dni": "12345678",
    "telefono": "+5491112345678",
    "fechaNacimiento": "1990-05-14",
    "direccion": "Calle Falsa 123"
}
```

### Respuesta `201`

```json
{
    "id": 3,
    "usuarioId": 10,
    "nombre": "Ana",
    "apellido": "Gomez",
    "dni": "12345678",
    "telefono": "+5491112345678",
    "fechaNacimiento": "1990-05-14",
    "direccion": "Calle Falsa 123",
    "createdAt": "2026-11-06T12:00:00.000Z",
    "updatedAt": "2026-11-06T12:00:00.000Z",
    "usuario": {
        "id": 10,
        "email": "paciente@example.com",
        "rol": "PACIENTE",
        "activo": true,
        "createdAt": "2026-11-06T12:00:00.000Z",
        "updatedAt": "2026-11-06T12:00:00.000Z"
    }
}
```

La cuenta se crea con `emailVerificado = false` y se envía de forma asíncrona
un email de bienvenida al `email` indicado, con el enlace de verificación
`${FRONTEND_URL}/verificar-email?token=...`. Hasta confirmarlo, el login
responde `403` (ver [`POST /api/auth/verificar-email`](./auth.md#post-apiauthverificar-email)).
Si el envío falla, el alta igual responde `201` y el error queda registrado en
el servidor.

### Errores

| Código | Mensaje                                                             | Causa                             |
| ------ | ------------------------------------------------------------------- | --------------------------------- |
| `400`  | `Datos de paciente inválidos`                                       | El body no es un objeto           |
| `400`  | `El email no tiene un formato válido`                               | Email inválido                    |
| `400`  | `La contraseña debe tener entre 8 y 72 caracteres`                  | Contraseña inválida               |
| `400`  | `El nombre debe tener entre 2 y 100 caracteres`                     | Nombre inválido                   |
| `400`  | `El apellido debe tener entre 2 y 100 caracteres`                   | Apellido inválido                 |
| `400`  | `El DNI debe tener entre 7 y 8 dígitos`                             | DNI inválido                      |
| `400`  | `El teléfono debe tener entre 6 y 25 dígitos, con prefijo opcional` | Teléfono inválido                 |
| `400`  | `La fecha de nacimiento no es válida`                               | Formato incorrecto o fecha futura |
| `400`  | `La dirección debe tener entre 3 y 150 caracteres`                  | Dirección inválida                |
| `409`  | `El email ya está registrado`                                       | El email ya existe                |
| `409`  | `El DNI ya está registrado`                                         | El DNI ya existe                  |

---

## POST /api/pacientes/admin

Alta de un paciente hecha por un `ADMIN` desde el listado de pacientes (por
ejemplo, cuando la persona se anota en recepción). Hace exactamente lo mismo
que el [registro público](#post-apipacientes): crea la cuenta (`rol: PACIENTE`)
y el perfil en una transacción, con `emailVerificado = false`, y envía el email
de bienvenida con el enlace de verificación.

La diferencia es el control de acceso: en lugar de reCAPTCHA exige un token de
`ADMIN`. Es un endpoint aparte y no un `POST /api/pacientes` con token opcional
para que cada ruta tenga una sola regla de acceso, y porque el endpoint decide
el rol de la cuenta: el cliente nunca lo envía.

**Acceso:** `Bearer` + rol `ADMIN`.

### Body

El mismo que [`POST /api/pacientes`](#body), sin `recaptchaToken`. La
contraseña que carga el `ADMIN` es la inicial: el paciente puede cambiarla
desde "Mi cuenta" o con la recuperación de contraseña.

### Respuesta `201`

Igual que [`POST /api/pacientes`](#respuesta-201).

### Errores

Los mismos `400` y `409` que [`POST /api/pacientes`](#errores), más:

| Código | Mensaje                                       | Causa                    |
| ------ | --------------------------------------------- | ------------------------ |
| `401`  | `Token de autorización requerido`             | No se envió token        |
| `403`  | `No tenés permisos para realizar esta acción` | El usuario no es `ADMIN` |

---

## GET /api/pacientes

Lista todos los pacientes junto con su cuenta de usuario.

**Acceso:** `Bearer` + rol `ADMIN`.

### Filtros (query)

| Parámetro  | Tipo   | Descripción                                                                                                                                               |
| ---------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `busqueda` | string | Hasta 100 caracteres. Busca (sin distinguir mayúsculas) en `nombre`, `apellido`, `dni`, `telefono` y email de la cuenta. Si es numérico, también por `id` |

El frontend la usa con un debounce de 300 ms, para no consultar la base en cada tecla.

Ejemplo: `GET /api/pacientes?busqueda=perez`.

### Respuesta `200`

```json
[
    {
        "id": 1,
        "usuarioId": 4,
        "nombre": "Juan",
        "apellido": "Perez",
        "dni": "30111222",
        "telefono": "1122334455",
        "fechaNacimiento": "1990-05-14",
        "direccion": "Av. Siempreviva 742",
        "createdAt": "2026-10-10T12:00:00.000Z",
        "updatedAt": "2026-10-10T12:00:00.000Z",
        "usuario": {
            "id": 4,
            "email": "paciente1@tfi.local.com",
            "rol": "PACIENTE",
            "activo": true,
            "createdAt": "2026-10-10T12:00:00.000Z",
            "updatedAt": "2026-10-10T12:00:00.000Z"
        }
    }
]
```

Los pacientes se devuelven ordenados por `id` ascendente.

### Errores

| Código | Mensaje                                                 | Causa                                 |
| ------ | ------------------------------------------------------- | ------------------------------------- |
| `400`  | `La búsqueda debe ser un texto de hasta 100 caracteres` | `busqueda` repetida o demasiado larga |
| `401`  | `Token de autorización requerido`                       | Falta el token                        |
| `403`  | `No tenés permisos para realizar esta acción`           | El token no es de un `ADMIN`          |

---

## GET /api/pacientes/me

Devuelve el perfil del paciente asociado al usuario autenticado.

**Acceso:** autenticado (`Bearer`).

### Respuesta `200`

```json
{
    "id": 1,
    "usuarioId": 4,
    "nombre": "Juan",
    "apellido": "Perez",
    "dni": "30111222",
    "telefono": "1122334455",
    "fechaNacimiento": "1990-05-14",
    "direccion": "Av. Siempreviva 742",
    "createdAt": "2026-10-10T12:00:00.000Z",
    "updatedAt": "2026-10-10T12:00:00.000Z",
    "usuario": {
        "id": 4,
        "email": "paciente1@tfi.local.com",
        "rol": "PACIENTE",
        "activo": true,
        "createdAt": "2026-10-10T12:00:00.000Z",
        "updatedAt": "2026-10-10T12:00:00.000Z"
    }
}
```

### Errores

| Código | Mensaje                           | Causa                                              |
| ------ | --------------------------------- | -------------------------------------------------- |
| `401`  | `Token de autorización requerido` | Falta el token                                     |
| `401`  | `Autenticación requerida`         | El token no contiene un usuario                    |
| `404`  | `Paciente no encontrado`          | El usuario autenticado no tiene perfil de paciente |

---

## PUT /api/pacientes/me

Actualiza los datos del perfil del paciente autenticado. No permite cambiar el
email ni la contraseña (para eso se usa `PUT /api/usuarios/:id`).

**Acceso:** autenticado (`Bearer`).

### Body

Se debe enviar al menos uno de los campos:

| Campo             | Tipo   | Descripción                            |
| ----------------- | ------ | -------------------------------------- |
| `nombre`          | string | Entre 2 y 100 caracteres               |
| `apellido`        | string | Entre 2 y 100 caracteres               |
| `dni`             | string | Entre 7 y 8 dígitos, único             |
| `telefono`        | string | Entre 6 y 25 dígitos, con `+` opcional |
| `fechaNacimiento` | string | Fecha `YYYY-MM-DD`, no futura          |
| `direccion`       | string | Entre 3 y 150 caracteres               |

```json
{
    "telefono": "+5491198765432",
    "direccion": "Nueva Direccion 456"
}
```

### Respuesta `200`

Devuelve el paciente actualizado con su usuario:

```json
{
    "id": 1,
    "usuarioId": 4,
    "nombre": "Juan",
    "apellido": "Perez",
    "dni": "30111222",
    "telefono": "+5491198765432",
    "fechaNacimiento": "1990-05-14",
    "direccion": "Nueva Direccion 456",
    "createdAt": "2026-10-10T12:00:00.000Z",
    "updatedAt": "2026-11-06T12:00:00.000Z",
    "usuario": {
        "id": 4,
        "email": "paciente1@tfi.local.com",
        "rol": "PACIENTE",
        "activo": true,
        "createdAt": "2026-10-10T12:00:00.000Z",
        "updatedAt": "2026-10-10T12:00:00.000Z"
    }
}
```

### Errores

| Código | Mensaje                            | Causa                                              |
| ------ | ---------------------------------- | -------------------------------------------------- |
| `400`  | `Datos de actualización inválidos` | No se envió ningún campo o alguno es inválido      |
| `401`  | `Token de autorización requerido`  | Falta el token                                     |
| `401`  | `Autenticación requerida`          | El token no contiene un usuario                    |
| `404`  | `Paciente no encontrado`           | El usuario autenticado no tiene perfil de paciente |
| `409`  | `El DNI ya está registrado`        | El DNI pertenece a otro paciente                   |

---

## GET /api/pacientes/:id

Obtiene un paciente por su ID, junto con su cuenta de usuario.

**Acceso:** `Bearer` + rol `ADMIN`.

### Parámetros

| Parámetro | Ubicación | Descripción              |
| --------- | --------- | ------------------------ |
| `id`      | path      | ID numérico del paciente |

### Respuesta `200`

```json
{
    "id": 1,
    "usuarioId": 4,
    "nombre": "Juan",
    "apellido": "Perez",
    "dni": "30111222",
    "telefono": "1122334455",
    "fechaNacimiento": "1990-05-14",
    "direccion": "Av. Siempreviva 742",
    "createdAt": "2026-10-10T12:00:00.000Z",
    "updatedAt": "2026-10-10T12:00:00.000Z",
    "usuario": {
        "id": 4,
        "email": "paciente1@tfi.local.com",
        "rol": "PACIENTE",
        "activo": true,
        "createdAt": "2026-10-10T12:00:00.000Z",
        "updatedAt": "2026-10-10T12:00:00.000Z"
    }
}
```

### Errores

| Código | Mensaje                                       | Causa                            |
| ------ | --------------------------------------------- | -------------------------------- |
| `400`  | `El ID debe ser un número entero positivo`    | `id` no es un entero positivo    |
| `401`  | `Token de autorización requerido`             | Falta el token                   |
| `403`  | `No tenés permisos para realizar esta acción` | El token no es de un `ADMIN`     |
| `404`  | `Paciente no encontrado`                      | No existe un paciente con ese ID |

---

## PUT /api/pacientes/:id

Actualiza los datos de un paciente.

**Acceso:** `Bearer` + rol `ADMIN`.

### Body

Se debe enviar al menos uno de los campos:

| Campo             | Tipo   | Descripción                            |
| ----------------- | ------ | -------------------------------------- |
| `nombre`          | string | Entre 2 y 100 caracteres               |
| `apellido`        | string | Entre 2 y 100 caracteres               |
| `dni`             | string | Entre 7 y 8 dígitos, único             |
| `telefono`        | string | Entre 6 y 25 dígitos, con `+` opcional |
| `fechaNacimiento` | string | Fecha `YYYY-MM-DD`, no futura          |
| `direccion`       | string | Entre 3 y 150 caracteres               |

```json
{
    "direccion": "Otra Direccion 789"
}
```

### Respuesta `200`

Devuelve el paciente actualizado con su usuario (mismo formato que
`GET /api/pacientes/:id`).

### Errores

| Código | Mensaje                                       | Causa                                         |
| ------ | --------------------------------------------- | --------------------------------------------- |
| `400`  | `El ID debe ser un número entero positivo`    | `id` no es un entero positivo                 |
| `400`  | `Datos de actualización inválidos`            | No se envió ningún campo o alguno es inválido |
| `401`  | `Token de autorización requerido`             | Falta el token                                |
| `403`  | `No tenés permisos para realizar esta acción` | El token no es de un `ADMIN`                  |
| `404`  | `Paciente no encontrado`                      | No existe un paciente con ese ID              |
| `409`  | `El DNI ya está registrado`                   | El DNI pertenece a otro paciente              |

---

## PATCH /api/pacientes/:id/desactivar

Baja lógica de un paciente: desactiva su cuenta (`users.activo = false`).
Se conservan el perfil, los turnos y los estudios. El paciente no puede iniciar
sesión y sus tokens ya emitidos dejan de servir.

**Acceso:** `Bearer` + rol `ADMIN`.

### Respuesta `200`

Devuelve el paciente con su cuenta (`usuario.activo: false`), con el mismo
formato que `GET /api/pacientes/:id`.

### Errores

| Código | Mensaje                                       | Causa                            |
| ------ | --------------------------------------------- | -------------------------------- |
| `400`  | `El ID debe ser un número entero positivo`    | `id` no es un entero positivo    |
| `401`  | `Token de autorización requerido`             | Falta el token                   |
| `403`  | `No tenés permisos para realizar esta acción` | El token no es de un `ADMIN`     |
| `404`  | `Paciente no encontrado`                      | No existe un paciente con ese ID |
| `409`  | `El usuario ya está desactivado`              | La cuenta ya estaba desactivada  |

---

## PATCH /api/pacientes/:id/reactivar

Vuelve a activar la cuenta de un paciente desactivado.

**Acceso:** `Bearer` + rol `ADMIN`.

### Respuesta `200`

Devuelve el paciente con su cuenta (`usuario.activo: true`).

### Errores

Los mismos que `desactivar`, salvo el `409`: `El usuario ya está activo`
si la cuenta no estaba desactivada.

---

## DELETE /api/pacientes/:id

Elimina un paciente y su cuenta de usuario asociada en una transacción.

**Acceso:** `Bearer` + rol `ADMIN`.

### Parámetros

| Parámetro | Ubicación | Descripción              |
| --------- | --------- | ------------------------ |
| `id`      | path      | ID numérico del paciente |

### Respuesta `204`

Sin body.

### Comportamiento

- No se permite eliminar un paciente que tenga **turnos** o **estudios**
  asociados. En ese caso responde `409` y no borra nada: para darlo de baja
  hay que desactivarlo (`PATCH /api/pacientes/:id/desactivar`).
- Si se puede eliminar, se borra primero el registro de `pacientes` y luego la
  cuenta de `users`, dentro de una misma transacción.

### Errores

| Código | Mensaje                                                                                                     | Causa                                    |
| ------ | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `400`  | `El ID debe ser un número entero positivo`                                                                  | `id` no es un entero positivo            |
| `401`  | `Token de autorización requerido`                                                                           | Falta el token                           |
| `403`  | `No tenés permisos para realizar esta acción`                                                               | El token no es de un `ADMIN`             |
| `404`  | `Paciente no encontrado`                                                                                    | No existe un paciente con ese ID         |
| `409`  | `No se puede eliminar el paciente porque tiene turnos o estudios asociados. Podés desactivarlo en su lugar` | El paciente tiene registros dependientes |
