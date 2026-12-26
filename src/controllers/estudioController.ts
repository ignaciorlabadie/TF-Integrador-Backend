import type { Request, Response } from 'express'
import {
    subirArchivoEstudio,
    crearUrlFirmada,
} from '../services/storageService.js'
import {
    listarEstudios,
    buscarEstudioPorId,
    obtenerEstudiosPorPaciente,
    crearEstudio,
    actualizarArchivoEstudio,
    actualizarEstudio as actualizarEstudioService,
    eliminarEstudio as eliminarEstudioService,
} from '../services/estudioService.js'
import { verificarAccesoEstudio } from '../services/accesoService.js'
import { pacienteService } from '../services/pacienteService.js'
import { AppError } from '../errors/AppError.js'
import { MENSAJES } from '../errors/mensajes.js'
import { esFechaValida } from '../utils/validacion.js'
import { validarId } from '../utils/validarId.js'
import { normalizarBusqueda } from '../utils/busqueda.js'

interface MulterRequest extends Request {
    file?: Express.Multer.File
}

export async function obtenerEstudios(req: Request, res: Response) {
    const busqueda = normalizarBusqueda(req.query.busqueda)
    const estudios = await listarEstudios(busqueda)
    return res.status(200).json(estudios)
}

export async function obtenerEstudioPorId(req: Request, res: Response) {
    const id = validarId(req.params.id)

    const estudio = await buscarEstudioPorId(id)

    if (!estudio) {
        throw new AppError(404, 'Estudio no encontrado')
    }

    await verificarAccesoEstudio(req, estudio)

    return res.status(200).json(estudio)
}

export async function obtenerEstudiosPaciente(req: Request, res: Response) {
    const busqueda = normalizarBusqueda(req.query.busqueda)
    let pacienteId: number

    if (req.usuario?.rol === 'PACIENTE') {
        const paciente = await pacienteService.buscarPorUsuarioId(
            req.usuario.id,
        )

        if (!paciente) {
            throw new AppError(404, 'Paciente no encontrado')
        }

        pacienteId = paciente.id
    } else {
        pacienteId = validarId(req.params.pacienteId, 'ID del paciente')
    }

    const estudios = await obtenerEstudiosPorPaciente(pacienteId, busqueda)

    return res.status(200).json(estudios)
}

export async function registrarEstudio(req: Request, res: Response) {
    const multerReq = req as MulterRequest
    const file = multerReq.file
    const { pacienteId, tipo, fecha, descripcion } = req.body as {
        pacienteId: string
        tipo: string
        fecha: string
        descripcion: string
    }

    let idPacienteNum: number

    if (req.usuario?.rol === 'PACIENTE') {
        const paciente = await pacienteService.buscarPorUsuarioId(
            req.usuario.id,
        )

        if (!paciente) {
            throw new AppError(404, 'Paciente no encontrado')
        }

        idPacienteNum = paciente.id
    } else {
        idPacienteNum = validarId(pacienteId, 'ID del paciente')
    }

    if (typeof tipo !== 'string' || tipo.trim().length === 0) {
        throw new AppError(400, 'El tipo de estudio es obligatorio')
    }

    if (typeof fecha !== 'string' || !esFechaValida(fecha)) {
        throw new AppError(
            400,
            'La fecha del estudio debe tener el formato YYYY-MM-DD',
        )
    }

    if (typeof descripcion !== 'string' || descripcion.trim().length === 0) {
        throw new AppError(400, 'La descripción es obligatoria')
    }

    const archivoURL = file
        ? await subirArchivoEstudio(file.buffer, file.mimetype, idPacienteNum)
        : null

    const estudio = await crearEstudio({
        pacienteId: idPacienteNum,
        tipo: tipo.trim(),
        fecha,
        descripcion: descripcion.trim(),
        archivoURL,
    })

    return res.status(201).json(estudio)
}

export async function modificarArchivo(req: Request, res: Response) {
    const multerReq = req as MulterRequest
    const id = validarId(req.params.id)
    const file = multerReq.file

    if (!file) {
        throw new AppError(400, 'Debe proporcionar un archivo')
    }

    const estudio = await buscarEstudioPorId(id)

    if (!estudio) {
        throw new AppError(404, 'Estudio no encontrado')
    }

    await verificarAccesoEstudio(req, estudio)

    const archivoURL = await subirArchivoEstudio(
        file.buffer,
        file.mimetype,
        estudio.pacienteId,
    )

    const actualizado = await actualizarArchivoEstudio(id, archivoURL)

    return res.status(200).json(actualizado)
}

export async function obtenerArchivo(req: Request, res: Response) {
    const id = validarId(req.params.id)

    const estudio = await buscarEstudioPorId(id)

    if (!estudio) {
        throw new AppError(404, 'Estudio no encontrado')
    }

    await verificarAccesoEstudio(req, estudio)

    if (!estudio.archivoURL) {
        throw new AppError(404, 'El estudio no tiene un archivo asociado')
    }

    const { url, expiresIn } = await crearUrlFirmada(estudio.archivoURL)

    return res.status(200).json({ url, expiresIn })
}

export async function actualizarEstudio(req: Request, res: Response) {
    const id = validarId(req.params.id)

    const estudio = await buscarEstudioPorId(id)

    if (!estudio) {
        throw new AppError(404, 'Estudio no encontrado')
    }

    await verificarAccesoEstudio(req, estudio)

    const { tipo, fecha, descripcion } = (req.body ?? {}) as {
        tipo?: string
        fecha?: string
        descripcion?: string
    }

    const datos = {
        ...(tipo !== undefined ? { tipo } : {}),
        ...(fecha !== undefined ? { fecha } : {}),
        ...(descripcion !== undefined ? { descripcion } : {}),
    }

    if (Object.keys(datos).length === 0) {
        throw new AppError(400, MENSAJES.SIN_DATOS_ACTUALIZAR)
    }

    const actualizado = await actualizarEstudioService(id, datos)

    return res.status(200).json(actualizado)
}

export async function eliminarEstudio(req: Request, res: Response) {
    const id = validarId(req.params.id)

    const estudio = await buscarEstudioPorId(id)

    if (!estudio) {
        throw new AppError(404, 'Estudio no encontrado')
    }

    await verificarAccesoEstudio(req, estudio)

    await eliminarEstudioService(id)

    return res.status(200).json({ mensaje: 'Estudio eliminado' })
}
