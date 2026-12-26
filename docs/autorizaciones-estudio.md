# Autorizaciones de estudio

Autorizaciones (`autorizaciones_estudio`) que permiten a un profesional
consultar el archivo de un estudio durante un período. El estado es
`DISPONIBLE` al crearla y pasa a `VENCIDO` al revocarla.

**Acceso:** todos los endpoints requieren `Bearer`. `PACIENTE` puede consultar,
crear, editar, revocar y eliminar autorizaciones solo de sus propios estudios.
`ADMIN` tiene acceso completo; `PROFESIONAL` también, salvo editar y eliminar.

## Resumen

| Método   | Ruta                                     | Acceso                                        | Descripción                |
| -------- | ---------------------------------------- | --------------------------------------------- | -------------------------- |
| `GET`    | `/api/autorizacionestudios`              | `ADMIN`, `PROFESIONAL` o `PACIENTE`           | Lista autorizaciones       |
| `GET`    | `/api/autorizacionestudios/:id`          | `ADMIN`, `PROFESIONAL` o `PACIENTE`           | Obtiene una autorización   |
| `GET`    | `/api/autorizacionestudios/:id/vigencia` | `ADMIN`, `PROFESIONAL` o `PACIENTE`           | Consulta si está vigente   |
| `POST`   | `/api/autorizacionestudios`              | `ADMIN`, `PROFESIONAL` o `PACIENTE`           | Crea una autorización      |
| `PATCH`  | `/api/autorizacionestudios/:id/revocar`  | `ADMIN`, `PROFESIONAL` o `PACIENTE` (propias) | Revoca una autorización    |
| `PUT`    | `/api/autorizacionestudios/:id`          | `ADMIN` o `PACIENTE` (propias)                | Actualiza una autorización |
| `DELETE` | `/api/autorizacionestudios/:id`          | `ADMIN` o `PACIENTE` (propias)                | Elimina una autorización   |

---

## POST /api/autorizacionestudios

### Body

| Campo               | Tipo   | Obligatorio | Descripción                         |
| ------------------- | ------ | ----------- | ----------------------------------- |
| `estudioId`         | number | Sí          | ID del estudio                      |
| `profesionalId`     | number | Sí          | ID del profesional autorizado       |
| `fechaAutorizacion` | string | Sí          | `YYYY-MM-DD`                        |
| `fechaVencimiento`  | string | Sí          | `YYYY-MM-DD`, ≥ `fechaAutorizacion` |

```json
{
    "estudioId": 5,
    "profesionalId": 2,
    "fechaAutorizacion": "2026-11-01",
    "fechaVencimiento": "2026-12-01"
}
```

Para `PACIENTE`, el `estudioId` debe pertenecer a su perfil; un estudio ajeno
devuelve `404`.

Devuelve `201` con `estado: "DISPONIBLE"`.

### Errores

| Código | Causa                                                                   |
| ------ | ----------------------------------------------------------------------- |
| `400`  | IDs inválidos, fechas mal formateadas o vencimiento anterior al inicio  |
| `401`  | Falta el token                                                          |
| `403`  | El token no tiene un rol habilitado                                     |
| `404`  | No existe el estudio/profesional o el recurso pertenece a otro paciente |
| `409`  | Ya hay una autorización vigente para ese profesional y estudio          |

## GET /api/autorizacionestudios

Devuelve `200` con el listado de autorizaciones ordenado por `id`, incluyendo
`estudio` (`id`, `tipo`) y `profesional` (`id`, `nombre`, `apellido`,
`especialidad`). Para `PACIENTE`, solo se incluyen las autorizaciones de sus
estudios.

| Parámetro  | Tipo   | Descripción                                                                                                                                                                                                                |
| ---------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `busqueda` | string | Opcional, hasta 100 caracteres. Busca (sin distinguir mayúsculas) en `estado`, `fechaAutorizacion`, `fechaVencimiento`, tipo del estudio y nombre/apellido del profesional. Si es numérico, también por `id` y `estudioId` |

El frontend la usa con un debounce de 300 ms. Ejemplo:
`GET /api/autorizacionestudios?busqueda=gomez`. Responde `400` con
`La búsqueda debe ser un texto de hasta 100 caracteres` si `busqueda` está
repetida o es demasiado larga.

## GET /api/autorizacionestudios/:id

Devuelve `200` con la autorización, incluyendo `estudio` (`id`, `tipo`) y
`profesional` (`id`, `nombre`, `apellido`, `especialidad`). `400` si el ID no es
un entero positivo y `404` si no existe o pertenece a otro paciente.

## GET /api/autorizacionestudios/:id/vigencia

Devuelve `200` con el estado calculado:

```json
{
    "id": 5,
    "estaVigente": true,
    "estaVencida": false
}
```

Está vigente si `estado === 'DISPONIBLE'` y `fechaVencimiento >=` la fecha
actual. Responde `404` si no existe la autorización o pertenece a otro paciente.

## PATCH /api/autorizacionestudios/:id/revocar

Cambia el estado a `VENCIDO` y devuelve `200` con la autorización actualizada.
Responde `404` si no existe o si pertenece a otro paciente.

## PUT /api/autorizacionestudios/:id

Body JSON con al menos uno de `fechaAutorizacion`, `fechaVencimiento`
(`YYYY-MM-DD`), `estado` (`DISPONIBLE` o `VENCIDO`) o `profesionalId`. Devuelve
`200` con la autorización actualizada, sin `estudio` ni `profesional`.

| Código | Causa                                                                              |
| ------ | ---------------------------------------------------------------------------------- |
| `400`  | Algún dato es inválido, no se envía ninguno o el vencimiento es anterior al inicio |
| `404`  | No existe la autorización o el profesional, o la autorización es de otro paciente  |
| `409`  | Quedaría vigente y ya hay otra autorización vigente para ese profesional y estudio |

## DELETE /api/autorizacionestudios/:id

Elimina la autorización y devuelve `200` con
`{ "mensaje": "Autorización eliminada" }`. Responde `404` si no existe o
pertenece a otro paciente.
