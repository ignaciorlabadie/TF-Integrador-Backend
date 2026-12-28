/**
 * Estadísticas de turnos para el panel del ADMIN.
 *
 * Convenciones:
 * - Las cuentas se agrupan en la base (COUNT + GROUP BY); acá solo se
 *   completan con 0 los días o meses sin turnos y se ordenan.
 * - Salvo en "cancelados por mes", no se cuentan los turnos CANCELADO.
 * - "Semana" es de lunes a domingo de la semana actual y "mes" el mes
 *   actual, según la fecha local del server (ver ahoraLocal).
 * - Los turnos se agrupan por su fecha: no se guarda cuándo se canceló uno.
 */

import { col, fn, Op } from 'sequelize'

import { Profesional, Turno } from '../models/index.js'
import { ahoraLocal } from '../utils/horarios.js'

export type Periodo = 'semana' | 'mes'

export const PERIODOS: readonly Periodo[] = ['semana', 'mes']

export interface Rango {
    desde: string
    hasta: string
}

export interface ProfesionalEstadistica {
    id: number
    nombre: string
    apellido: string
}

export interface EstadisticaConRango<T> extends Rango {
    datos: T[]
}

export interface CantidadPorMes {
    mes: string
    cantidad: number
}

export interface CantidadPorDia {
    fecha: string
    cantidad: number
}

export interface ProfesionalTopDelDia {
    fecha: string
    cantidad: number
    // null si ese día no hubo turnos.
    profesional: ProfesionalEstadistica | null
}

export interface CantidadPorProfesional {
    profesional: ProfesionalEstadistica
    cantidad: number
}

const SIN_CANCELADOS = { [Op.ne]: 'CANCELADO' }

// --- Fechas -----------------------------------------------------------------
// Se trabaja con strings YYYY-MM-DD y aritmética en UTC para que la zona
// horaria del server no corra los días.

function aFecha(fecha: string): Date {
    return new Date(`${fecha}T00:00:00Z`)
}

function aTexto(fecha: Date): string {
    return fecha.toISOString().slice(0, 10)
}

export function sumarDias(fecha: string, dias: number): string {
    const resultado = aFecha(fecha)
    resultado.setUTCDate(resultado.getUTCDate() + dias)

    return aTexto(resultado)
}

export function rangoSemana(hoy: string): Rango {
    // getUTCDay: 0 = domingo. Se lleva a 0 = lunes.
    const desdeLunes = (aFecha(hoy).getUTCDay() + 6) % 7
    const desde = sumarDias(hoy, -desdeLunes)

    return { desde, hasta: sumarDias(desde, 6) }
}

export function rangoMes(hoy: string): Rango {
    const fecha = aFecha(hoy)
    const anio = fecha.getUTCFullYear()
    const mes = fecha.getUTCMonth()

    return {
        desde: aTexto(new Date(Date.UTC(anio, mes, 1))),
        hasta: aTexto(new Date(Date.UTC(anio, mes + 1, 0))),
    }
}

export function rangoUltimosDoceMeses(hoy: string): Rango {
    const fecha = aFecha(hoy)
    const anio = fecha.getUTCFullYear()
    const mes = fecha.getUTCMonth()

    return {
        desde: aTexto(new Date(Date.UTC(anio, mes - 11, 1))),
        hasta: aTexto(new Date(Date.UTC(anio, mes + 1, 0))),
    }
}

function diasDelRango({ desde, hasta }: Rango): string[] {
    const dias: string[] = []

    for (let dia = desde; dia <= hasta; dia = sumarDias(dia, 1)) {
        dias.push(dia)
    }

    return dias
}

function mesesDelRango({ desde, hasta }: Rango): string[] {
    const meses: string[] = []
    const inicio = aFecha(desde)
    const ultimo = hasta.slice(0, 7)

    for (let i = 0; ; i++) {
        const mes = aTexto(
            new Date(
                Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth() + i, 1),
            ),
        ).slice(0, 7)

        if (mes > ultimo) {
            return meses
        }

        meses.push(mes)
    }
}

// --- Helpers de consulta ----------------------------------------------------

interface FilaCantidad {
    cantidad: string | number
}

function aNumero(valor: string | number): number {
    return Number(valor)
}

async function buscarProfesionales(
    ids: number[],
): Promise<Map<number, ProfesionalEstadistica>> {
    if (ids.length === 0) {
        return new Map()
    }

    const profesionales = await Profesional.findAll({
        where: { id: ids },
        attributes: ['id', 'nombre', 'apellido'],
        raw: true,
    })

    return new Map(
        profesionales.map((profesional) => [
            Number(profesional.id),
            {
                id: Number(profesional.id),
                nombre: profesional.nombre,
                apellido: profesional.apellido,
            },
        ]),
    )
}

function nombreCompleto(profesional: ProfesionalEstadistica): string {
    return `${profesional.apellido} ${profesional.nombre}`
}

// --- Servicio ---------------------------------------------------------------

