# Pagos por profesional

Cálculo y registro de liquidaciones mensuales de horas de espacio por
profesional. Se guardan en `pagos_profesional`.

Flujo recomendado:

1. `GET /api/pagos-profesional/calculo` para obtener horas y montos.
2. `POST /api/pagos-profesional` para confirmar y guardar el pago.
3. `GET /api/pagos-profesional` para consultar el historial.

## Resumen

| Método | Ruta                                    | Acceso                  | Descripción                 |
| ------ | --------------------------------------- | ----------------------- | --------------------------- |
| `GET`  | `/api/pagos-profesional/calculo`        | `ADMIN` o `PROFESIONAL` | Calcula horas y montos      |
| `GET`  | `/api/pagos-profesional`                | `ADMIN` o `PROFESIONAL` | Lista el historial          |
| `GET`  | `/api/pagos-profesional/:id`            | `ADMIN` o `PROFESIONAL` | Obtiene un pago             |
| `POST` | `/api/pagos-profesional`                | `ADMIN`                 | Confirma y guarda un pago   |
| `PUT`  | `/api/pagos-profesional/:id`            | `ADMIN`                 | Corrige un pago             |
| `POST` | `/api/pagos-profesional/:id/recalcular` | `ADMIN`                 | Recalcula montos calculados |

`PACIENTE` no tiene acceso.

## Reglas de cálculo

- `profesionalId` y `periodo` (`YYYY-MM`) son obligatorios.
- `tipoEspacio` es opcional; si se omite, se devuelve un ítem por cada tipo
  (`GIMNASIO` y `CONSULTORIO`).
- Las asignaciones `FIJA` se expanden a cada día laboral del mes según
  `diaSemana`. Las `ESPECIFICA` se consideran solo si su `fecha` cae en el
  periodo.
- Para cada fecha se usa la tarifa vigente con precedencia por
  profesional/especialidad. Si la tarifa cambia dentro del mes, se prorratea
  según la fecha de cada asignación.
- `tarifaAplicada` es la vigente al cierre del mes. `tarifasAplicadas` son las
  usadas realmente en el cálculo.
- Si alguna asignación no tiene tarifa: `montoCalculado` es `null` y
  `observaciones` incluye `"SIN_TARIFA"`. Para confirmar el pago, el cliente
  debe enviar `montoConfirmado`.
- Horas y montos son decimales con 2 decimales, por ejemplo `"20.00"` y
  `"30000.00"`; no se usan formatos `HH:mm`.

---

## GET /api/pagos-profesional/calculo

### Query

| Parámetro       | Tipo   | Obligatorio | Descripción                      |
| --------------- | ------ | ----------- | -------------------------------- |
| `profesionalId` | number | Sí          | ID del profesional               |
| `periodo`       | string | Sí          | `YYYY-MM`, por ejemplo `2026-03` |
| `tipoEspacio`   | string | No          | `GIMNASIO` o `CONSULTORIO`       |

Un `PROFESIONAL` ignora `profesionalId` y se calcula a sí mismo.

### Respuesta `200`

```json
{
    "profesionalId": 2,
    "periodo": "2026-03",
    "items": [
        {
            "tipoEspacio": "CONSULTORIO",
            "horasCalculadas": "20.00",
            "montoCalculado": "30000.00",
            "tarifaAplicada": {
                "id": 4,
                "alcance": "ESPECIALIDAD",
                "precioPorHora": "1500.00",
                "fechaDesde": "2026-01-01",
                "fechaHasta": null
            },
            "tarifasAplicadas": [
                {
                    "id": 4,
                    "alcance": "ESPECIALIDAD",
                    "precioPorHora": "1500.00",
                    "fechaDesde": "2026-01-01",
                    "fechaHasta": null
                }
            ],
            "detalle": [
                {
                    "asignacionId": 10,
                    "tipo": "ESPECIFICA",
                    "diaSemana": null,
                    "fecha": "2026-03-02",
                    "horaInicio": "09:00",
                    "horaFin": "12:00",
                    "horas": "3.00",
                    "monto": "4500.00",
                    "tarifaId": 4
                }
            ],
            "observaciones": []
        }
    ]
}
```

---

## POST /api/pagos-profesional

### Body

| Campo             | Tipo          | Obligatorio | Descripción                         |
| ----------------- | ------------- | ----------- | ----------------------------------- |
| `profesionalId`   | number        | Sí          | ID del profesional                  |
| `periodo`         | string        | Sí          | `YYYY-MM`                           |
| `tipoEspacio`     | string        | Sí          | `GIMNASIO` o `CONSULTORIO`          |
| `horasCalculadas` | number/string | Sí          | Horas totales, decimales            |
| `montoCalculado`  | number/string | No          | Puede ser `null` si no había tarifa |
| `montoConfirmado` | number/string | Sí          | Mayor a 0                           |
| `comentario`      | string\|null  | No          | Observación opcional                |
| `fechaPago`       | string        | Sí          | `YYYY-MM-DD`                        |

`confirmadoPorUsuarioId` no se envía: se toma del usuario autenticado.

Ejemplo:

```json
{
    "profesionalId": 2,
    "periodo": "2026-03",
    "tipoEspacio": "CONSULTORIO",
    "horasCalculadas": "20.00",
    "montoCalculado": "30000.00",
    "montoConfirmado": "30000.00",
    "comentario": "Pago de marzo",
    "fechaPago": "2026-03-31"
}
```

Devuelve `201` con `estado: "PAGADO"` y las relaciones `profesional` y
`confirmadoPor`. Existe una única combinación permitida por
`(profesionalId, periodo, tipoEspacio)`.

### Errores

| Código | Causa                                                          |
| ------ | -------------------------------------------------------------- |
| `400`  | Faltan campos o hay periodo/horas/montos/fechas inválidos      |
| `401`  | Falta el token                                                 |
| `403`  | El usuario no es `ADMIN`                                       |
| `404`  | No existe el profesional                                       |
| `409`  | Ya hay un pago para ese profesional, periodo y tipo de espacio |

---

## GET /api/pagos-profesional

Devuelve `200` con el historial ordenado por `periodo` descendente,
`tipoEspacio` ascendente e `id` descendente.

Filtros opcionales: `profesionalId`, `periodo` y `tipoEspacio`. Un
`PROFESIONAL` siempre ve solo sus pagos, sin importar el `profesionalId`
enviado.

## GET /api/pagos-profesional/:id

Devuelve `200` con el pago. Un `PROFESIONAL` recibe `403` si el pago es de
otro profesional.

## PUT /api/pagos-profesional/:id

Solo admite `montoConfirmado`, `comentario` y `fechaPago`, todos opcionales
con al menos uno presente. No cambia `profesionalId`, `periodo`,
`tipoEspacio`, `horasCalculadas` ni `montoCalculado`.

```json
{
    "montoConfirmado": "31000.00",
    "comentario": "Ajuste por tarifa actualizada"
}
```

Devuelve `200` con el pago corregido.

## POST /api/pagos-profesional/:id/recalcular

Vuelve a calcular `horasCalculadas` y `montoCalculado` desde las asignaciones
del periodo. **No modifica** `montoConfirmado`, `comentario`, `estado` ni
`fechaPago`.

Devuelve `200` con el pago actualizado.
