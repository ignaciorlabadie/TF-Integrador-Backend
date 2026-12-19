import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextFunction, Request, Response } from 'express'

vi.mock('../../src/services/estadisticaService.js', () => ({
    PERIODOS: ['semana', 'mes'],
    estadisticaService: {
        canceladosPorMes: vi.fn(),
        turnosPorDia: vi.fn(),
        profesionalTopPorDia: vi.fn(),
        turnosPorProfesional: vi.fn(),
    },
}))

import { estadisticaController } from '../../src/controllers/estadisticaController.js'
import { estadisticaService } from '../../src/services/estadisticaService.js'

function crearMocks(query: Record<string, string> = {}) {
    const req = { query } as unknown as Request

    const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn().mockReturnThis(),
    } as unknown as Response

    const next = vi.fn() as unknown as NextFunction

    return { req, res, next }
}

const resultado = { desde: '2026-12-14', hasta: '2026-12-20', datos: [] }

beforeEach(() => {
    vi.clearAllMocks()
})

describe('estadisticaController.turnosPorDia', () => {
    it('usa la semana si no se manda periodo', async () => {
        vi.mocked(estadisticaService.turnosPorDia).mockResolvedValue(resultado)
        const { req, res, next } = crearMocks()

        await estadisticaController.turnosPorDia(req, res, next)

        expect(estadisticaService.turnosPorDia).toHaveBeenCalledWith('semana')
        expect(res.status).toHaveBeenCalledWith(200)
        expect(res.json).toHaveBeenCalledWith(resultado)
    })

    it('acepta el periodo mes', async () => {
        vi.mocked(estadisticaService.turnosPorDia).mockResolvedValue(resultado)
        const { req, res, next } = crearMocks({ periodo: 'mes' })

        await estadisticaController.turnosPorDia(req, res, next)

        expect(estadisticaService.turnosPorDia).toHaveBeenCalledWith('mes')
    })

    it('responde 400 ante un periodo inválido', async () => {
        const { req, res, next } = crearMocks({ periodo: 'anio' })

        await estadisticaController.turnosPorDia(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 400 }),
        )
        expect(estadisticaService.turnosPorDia).not.toHaveBeenCalled()
    })
})

describe.each([
    ['canceladosPorMes'],
    ['profesionalTopPorDia'],
    ['turnosPorProfesional'],
] as const)('estadisticaController.%s', (metodo) => {
    it('responde 200 con el resultado del servicio', async () => {
        vi.mocked(estadisticaService[metodo]).mockResolvedValue(
            resultado as never,
        )
        const { req, res, next } = crearMocks()

        await estadisticaController[metodo](req, res, next)

        expect(res.status).toHaveBeenCalledWith(200)
        expect(res.json).toHaveBeenCalledWith(resultado)
    })

    it('deriva el error al middleware', async () => {
        const error = new Error('DB caída')
        vi.mocked(estadisticaService[metodo]).mockRejectedValue(error)
        const { req, res, next } = crearMocks()

        await estadisticaController[metodo](req, res, next)

        expect(next).toHaveBeenCalledWith(error)
        expect(res.status).not.toHaveBeenCalled()
    })
})
