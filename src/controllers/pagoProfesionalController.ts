import type { NextFunction, Request, Response } from 'express'
import { calculoPagoProfesionalService } from '../services/calculoPagoProfesionalService.js'
import { pagoProfesionalService } from '../services/pagoProfesionalService.js'
import type {
    DatosActualizacionPagoProfesional,
    DatosPagoProfesional,
    ListarPagosProfesionalFiltros,
} from '../services/pagoProfesionalService.js'
import { profesionalService } from '../services/profesionalService.js'
import { AppError } from '../errors/AppError.js'
import { MENSAJES } from '../errors/mensajes.js'
import type { TipoEspacio } from '../types/TipoEspacio.js'
import { validarId } from '../utils/validarId.js'

function validarDatosCreacion(body: Request['body']): DatosPagoProfesional {
    const datos = body ?? {}

    if (
        datos.profesionalId === undefined ||
        datos.periodo === undefined ||
        datos.tipoEspacio === undefined ||
        datos.horasCalculadas === undefined ||
        datos.montoConfirmado === undefined ||
        datos.fechaPago === undefined
    ) {
        throw new AppError(400, MENSAJES.PAGO_DATOS_INVALIDOS)
    }

    return {
        ...datos,
        profesionalId: validarId(datos.profesionalId, 'profesionalId'),
    }
}

function validarDatosActualizacion(
    body: Request['body'],
): DatosActualizacionPagoProfesional {
    const datos = body ?? {}
    const resultado: DatosActualizacionPagoProfesional = {}

    if (datos.montoConfirmado !== undefined) {
        resultado.montoConfirmado = datos.montoConfirmado
    }

    if (datos.comentario !== undefined) {
        resultado.comentario = datos.comentario
    }

    if (datos.fechaPago !== undefined) {
        resultado.fechaPago = datos.fechaPago
    }

    if (Object.keys(resultado).length === 0) {
        throw new AppError(400, MENSAJES.SIN_DATOS_ACTUALIZAR)
    }

    return resultado
}

async function obtenerProfesionalDelUsuario(req: Request) {
    const usuario = req.usuario

    if (!usuario) {
        throw new AppError(401, MENSAJES.AUTENTICACION_REQUERIDA)
    }

    const profesional = await profesionalService.buscarPorUsuarioId(usuario.id)

    if (!profesional) {
        throw new AppError(404, MENSAJES.PROFESIONAL_NO_ENCONTRADO)
    }

    return profesional
}

export class PagoProfesionalController {
    async calcular(req: Request, res: Response, next: NextFunction) {
        try {
            const { profesionalId, periodo, tipoEspacio } = req.query

            if (profesionalId === undefined || periodo === undefined) {
                throw new AppError(400, MENSAJES.PAGO_DATOS_INVALIDOS)
            }

            const datos = {
                profesionalId: validarId(profesionalId, 'profesionalId'),
                periodo: String(periodo),
                ...(tipoEspacio !== undefined
                    ? { tipoEspacio: String(tipoEspacio) as TipoEspacio }
                    : {}),
            }

            if (req.usuario?.rol === 'PROFESIONAL') {
                const profesional = await obtenerProfesionalDelUsuario(req)
                datos.profesionalId = profesional.id
            }

            const resultado =
                await calculoPagoProfesionalService.calcular(datos)

            return res.status(200).json(resultado)
        } catch (error) {
            return next(error)
        }
    }

    async listar(req: Request, res: Response, next: NextFunction) {
        try {
            const filtros: ListarPagosProfesionalFiltros = {}
            const { profesionalId, periodo, tipoEspacio } = req.query

            if (profesionalId !== undefined) {
                filtros.profesionalId = validarId(
                    profesionalId,
                    'profesionalId',
                )
            }

            if (periodo !== undefined) {
                filtros.periodo = String(periodo)
            }

            if (tipoEspacio !== undefined) {
                filtros.tipoEspacio = String(tipoEspacio) as TipoEspacio
            }

            if (req.usuario?.rol === 'PROFESIONAL') {
                const profesional = await obtenerProfesionalDelUsuario(req)
                filtros.profesionalId = profesional.id
            }

            const pagos = await pagoProfesionalService.listar(filtros)

            return res.status(200).json(pagos)
        } catch (error) {
            return next(error)
        }
    }

    async buscarPorId(req: Request, res: Response, next: NextFunction) {
        try {
            const id = validarId(req.params.id)

            const pago = await pagoProfesionalService.buscarPorId(id)

            if (!pago) {
                throw new AppError(404, MENSAJES.PAGO_NO_ENCONTRADO)
            }

            if (req.usuario?.rol === 'PROFESIONAL') {
                const profesional = await obtenerProfesionalDelUsuario(req)

                if (pago.profesionalId !== profesional.id) {
                    throw new AppError(403, MENSAJES.SIN_PERMISOS)
                }
            }

            return res.status(200).json(pago)
        } catch (error) {
            return next(error)
        }
    }

    async crear(req: Request, res: Response, next: NextFunction) {
        try {
            const datos = validarDatosCreacion(req.body)

            const pago = await pagoProfesionalService.crear({
                ...datos,
                confirmadoPorUsuarioId: req.usuario?.id ?? null,
            })

            return res.status(201).json(pago)
        } catch (error) {
            return next(error)
        }
    }

    async actualizar(req: Request, res: Response, next: NextFunction) {
        try {
            const id = validarId(req.params.id)
            const datos = validarDatosActualizacion(req.body)

            const pago = await pagoProfesionalService.actualizar(id, datos)

            return res.status(200).json(pago)
        } catch (error) {
            return next(error)
        }
    }

    async recalcular(req: Request, res: Response, next: NextFunction) {
        try {
            const id = validarId(req.params.id)

            const pago = await pagoProfesionalService.recalcular(id)

            return res.status(200).json(pago)
        } catch (error) {
            return next(error)
        }
    }
}

export const pagoProfesionalController = new PagoProfesionalController()
