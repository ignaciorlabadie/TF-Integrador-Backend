import { Op } from 'sequelize'
import {
    AsignacionEspacio,
    Espacio,
    Profesional,
    type TarifaProfesional,
} from '../models/index.js'
import { tarifaProfesionalService } from './tarifaProfesionalService.js'
import { AppError } from '../errors/AppError.js'
import { MENSAJES } from '../errors/mensajes.js'
import type { AlcanceTarifa } from '../types/AlcanceTarifa.js'
import type { DiaSemana } from '../types/DiaSemana.js'
import { TIPOS_ESPACIO, type TipoEspacio } from '../types/TipoEspacio.js'
import type { TipoAsignacionEspacio } from '../types/TipoAsignacionEspacio.js'
import { diaSemanaDeFecha, horaAMinutos } from '../utils/horarios.js'
import { validarEnteroPositivo } from '../utils/validarId.js'

export interface DatosCalculoPagoProfesional {
    profesionalId: number
    periodo: string
    tipoEspacio?: TipoEspacio
}

export interface ResumenTarifaCalculo {
    id: number
    alcance: AlcanceTarifa
    precioPorHora: string
    fechaDesde: string
    fechaHasta: string | null
}

export interface DetalleCalculo {
    asignacionId: number
    tipo: TipoAsignacionEspacio
    diaSemana: DiaSemana | null
    fecha: string
    horaInicio: string
    horaFin: string
    horas: string
    monto: string | null
    tarifaId: number | null
}

export interface ItemCalculo {
    tipoEspacio: TipoEspacio
    horasCalculadas: string
    montoCalculado: string | null
    tarifaAplicada: ResumenTarifaCalculo | null
    tarifasAplicadas: ResumenTarifaCalculo[]
    detalle: DetalleCalculo[]
    observaciones: string[]
}

export interface ResultadoCalculo {
    profesionalId: number
    periodo: string
    items: ItemCalculo[]
}

const OBS_SIN_TARIFA = 'SIN_TARIFA'

function validarPeriodo(valor: unknown): string {
    if (typeof valor !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(valor)) {
        throw new AppError(400, MENSAJES.PERIODO_INVALIDO)
    }

    return valor
}

function validarTipoEspacio(valor: unknown): TipoEspacio {
    if (
        typeof valor !== 'string' ||
        !TIPOS_ESPACIO.includes(valor as TipoEspacio)
    ) {
        throw new AppError(400, MENSAJES.TIPO_ESPACIO_INVALIDO)
    }

    return valor as TipoEspacio
}

function rangoDelPeriodo(periodo: string): {
    fechaInicio: string
    fechaFin: string
    ultimoDia: number
} {
    const [anioTexto, mesTexto] = periodo.split('-')

    if (anioTexto === undefined || mesTexto === undefined) {
        throw new AppError(400, MENSAJES.PERIODO_INVALIDO)
    }

    const anio = Number(anioTexto)
    const mes = Number(mesTexto)
    const ultimoDia = new Date(Date.UTC(anio, mes, 0)).getUTCDate()

    return {
        fechaInicio: `${periodo}-01`,
        fechaFin: `${periodo}-${String(ultimoDia).padStart(2, '0')}`,
        ultimoDia,
    }
}

function resumirTarifa(
    tarifa: TarifaProfesional | null,
): ResumenTarifaCalculo | null {
    if (!tarifa) {
        return null
    }

    return {
        id: tarifa.id,
        alcance: tarifa.alcance,
        precioPorHora: tarifa.precioPorHora,
        fechaDesde: tarifa.fechaDesde,
        fechaHasta: tarifa.fechaHasta,
    }
}

function tipoEspacioDeAsignacion(
    asignacion: AsignacionEspacio,
): TipoEspacio | null {
    const espacio = asignacion.get('espacio') as Espacio | undefined

    if (!espacio) {
        return null
    }

    return TIPOS_ESPACIO.includes(espacio.tipo as TipoEspacio)
        ? (espacio.tipo as TipoEspacio)
        : null
}

function fechasDeAsignacion(
    asignacion: AsignacionEspacio,
    periodo: string,
    ultimoDia: number,
): string[] {
    if (asignacion.tipo === 'ESPECIFICA') {
        return asignacion.fecha ? [asignacion.fecha.slice(0, 10)] : []
    }

    if (!asignacion.diaSemana) {
        return []
    }

    const fechas: string[] = []

    for (let dia = 1; dia <= ultimoDia; dia += 1) {
        const fecha = `${periodo}-${String(dia).padStart(2, '0')}`

        if (diaSemanaDeFecha(fecha) === asignacion.diaSemana) {
            fechas.push(fecha)
        }
    }

    return fechas
}

