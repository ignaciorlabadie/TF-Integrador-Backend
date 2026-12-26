import type { Request, Response } from 'express'
import type { EstadoAutorizacionEstudio } from '../types/EstadoAutorizacionEstudio.js'

import {
    listarAutorizaciones,
    listarAutorizacionesPorPaciente,
    buscarAutorizacionPorId,
    autorizarProfesionalService,
    revocarProfesionalService,
    verificarVigenciaService,
    actualizarAutorizacion as actualizarAutorizacionService,
    eliminarAutorizacion as eliminarAutorizacionService,
} from '../services/autorizacionEstudioService.js'
import {
    verificarAccesoAutorizacion,
    verificarAccesoEstudio,
} from '../services/accesoService.js'
import { buscarEstudioPorId } from '../services/estudioService.js'
import { pacienteService } from '../services/pacienteService.js'

import { AppError } from '../errors/AppError.js'
import { MENSAJES } from '../errors/mensajes.js'
import { esFechaValida } from '../utils/validacion.js'
import { validarId } from '../utils/validarId.js'
import { normalizarBusqueda } from '../utils/busqueda.js'

export async function obtenerAutorizaciones(req: Request, res: Response) {
    const busqueda = normalizarBusqueda(req.query.busqueda)
    let autorizaciones

    if (req.usuario?.rol === 'PACIENTE') {
        const paciente = await pacienteService.buscarPorUsuarioId(
            req.usuario.id,
        )

        if (!paciente) {
            throw new AppError(404, 'Paciente no encontrado')
        }

        autorizaciones = await listarAutorizacionesPorPaciente(
            paciente.id,
            busqueda,
        )
    } else {
        autorizaciones = await listarAutorizaciones(busqueda)
    }

    return res.status(200).json(autorizaciones)
}

export async function obtenerAutorizacionPorId(req: Request, res: Response) {
    const id = validarId(req.params.id)

    const autorizacion = await buscarAutorizacionPorId(id)

    if (!autorizacion) {
        throw new AppError(404, 'Autorización no encontrada')
    }

    await verificarAccesoAutorizacion(req, autorizacion)

    return res.status(200).json(autorizacion)
}

export async function crearAutorizacion(req: Request, res: Response) {
    const { estudioId, profesionalId, fechaAutorizacion, fechaVencimiento } =
        req.body

    const idEstudioNum = validarId(estudioId, 'ID del estudio')
    const idProfesionalNum = validarId(profesionalId, 'ID del profesional')

    if (req.usuario?.rol === 'PACIENTE') {
        const estudio = await buscarEstudioPorId(idEstudioNum)

        if (!estudio) {
            throw new AppError(404, 'Estudio no encontrado')
        }

        await verificarAccesoEstudio(req, estudio)
    }

    if (
        typeof fechaAutorizacion !== 'string' ||
        !esFechaValida(fechaAutorizacion)
    ) {
        throw new AppError(
            400,
            'La fecha de autorización debe tener el formato YYYY-MM-DD',
        )
    }

    if (
        typeof fechaVencimiento !== 'string' ||
        !esFechaValida(fechaVencimiento)
    ) {
        throw new AppError(
            400,
            'La fecha de vencimiento debe tener el formato YYYY-MM-DD',
        )
    }

    if (fechaVencimiento < fechaAutorizacion) {
        throw new AppError(
            400,
            'La fecha de vencimiento no puede ser anterior a la fecha de autorización',
        )
    }

    const autorizacion = await autorizarProfesionalService({
        estudioId: idEstudioNum,
        profesionalId: idProfesionalNum,
        fechaAutorizacion,
        fechaVencimiento,
    })

    return res.status(201).json(autorizacion)
}

export async function revocarAutorizacion(req: Request, res: Response) {
    const id = validarId(req.params.id)

    if (req.usuario?.rol === 'PACIENTE') {
        const autorizacionExistente = await buscarAutorizacionPorId(id)

        if (!autorizacionExistente) {
            throw new AppError(404, 'Autorización no encontrada')
        }

        await verificarAccesoAutorizacion(req, autorizacionExistente)
    }

    const autorizacion = await revocarProfesionalService(id)

    if (!autorizacion) {
        throw new AppError(404, 'Autorización no encontrada')
    }

    return res.status(200).json(autorizacion)
}

export async function verificarVigencia(req: Request, res: Response) {
    const id = validarId(req.params.id)

    if (req.usuario?.rol === 'PACIENTE') {
        const autorizacion = await buscarAutorizacionPorId(id)

        if (!autorizacion) {
            throw new AppError(404, 'Autorización no encontrada')
        }

        await verificarAccesoAutorizacion(req, autorizacion)
    }

    const vigencia = await verificarVigenciaService(id)

    if (!vigencia) {
        throw new AppError(404, 'Autorización no encontrada')
    }

    return res.status(200).json(vigencia)
}

export async function actualizarAutorizacion(req: Request, res: Response) {
    const id = validarId(req.params.id)

    const autorizacionExistente = await buscarAutorizacionPorId(id)

    if (!autorizacionExistente) {
        throw new AppError(404, 'Autorización no encontrada')
    }

    if (req.usuario?.rol === 'PACIENTE') {
        await verificarAccesoAutorizacion(req, autorizacionExistente)
    }

    const { fechaAutorizacion, fechaVencimiento, estado, profesionalId } =
        (req.body ?? {}) as {
            fechaAutorizacion?: string
            fechaVencimiento?: string
            estado?: EstadoAutorizacionEstudio
            profesionalId?: unknown
        }

    const datos = {
        ...(fechaAutorizacion !== undefined ? { fechaAutorizacion } : {}),
        ...(fechaVencimiento !== undefined ? { fechaVencimiento } : {}),
        ...(estado !== undefined ? { estado } : {}),
        ...(profesionalId !== undefined
            ? { profesionalId: validarId(profesionalId, 'ID del profesional') }
            : {}),
    }

    if (Object.keys(datos).length === 0) {
        throw new AppError(400, MENSAJES.SIN_DATOS_ACTUALIZAR)
    }

    const actualizada = await actualizarAutorizacionService(id, datos)

    return res.status(200).json(actualizada)
}

export async function eliminarAutorizacion(req: Request, res: Response) {
    const id = validarId(req.params.id)

    const autorizacionExistente = await buscarAutorizacionPorId(id)

    if (!autorizacionExistente) {
        throw new AppError(404, 'Autorización no encontrada')
    }

    if (req.usuario?.rol === 'PACIENTE') {
        await verificarAccesoAutorizacion(req, autorizacionExistente)
    }

    await eliminarAutorizacionService(id)

    return res.status(200).json({ mensaje: 'Autorización eliminada' })
}
