import { Op } from 'sequelize'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../src/models/index.js', async () => {
    const mocks = await import('../helpers/mocksModelos.js')

    return mocks.modelosMock()
})

vi.mock('../../src/config/database.js', async () => {
    const mocks = await import('../helpers/mocksModelos.js')

    return { default: mocks.databaseMock() }
})

import {
    estadisticaService,
    rangoMes,
    rangoSemana,
    rangoUltimosDoceMeses,
    sumarDias,
} from '../../src/services/estadisticaService.js'
import { profesionalModel, turnoModel } from '../helpers/mocksModelos.js'

// 2026-12-16 es miércoles.
const HOY = '2026-12-16'

const ana = { id: 1, nombre: 'Ana', apellido: 'Gomez' }
const juan = { id: 2, nombre: 'Juan', apellido: 'Perez' }

beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(turnoModel.findAll).mockResolvedValue([])
    vi.mocked(profesionalModel.findAll).mockResolvedValue([ana, juan] as never)
})

describe('rangos de fechas', () => {
    it('suma días cruzando meses y años', () => {
        expect(sumarDias('2026-12-30', 3)).toBe('2027-01-02')
        expect(sumarDias('2027-03-01', -1)).toBe('2027-02-28')
    })

    it('la semana va de lunes a domingo', () => {
        expect(rangoSemana(HOY)).toEqual({
            desde: '2026-12-14',
            hasta: '2026-12-20',
        })
    })

    it('un domingo pertenece a la semana que empezó el lunes anterior', () => {
        expect(rangoSemana('2026-12-20')).toEqual({
            desde: '2026-12-14',
            hasta: '2026-12-20',
        })
    })

    it('un lunes arranca su propia semana', () => {
        expect(rangoSemana('2026-12-14').desde).toBe('2026-12-14')
    })

    it('el mes va del primero al último día', () => {
        expect(rangoMes(HOY)).toEqual({
            desde: '2026-12-01',
            hasta: '2026-12-31',
        })
        expect(rangoMes('2028-02-10').hasta).toBe('2028-02-29')
    })

    it('los últimos 12 meses incluyen el mes actual', () => {
        expect(rangoUltimosDoceMeses(HOY)).toEqual({
            desde: '2026-01-01',
            hasta: '2026-12-31',
        })
        expect(rangoUltimosDoceMeses('2027-03-05').desde).toBe('2026-04-01')
    })
})

describe('estadisticaService.canceladosPorMes', () => {
    it('cuenta solo los cancelados de los últimos 12 meses', async () => {
        await estadisticaService.canceladosPorMes(HOY)

        expect(turnoModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    estado: 'CANCELADO',
                    fecha: { [Op.between]: ['2026-01-01', '2026-12-31'] },
                },
                group: ['mes'],
                raw: true,
            }),
        )
    })

    it('devuelve los 12 meses en orden y completa con 0', async () => {
        vi.mocked(turnoModel.findAll).mockResolvedValue([
            { mes: '2026-03', cantidad: '2' },
            { mes: '2026-12', cantidad: '5' },
        ] as never)

        const resultado = await estadisticaService.canceladosPorMes(HOY)

        expect(resultado.desde).toBe('2026-01-01')
        expect(resultado.hasta).toBe('2026-12-31')
        expect(resultado.datos).toHaveLength(12)
        expect(resultado.datos[0]).toEqual({ mes: '2026-01', cantidad: 0 })
        expect(resultado.datos[2]).toEqual({ mes: '2026-03', cantidad: 2 })
        expect(resultado.datos[11]).toEqual({ mes: '2026-12', cantidad: 5 })
    })
})

