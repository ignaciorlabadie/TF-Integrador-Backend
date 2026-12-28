import type { NextFunction, Request, Response } from 'express'
import { tarifaProfesionalService } from '../services/tarifaProfesionalService.js'
import type {
    DatosTarifaProfesional,
    DatosTarifaProfesionalActualizacion,
    ListarTarifasProfesionalFiltros,
} from '../services/tarifaProfesionalService.js'
import { profesionalService } from '../services/profesionalService.js'
import type { TarifaProfesional } from '../models/index.js'
import { AppError } from '../errors/AppError.js'
import { MENSAJES } from '../errors/mensajes.js'
import { ALCANCES_TARIFA, type AlcanceTarifa } from '../types/AlcanceTarifa.js'
import { TIPOS_ESPACIO, type TipoEspacio } from '../types/TipoEspacio.js'
import { validarId } from '../utils/validarId.js'
import { normalizarBusqueda } from '../utils/busqueda.js'

function parsearVigente(valor: unknown): boolean {
    if (valor === 'true') {
        return true
    }

    if (valor === 'false') {
        return false
    }

    throw new AppError(400, MENSAJES.FILTRO_VIGENTE_INVALIDO)
}

function validarOpcion<T extends string>(
    valor: unknown,
    opciones: readonly T[],
    mensaje: string,
): T {
    if (typeof valor !== 'string' || !opciones.includes(valor as T)) {
        throw new AppError(400, mensaje)
    }

    return valor as T
}

function validarDatosCreacion(body: Request['body']): DatosTarifaProfesional {
    const datos = body ?? {}

    if (
        datos.alcance === undefined ||
        datos.tipoEspacio === undefined ||
        datos.precioPorHora === undefined ||
        datos.fechaDesde === undefined
    ) {
        throw new AppError(400, MENSAJES.TARIFA_DATOS_INVALIDOS)
    }

    return {
        ...datos,
        ...(datos.profesionalId !== undefined && datos.profesionalId !== null
            ? { profesionalId: validarId(datos.profesionalId, 'profesionalId') }
            : {}),
    }
}

function validarDatosActualizacion(
    body: Request['body'],
): DatosTarifaProfesionalActualizacion {
    const datos = body ?? {}

    if (Object.keys(datos).length === 0) {
        throw new AppError(400, MENSAJES.SIN_DATOS_ACTUALIZAR)
    }

    return {
        ...datos,
        ...(datos.profesionalId !== undefined && datos.profesionalId !== null
            ? { profesionalId: validarId(datos.profesionalId, 'profesionalId') }
            : {}),
    }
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

function ordenarTarifas(a: TarifaProfesional, b: TarifaProfesional): number {
    if (a.fechaDesde !== b.fechaDesde) {
        return a.fechaDesde > b.fechaDesde ? -1 : 1
    }

    return b.id - a.id
}

function filtrosComunes(
    filtros: ListarTarifasProfesionalFiltros,
): ListarTarifasProfesionalFiltros {
    return {
        ...(filtros.tipoEspacio !== undefined
            ? { tipoEspacio: filtros.tipoEspacio }
            : {}),
        ...(filtros.vigente !== undefined ? { vigente: filtros.vigente } : {}),
        ...(filtros.busqueda !== undefined
            ? { busqueda: filtros.busqueda }
            : {}),
    }
}

export class TarifaProfesionalController {
    async listar(req: Request, res: Response, next: NextFunction) {
        try {
            const filtros: ListarTarifasProfesionalFiltros = {}
            const {
                alcance,
                especialidad,
                profesionalId,
                tipoEspacio,
                vigente,
            } = req.query

            if (alcance !== undefined) {
                filtros.alcance = validarOpcion<AlcanceTarifa>(
                    alcance,
                    ALCANCES_TARIFA,
                    MENSAJES.TARIFA_ALCANCE_INVALIDO,
                )
            }

            if (especialidad !== undefined) {
                if (typeof especialidad !== 'string' || !especialidad.trim()) {
                    throw new AppError(400, MENSAJES.TARIFA_DATOS_INVALIDOS)
                }

                filtros.especialidad = especialidad.trim()
            }

            if (profesionalId !== undefined) {
                filtros.profesionalId = validarId(
                    profesionalId,
                    'profesionalId',
                )
            }

            if (tipoEspacio !== undefined) {
                filtros.tipoEspacio = validarOpcion<TipoEspacio>(
                    tipoEspacio,
                    TIPOS_ESPACIO,
                    MENSAJES.TIPO_ESPACIO_INVALIDO,
                )
            }

            if (vigente !== undefined) {
                filtros.vigente = parsearVigente(vigente)
            }

            const busqueda = normalizarBusqueda(req.query.busqueda)

            if (busqueda !== undefined) {
                filtros.busqueda = busqueda
            }

            if (req.usuario?.rol === 'PROFESIONAL') {
                const profesional = await obtenerProfesionalDelUsuario(req)
                const comunes = filtrosComunes(filtros)

                const propias = await tarifaProfesionalService.listar({
                    ...comunes,
                    alcance: 'PROFESIONAL',
                    profesionalId: profesional.id,
                })

                const porEspecialidad = profesional.especialidad
                    ? await tarifaProfesionalService.listar({
                          ...comunes,
                          alcance: 'ESPECIALIDAD',
                          especialidad: profesional.especialidad,
                      })
                    : []

                const vistas = new Map(
                    [...propias, ...porEspecialidad].map((tarifa) => [
                        tarifa.id,
                        tarifa,
                    ]),
                )

                return res
                    .status(200)
                    .json([...vistas.values()].sort(ordenarTarifas))
            }

            const tarifas = await tarifaProfesionalService.listar(filtros)

            return res.status(200).json(tarifas)
        } catch (error) {
            return next(error)
        }
    }

    async buscarPorId(req: Request, res: Response, next: NextFunction) {
        try {
            const id = validarId(req.params.id)

            const tarifa = await tarifaProfesionalService.buscarPorId(id)

            if (!tarifa) {
                throw new AppError(
                    404,
                    MENSAJES.TARIFA_PROFESIONAL_NO_ENCONTRADA,
                )
            }

            if (req.usuario?.rol === 'PROFESIONAL') {
                const profesional = await obtenerProfesionalDelUsuario(req)

                const esPropia =
                    tarifa.alcance === 'PROFESIONAL' &&
                    tarifa.profesionalId === profesional.id
                const esDeEspecialidad =
                    tarifa.alcance === 'ESPECIALIDAD' &&
                    tarifa.especialidad === profesional.especialidad

                if (!esPropia && !esDeEspecialidad) {
                    throw new AppError(403, MENSAJES.SIN_PERMISOS)
                }
            }

            return res.status(200).json(tarifa)
        } catch (error) {
            return next(error)
        }
    }

    async crear(req: Request, res: Response, next: NextFunction) {
        try {
            const datos = validarDatosCreacion(req.body)

            const tarifa = await tarifaProfesionalService.crear(datos)

            return res.status(201).json(tarifa)
        } catch (error) {
            return next(error)
        }
    }

    async actualizar(req: Request, res: Response, next: NextFunction) {
        try {
            const id = validarId(req.params.id)
            const datos = validarDatosActualizacion(req.body)

            const tarifa = await tarifaProfesionalService.actualizar(id, datos)

            return res.status(200).json(tarifa)
        } catch (error) {
            return next(error)
        }
    }
}

export const tarifaProfesionalController = new TarifaProfesionalController()