export class EstadisticaService {
    async canceladosPorMes(
        hoy = ahoraLocal().fecha,
    ): Promise<EstadisticaConRango<CantidadPorMes>> {
        const rango = rangoUltimosDoceMeses(hoy)

        const filas = (await Turno.findAll({
            attributes: [
                [fn('to_char', col('fecha'), 'YYYY-MM'), 'mes'],
                [fn('COUNT', col('id')), 'cantidad'],
            ],
            where: {
                estado: 'CANCELADO',
                fecha: { [Op.between]: [rango.desde, rango.hasta] },
            },
            group: ['mes'],
            raw: true,
        })) as unknown as (FilaCantidad & { mes: string })[]

        const porMes = new Map(
            filas.map((fila) => [fila.mes, aNumero(fila.cantidad)]),
        )

        return {
            ...rango,
            datos: mesesDelRango(rango).map((mes) => ({
                mes,
                cantidad: porMes.get(mes) ?? 0,
            })),
        }
    }

    async turnosPorDia(
        periodo: Periodo = 'semana',
        hoy = ahoraLocal().fecha,
    ): Promise<EstadisticaConRango<CantidadPorDia>> {
        const rango = periodo === 'mes' ? rangoMes(hoy) : rangoSemana(hoy)

        const filas = (await Turno.findAll({
            attributes: ['fecha', [fn('COUNT', col('id')), 'cantidad']],
            where: {
                estado: SIN_CANCELADOS,
                fecha: { [Op.between]: [rango.desde, rango.hasta] },
            },
            group: ['fecha'],
            raw: true,
        })) as unknown as (FilaCantidad & { fecha: string })[]

        const porDia = new Map(
            filas.map((fila) => [fila.fecha, aNumero(fila.cantidad)]),
        )

        return {
            ...rango,
            datos: diasDelRango(rango).map((fecha) => ({
                fecha,
                cantidad: porDia.get(fecha) ?? 0,
            })),
        }
    }

    /**
     * Para cada día de la semana actual, el profesional con más turnos.
     * Si hay empate gana el primero por apellido y nombre, para que el
     * resultado sea estable.
     */
    async profesionalTopPorDia(
        hoy = ahoraLocal().fecha,
    ): Promise<EstadisticaConRango<ProfesionalTopDelDia>> {
        const rango = rangoSemana(hoy)

        const filas = (await Turno.findAll({
            attributes: [
                'fecha',
                'profesionalId',
                [fn('COUNT', col('id')), 'cantidad'],
            ],
            where: {
                estado: SIN_CANCELADOS,
                fecha: { [Op.between]: [rango.desde, rango.hasta] },
            },
            group: ['fecha', 'profesionalId'],
            raw: true,
        })) as unknown as (FilaCantidad & {
            fecha: string
            profesionalId: number
        })[]

        const profesionales = await buscarProfesionales([
            ...new Set(filas.map((fila) => Number(fila.profesionalId))),
        ])

        const mejorPorDia = new Map<string, ProfesionalTopDelDia>()

        for (const fila of filas) {
            const profesional = profesionales.get(Number(fila.profesionalId))

            if (!profesional) {
                continue
            }

            const cantidad = aNumero(fila.cantidad)
            const actual = mejorPorDia.get(fila.fecha)

            const gana =
                !actual?.profesional ||
                cantidad > actual.cantidad ||
                (cantidad === actual.cantidad &&
                    nombreCompleto(profesional).localeCompare(
                        nombreCompleto(actual.profesional),
                    ) < 0)

            if (gana) {
                mejorPorDia.set(fila.fecha, {
                    fecha: fila.fecha,
                    cantidad,
                    profesional,
                })
            }
        }

        return {
            ...rango,
            datos: diasDelRango(rango).map(
                (fecha) =>
                    mejorPorDia.get(fecha) ?? {
                        fecha,
                        cantidad: 0,
                        profesional: null,
                    },
            ),
        }
    }

    async turnosPorProfesional(
        hoy = ahoraLocal().fecha,
    ): Promise<EstadisticaConRango<CantidadPorProfesional>> {
        const rango = rangoMes(hoy)

        const filas = (await Turno.findAll({
            attributes: ['profesionalId', [fn('COUNT', col('id')), 'cantidad']],
            where: {
                estado: SIN_CANCELADOS,
                fecha: { [Op.between]: [rango.desde, rango.hasta] },
            },
            group: ['profesionalId'],
            raw: true,
        })) as unknown as (FilaCantidad & { profesionalId: number })[]

        const profesionales = await buscarProfesionales(
            filas.map((fila) => Number(fila.profesionalId)),
        )

        const datos: CantidadPorProfesional[] = []

        for (const fila of filas) {
            const profesional = profesionales.get(Number(fila.profesionalId))

            if (profesional) {
                datos.push({ profesional, cantidad: aNumero(fila.cantidad) })
            }
        }

        datos.sort(
            (a, b) =>
                b.cantidad - a.cantidad ||
                nombreCompleto(a.profesional).localeCompare(
                    nombreCompleto(b.profesional),
                ),
        )

        return { ...rango, datos }
    }
}

export const estadisticaService = new EstadisticaService()
