# Estudios

Estudios médicos (`estudios`) de los pacientes y sus archivos. Los archivos se
guardan en Supabase Storage; la API no sirve el binario, sino una URL firmada
temporal.

## Resumen

| Método   | Ruta                                 | Acceso                              | Descripción               |
| -------- | ------------------------------------ | ----------------------------------- | ------------------------- |
| `GET`    | `/api/estudios`                      | `ADMIN` o `PROFESIONAL`             | Lista todos los estudios  |
| `GET`    | `/api/estudios/:id`                  | `ADMIN`, `PROFESIONAL` o `PACIENTE` | Obtiene un estudio por ID |
| `GET`    | `/api/estudios/paciente/:pacienteId` | `ADMIN` o `PACIENTE`                | Estudios de un paciente   |
| `POST`   | `/api/estudios`                      | `ADMIN` o `PACIENTE`                | Registra un estudio       |
| `PUT`    | `/api/estudios/:id/archivo`          | `ADMIN`, `PROFESIONAL` o `PACIENTE` | Reemplaza el archivo      |
| `GET`    | `/api/estudios/:id/archivo`          | `ADMIN`, `PROFESIONAL` o `PACIENTE` | URL firmada del archivo   |
| `PUT`    | `/api/estudios/:id`                  | `ADMIN` o `PACIENTE` (propios)      | Actualiza un estudio      |
| `DELETE` | `/api/estudios/:id`                  | `ADMIN` o `PACIENTE` (propios)      | Elimina un estudio        |

---

## POST /api/estudios

Los datos se envían como `multipart/form-data` (no JSON).

| Campo         | Tipo   | Obligatorio | Descripción                                                    |
| ------------- | ------ | ----------- | -------------------------------------------------------------- |
| `pacienteId`  | number | Solo ADMIN  | ID del paciente existente; para `PACIENTE` se deriva del token |
| `tipo`        | string | Sí          | Entre 1 y 100 caracteres                                       |
| `fecha`       | string | Sí          | `YYYY-MM-DD`                                                   |
| `descripcion` | string | Sí          | Texto libre, no vacío                                          |
| `archivo`     | file   | No          | PDF, JPEG o PNG, máximo 10 MB                                  |

Ejemplo con `curl`:

```bash
curl -X POST http://localhost:3000/api/estudios \
  -H "Authorization: Bearer <token>" \
  -F "pacienteId=4" \
  -F "tipo=Radiografía" \
  -F "fecha=2026-11-20" \
  -F "descripcion=Control postoperatorio" \
  -F "archivo=@estudio.pdf"
```

Devuelve `201` con el estudio. `archivoURL` guarda la ruta interna en
Supabase (por ejemplo `estudios/4/archivo.pdf`) y es `null` si no se envió
archivo.

### Errores

| Código | Causa                                                                |
| ------ | -------------------------------------------------------------------- |
| `400`  | Falta algún campo obligatorio, fecha inválida o archivo no permitido |
| `401`  | Falta el token                                                       |
| `403`  | El token no es de un `ADMIN`                                         |
| `404`  | No existe el paciente                                                |

## GET /api/estudios

Devuelve `200` con todos los estudios ordenados por fecha descendente. Cada
estudio incluye su `paciente` (`id`, `nombre`, `apellido`).

| Parámetro  | Tipo   | Descripción                                                                                                                                                                                        |
| ---------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `busqueda` | string | Opcional, hasta 100 caracteres. Busca (sin distinguir mayúsculas) en `tipo`, `descripcion`, `fecha` (`AAAA-MM-DD`) y nombre/apellido del paciente. Si es numérico, también por `id` y `pacienteId` |

El frontend la usa con un debounce de 300 ms, para no consultar la base en cada
tecla. Ejemplo: `GET /api/estudios?busqueda=radiografia`. Responde `400` con
`La búsqueda debe ser un texto de hasta 100 caracteres` si `busqueda` está
repetida o es demasiado larga.

## GET /api/estudios/:id

Devuelve `200` con el estudio, el `paciente` (`id`, `nombre`, `apellido`,
`dni`) y sus autorizaciones con el profesional. Un `PACIENTE` solo puede ver su
propio estudio; si pide uno ajeno responde `404`. Responde `400` si el ID es
inválido.

## GET /api/estudios/paciente/:pacienteId

Devuelve `200` con los estudios del paciente. Incluye solo las autorizaciones
con estado `DISPONIBLE` y `fechaVencimiento` no pasada. Responde `404` si el
paciente no existe. Cuando quien consulta es un `PACIENTE`, el `pacienteId` de
la ruta se ignora y se usa su perfil del token, por lo que no puede listar
estudios de otros pacientes.

Acepta el mismo parámetro `busqueda` que `GET /api/estudios`, aplicado solo a
los estudios de ese paciente: busca en `tipo`, `descripcion` y `fecha`, y por
`id` si es numérico.

## PUT /api/estudios/:id/archivo

`multipart/form-data` con un único campo `archivo`, obligatorio (PDF, JPEG o
PNG, hasta 10 MB). Reemplaza el archivo anterior y lo elimina del storage.
Devuelve `200` con el estudio actualizado. Responde `400` si falta el archivo
y `404` si no existe el estudio.

## PUT /api/estudios/:id

Body JSON con al menos uno de `tipo` (1 a 100 caracteres), `fecha`
(`YYYY-MM-DD`) o `descripcion` (no vacía). Los demás campos se ignoran.
Devuelve `200` con el estudio actualizado, sin `paciente` ni `autorizaciones`.
Responde `400` si algún dato es inválido o no se envía ninguno, y `404` si el
estudio no existe o pertenece a otro paciente.

## DELETE /api/estudios/:id

Elimina el estudio y todas sus autorizaciones en una misma transacción, y
después su archivo del storage, si tiene. Devuelve `200` con
`{ "mensaje": "Estudio eliminado" }`. Responde `404` si no existe o pertenece a
otro paciente.

## GET /api/estudios/:id/archivo

Devuelve `200` con una URL firmada de Supabase y su validez:

```json
{
    "url": "https://.../archivo.pdf?token=...",
    "expiresIn": 3600
}
```

`expiresIn` se configura con `SUPABASE_SIGNED_URL_TTL` (por defecto `3600`
segundos). Responde `404` si no existe el estudio o si no tiene archivo.