export class CalculoPagoProfesionalService {
    async calcular(
        datos: DatosCalculoPagoProfesional,
    ): Promise<ResultadoCalculo> {
        if (!datos || typeof datos !== 'object') {
            throw new AppError(400, MENSAJES.PAGO_DATOS_INVALIDOS)
        }

        const profesionalId = validarEnteroPositivo(
            datos.profesionalId,
            'ID del profesional',
        )
        const periodo = validarPeriodo(datos.periodo)
        const filtroTipo =
            datos.tipoEspacio === undefined
                ? undefined
                : validarTipoEspacio(datos.tipoEspacio)

        const profesional = await Profesional.findByPk(profesionalId)

        if (!profesional) {
            throw new AppError(404, MENSAJES.PROFESIONAL_NO_ENCONTRADO)
        }

        const { fechaInicio, fechaFin, ultimoDia } = rangoDelPeriodo(periodo)

        const where: Record<string, unknown> = {
            profesionalId,
            [Op.or]: [
                { tipo: 'FIJA' },
                {
                    tipo: 'ESPECIFICA',
                    fecha: { [Op.between]: [fechaInicio, fechaFin] },
                },
            ],
        }

        const asignaciones = await AsignacionEspacio.findAll({
            where,
            include: [
                {
                    model: Espacio,
                    as: 'espacio',
                    attributes: ['id', 'nombre', 'tipo'],
                },
            ],
            order: [
                ['fecha', 'ASC'],
                ['diaSemana', 'ASC'],
                ['id', 'ASC'],
            ],
        })

        const cacheTarifas = new Map<string, TarifaProfesional | null>()

        const tarifaPara = async (
            fecha: string,
            tipo: TipoEspacio,
        ): Promise<TarifaProfesional | null> => {
            const clave = `${tipo}|${fecha}`

            if (!cacheTarifas.has(clave)) {
                cacheTarifas.set(
                    clave,
                    await tarifaProfesionalService.obtenerAplicable(
                        profesionalId,
                        tipo,
                        fecha,
                    ),
                )
            }

            return cacheTarifas.get(clave) ?? null
        }

        const minutosPorTipo = new Map<TipoEspacio, number>()
        const montosPorTipo = new Map<TipoEspacio, number>()
        const sinTarifaPorTipo = new Set<TipoEspacio>()
        const tarifasPorTipo = new Map<
            TipoEspacio,
            Map<number, TarifaProfesional>
        >()
        const detallesPorTipo = new Map<TipoEspacio, DetalleCalculo[]>()

        for (const asignacion of asignaciones) {
            const tipo = tipoEspacioDeAsignacion(asignacion)

            if (!tipo || (filtroTipo !== undefined && tipo !== filtroTipo)) {
                continue
            }

            const inicio = horaAMinutos(asignacion.horaInicio)
            const fin = horaAMinutos(asignacion.horaFin)

            if (inicio === null || fin === null || fin <= inicio) {
                throw new AppError(500, MENSAJES.HORARIO_INVALIDO)
            }

            const minutosBloque = fin - inicio

            for (const fecha of fechasDeAsignacion(
                asignacion,
                periodo,
                ultimoDia,
            )) {
                const tarifa = await tarifaPara(fecha, tipo)
                const horas = minutosBloque / 60
                const monto = tarifa
                    ? horas * Number(tarifa.precioPorHora)
                    : null

                const detalle: DetalleCalculo = {
                    asignacionId: asignacion.id,
                    tipo: asignacion.tipo,
                    diaSemana: asignacion.diaSemana,
                    fecha,
                    horaInicio: asignacion.horaInicio.slice(0, 5),
                    horaFin: asignacion.horaFin.slice(0, 5),
                    horas: horas.toFixed(2),
                    monto: monto === null ? null : monto.toFixed(2),
                    tarifaId: tarifa?.id ?? null,
                }

                const detalles = detallesPorTipo.get(tipo) ?? []
                detalles.push(detalle)
                detallesPorTipo.set(tipo, detalles)

                minutosPorTipo.set(
                    tipo,
                    (minutosPorTipo.get(tipo) ?? 0) + minutosBloque,
                )

                if (monto === null) {
                    sinTarifaPorTipo.add(tipo)
                } else {
                    montosPorTipo.set(
                        tipo,
                        (montosPorTipo.get(tipo) ?? 0) + monto,
                    )
                }

                if (tarifa) {
                    const usadas = tarifasPorTipo.get(tipo) ?? new Map()
                    usadas.set(tarifa.id, tarifa)
                    tarifasPorTipo.set(tipo, usadas)
                }
            }
        }

        const tipos = filtroTipo === undefined ? TIPOS_ESPACIO : [filtroTipo]

        const items: ItemCalculo[] = []

        for (const tipo of tipos) {
            const detalle = (detallesPorTipo.get(tipo) ?? []).sort(
                (a, b) =>
                    a.fecha.localeCompare(b.fecha) ||
                    a.asignacionId - b.asignacionId,
            )

            const sinTarifa = sinTarifaPorTipo.has(tipo)
            const montoCalculado =
                detalle.length === 0
                    ? '0.00'
                    : sinTarifa
                      ? null
                      : (montosPorTipo.get(tipo) ?? 0).toFixed(2)

            const tarifaAlCierre = await tarifaPara(fechaFin, tipo)

            items.push({
                tipoEspacio: tipo,
                horasCalculadas: ((minutosPorTipo.get(tipo) ?? 0) / 60).toFixed(
                    2,
                ),
                montoCalculado,
                tarifaAplicada: resumirTarifa(tarifaAlCierre),
                tarifasAplicadas: [
                    ...(tarifasPorTipo.get(tipo) ?? new Map()).values(),
                ]
                    .map((tarifa) => resumirTarifa(tarifa))
                    .filter(
                        (tarifa): tarifa is ResumenTarifaCalculo =>
                            tarifa !== null,
                    ),
                detalle,
                observaciones: sinTarifa ? [OBS_SIN_TARIFA] : [],
            })
        }

        return {
            profesionalId,
            periodo,
            items,
        }
    }
}

export const calculoPagoProfesionalService = new CalculoPagoProfesionalService()