describe('estadisticaService.turnosPorDia', () => {
    it('por defecto usa la semana actual y excluye cancelados', async () => {
        await estadisticaService.turnosPorDia(undefined, HOY)

        expect(turnoModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    estado: { [Op.ne]: 'CANCELADO' },
                    fecha: { [Op.between]: ['2026-12-14', '2026-12-20'] },
                },
                group: ['fecha'],
            }),
        )
    })

    it('devuelve los 7 días de la semana con 0 en los vacíos', async () => {
        vi.mocked(turnoModel.findAll).mockResolvedValue([
            { fecha: '2026-12-15', cantidad: '4' },
        ] as never)

        const resultado = await estadisticaService.turnosPorDia('semana', HOY)

        expect(resultado.datos).toEqual([
            { fecha: '2026-12-14', cantidad: 0 },
            { fecha: '2026-12-15', cantidad: 4 },
            { fecha: '2026-12-16', cantidad: 0 },
            { fecha: '2026-12-17', cantidad: 0 },
            { fecha: '2026-12-18', cantidad: 0 },
            { fecha: '2026-12-19', cantidad: 0 },
            { fecha: '2026-12-20', cantidad: 0 },
        ])
    })

    it('con periodo mes devuelve todos los días del mes', async () => {
        const resultado = await estadisticaService.turnosPorDia('mes', HOY)

        expect(resultado.desde).toBe('2026-12-01')
        expect(resultado.hasta).toBe('2026-12-31')
        expect(resultado.datos).toHaveLength(31)
    })
})

describe('estadisticaService.profesionalTopPorDia', () => {
    it('elige el profesional con más turnos de cada día', async () => {
        vi.mocked(turnoModel.findAll).mockResolvedValue([
            { fecha: '2026-12-14', profesionalId: 1, cantidad: '2' },
            { fecha: '2026-12-14', profesionalId: 2, cantidad: '5' },
            { fecha: '2026-12-16', profesionalId: 1, cantidad: '3' },
        ] as never)

        const resultado = await estadisticaService.profesionalTopPorDia(HOY)

        expect(resultado.datos).toHaveLength(7)
        expect(resultado.datos[0]).toEqual({
            fecha: '2026-12-14',
            cantidad: 5,
            profesional: juan,
        })
        expect(resultado.datos[2]).toEqual({
            fecha: '2026-12-16',
            cantidad: 3,
            profesional: ana,
        })
        expect(profesionalModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({ where: { id: [1, 2] } }),
        )
    })

    it('deja en null los días sin turnos', async () => {
        const resultado = await estadisticaService.profesionalTopPorDia(HOY)

        expect(resultado.datos[1]).toEqual({
            fecha: '2026-12-15',
            cantidad: 0,
            profesional: null,
        })
        expect(profesionalModel.findAll).not.toHaveBeenCalled()
    })

    it('ante un empate gana el primero por apellido', async () => {
        vi.mocked(turnoModel.findAll).mockResolvedValue([
            { fecha: '2026-12-14', profesionalId: 2, cantidad: '3' },
            { fecha: '2026-12-14', profesionalId: 1, cantidad: '3' },
        ] as never)

        const resultado = await estadisticaService.profesionalTopPorDia(HOY)

        expect(resultado.datos[0]?.profesional).toEqual(ana)
    })

    it('agrupa por día y profesional excluyendo cancelados', async () => {
        await estadisticaService.profesionalTopPorDia(HOY)

        expect(turnoModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    estado: { [Op.ne]: 'CANCELADO' },
                    fecha: { [Op.between]: ['2026-12-14', '2026-12-20'] },
                },
                group: ['fecha', 'profesionalId'],
            }),
        )
    })
})

describe('estadisticaService.turnosPorProfesional', () => {
    it('usa el mes actual y ordena de mayor a menor', async () => {
        vi.mocked(turnoModel.findAll).mockResolvedValue([
            { profesionalId: 1, cantidad: '4' },
            { profesionalId: 2, cantidad: '9' },
        ] as never)

        const resultado = await estadisticaService.turnosPorProfesional(HOY)

        expect(resultado).toEqual({
            desde: '2026-12-01',
            hasta: '2026-12-31',
            datos: [
                { profesional: juan, cantidad: 9 },
                { profesional: ana, cantidad: 4 },
            ],
        })
        expect(turnoModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    estado: { [Op.ne]: 'CANCELADO' },
                    fecha: { [Op.between]: ['2026-12-01', '2026-12-31'] },
                },
                group: ['profesionalId'],
            }),
        )
    })

    it('devuelve una lista vacía si no hay turnos', async () => {
        const resultado = await estadisticaService.turnosPorProfesional(HOY)

        expect(resultado.datos).toEqual([])
    })
})
