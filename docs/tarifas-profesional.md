# Tarifas por profesional

Configuración de precios por hora vigentes según profesional o especialidad y
tipo de espacio. Se guardan en `tarifas_profesional` y se usan tanto para el
cálculo de pagos como para la consulta de vigencias.

## Resumen

| Método | Ruta                           | Acceso                  | Descripción          |
| ------ | ------------------------------ | ----------------------- | -------------------- |
| `GET`  | `/api/tarifas-profesional`     | `ADMIN` o `PROFESIONAL` | Lista tarifas        |
| `GET`  | `/api/tarifas-profesional/:id` | `ADMIN` o `PROFESIONAL` | Obtiene una tarifa   |
| `POST` | `/api/tarifas-profesional`     | `ADMIN`                 | Crea una tarifa      |
| `PUT`  | `/api/tarifas-profesional/:id` | `ADMIN`                 | Actualiza una tarifa |

`PACIENTE` no tiene acceso. No hay `DELETE`: para bajar una vigencia se envía
`fechaHasta` por `PUT`.

## Reglas generales

- `alcance` es `ESPECIALIDAD` o `PROFESIONAL`.
- Si `alcance` es `ESPECIALIDAD`, se envía `especialidad` y **no**
  `profesionalId`.
- Si `alcance` es `PROFESIONAL`, se envía `profesionalId` y **no**
  `especialidad`.
- `tipoEspacio` es `GIMNASIO` o `CONSULTORIO`.
- `precioPorHora` debe ser mayor a `0`, con hasta 2 decimales. Se responde
  siempre con 2 decimales, por ejemplo `"1500.00"`.
- `fechaDesde` y `fechaHasta` usan `YYYY-MM-DD`. `fechaHasta: null` indica que
  la tarifa está vigente.
- No puede existir solape de rangos para la misma clave:
  `(alcance, especialidad | profesionalId, tipoEspacio)`.
- Al resolver una tarifa para una fecha, se busca primero por
  `PROFESIONAL`; si no hay, se usa la de `ESPECIALIDAD` del profesional. Ver
  [pagos-profesional.md](./pagos-profesional.md).

---

## POST /api/tarifas-profesional

### Body

| Campo           | Tipo          | Obligatorio | Descripción                                |
| --------------- | ------------- | ----------- | ------------------------------------------ |
| `alcance`       | string        | Sí          | `ESPECIALIDAD` o `PROFESIONAL`             |
| `especialidad`  | string        | Condicional | Obligatorio si `alcance = ESPECIALIDAD`    |
| `profesionalId` | number        | Condicional | Obligatorio si `alcance = PROFESIONAL`     |
| `tipoEspacio`   | string        | Sí          | `GIMNASIO` o `CONSULTORIO`                 |
| `precioPorHora` | number/string | Sí          | Mayor a 0, hasta 2 decimales               |
| `fechaDesde`    | string        | Sí          | `YYYY-MM-DD`                               |
| `fechaHasta`    | string\|null  | No          | `YYYY-MM-DD`; `null` indica tarifa vigente |

Por especialidad:

```json
{
    "alcance": "ESPECIALIDAD",
    "especialidad": "Clínica médica",
    "tipoEspacio": "CONSULTORIO",
    "precioPorHora": 1500,
    "fechaDesde": "2026-01-01"
}
```

Por profesional:

```json
{
    "alcance": "PROFESIONAL",
    "profesionalId": 2,
    "tipoEspacio": "GIMNASIO",
    "precioPorHora": "2000.00",
    "fechaDesde": "2026-03-01",
    "fechaHasta": "2026-03-31"
}
```

Devuelve `201` con la tarifa creada, incluido `profesional` cuando aplica.

### Errores

| Código | Causa                                                                         |
| ------ | ----------------------------------------------------------------------------- |
| `400`  | Faltan campos, precio inválido, fechas inválidas o combinación incorrecta     |
| `401`  | Falta el token                                                                |
| `403`  | El usuario no es `ADMIN`                                                      |
| `404`  | No existe el profesional o ningún profesional con esa especialidad            |
| `409`  | La tarifa se superpone con otra vigente para la misma clave y tipo de espacio |

---

## GET /api/tarifas-profesional

Devuelve `200` con las tarifas ordenadas por `fechaDesde` descendente y, ante
empate, por `id` descendente.

Filtros opcionales (query): `alcance`, `especialidad`, `profesionalId`,
`tipoEspacio`, `vigente` y `busqueda`.

`busqueda` (hasta 100 caracteres) busca sin distinguir mayúsculas en la
`especialidad` y en nombre, apellido y especialidad del profesional. Si es
numérico, también por `id` de la tarifa o de profesional. Aplica también a los
dos listados que recibe un `PROFESIONAL` (propias y de su especialidad).

El frontend la usa con un debounce de 300 ms, para no consultar la base en cada tecla.

Ejemplo: `GET /api/tarifas-profesional?busqueda=kinesio`.

Responde `400` (`La búsqueda debe ser un texto de hasta 100 caracteres`) si
`busqueda` llega repetida o es demasiado larga.

- `vigente=true` → `fechaHasta IS NULL`.
- `vigente=false` → `fechaHasta IS NOT NULL`.

Un `PROFESIONAL` ignora `alcance`, `especialidad` y `profesionalId`, y recibe
sus tarifas propias más las de su especialidad, sin duplicados.

## GET /api/tarifas-profesional/:id

Devuelve `200` con la tarifa y su relación `profesional`. Un `PROFESIONAL`
recibe `403` si la tarifa no es suya ni de su especialidad.

## PUT /api/tarifas-profesional/:id

Acepta los mismos campos que `POST`, todos opcionales. Se requiere al menos un
campo. Se vuelven a validar la combinación de alcance, el precio, las fechas,
las referencias y el solape.

Para cerrar una vigencia:

```json
{
    "fechaHasta": "2026-03-31"
}
```

Devuelve `200` con la tarifa actualizada.
