import type { NextFunction, Request, Response } from 'express'

import {
    estadisticaService,
    PERIODOS,
    type Periodo,
} from '../services/estadisticaService.js'
import { AppError } from '../errors/AppError.js'
import { MENSAJES } from '../errors/mensajes.js'

function validarPeriodo(valor: unknown): Periodo {
    if (valor === undefined) {
        return 'semana'
    }

    const periodo = PERIODOS.find((p) => p === valor)

    if (!periodo) {
        throw new AppError(400, MENSAJES.PERIODO_ESTADISTICA_INVALIDO)
    }

    return periodo
}

export class EstadisticaController {
    async canceladosPorMes(_req: Request, res: Response, next: NextFunction) {
        try {
            const resultado = await estadisticaService.canceladosPorMes()

            return res.status(200).json(resultado)
        } catch (error) {
            return next(error)
        }
    }

    async turnosPorDia(req: Request, res: Response, next: NextFunction) {
        try {
            const periodo = validarPeriodo(req.query.periodo)

            const resultado = await estadisticaService.turnosPorDia(periodo)

            return res.status(200).json(resultado)
        } catch (error) {
            return next(error)
        }
    }

    async profesionalTopPorDia(
        _req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            const resultado = await estadisticaService.profesionalTopPorDia()

            return res.status(200).json(resultado)
        } catch (error) {
            return next(error)
        }
    }

    async turnosPorProfesional(
        _req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            const resultado = await estadisticaService.turnosPorProfesional()

            return res.status(200).json(resultado)
        } catch (error) {
            return next(error)
        }
    }
}

export const estadisticaController = new EstadisticaController()
