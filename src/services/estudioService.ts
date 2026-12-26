import { Op, cast, col, fn, where as condicion } from 'sequelize'
import type { WhereOptions } from 'sequelize'
import sequelize from '../config/database.js'
import {
    Estudio,
    Paciente,
    AutorizacionEstudio,
    Profesional,
} from '../models/index.js'
import { AppError } from '../errors/AppError.js'
import { eliminarArchivoEstudio } from './storageService.js'
import { esNumeroEntero, patronContiene } from '../utils/busqueda.js'
import { esFechaValida } from '../utils/validacion.js'

const TIPO_MAXIMO = 100
const ATRIBUTOS_PACIENTE_LISTADO = ['id', 'nombre', 'apellido']

/**
 * Condiciones (OR) de la búsqueda libre de estudios: tipo, descripción y
 * fecha. Con `conPaciente` también busca por nombre y apellido del paciente
 * (requiere el include `paciente`). Si el término es numérico, busca además
 * por id del estudio y, con `conPaciente`, por id del paciente.
 */
function filtroBusqueda(
    busqueda: string | undefined,
    conPaciente: boolean,
): WhereOptions | undefined {
    if (!busqueda) {
        return undefined
    }

    const patron = { [Op.iLike]: patronContiene(busqueda) }
    const condiciones: WhereOptions[] = [
        { tipo: patron },
        { descripcion: patron },
        // fecha es un DATEONLY: se castea a texto para el ILIKE
        condicion(cast(col('Estudio.fecha'), 'TEXT'), patron),
    ]

    if (conPaciente) {
        condiciones.push(
            { '$paciente.nombre$': patron },
            { '$paciente.apellido$': patron },
            condicion(
                fn(
                    'concat_ws',
                    ' ',
                    col('paciente.nombre'),
                    col('paciente.apellido'),
                ),
                patron,
            ),
        )
    }

    if (esNumeroEntero(busqueda)) {
        condiciones.push({ id: Number(busqueda) })

        if (conPaciente) {
            condiciones.push({ pacienteId: Number(busqueda) })
        }
    }

    return { [Op.or]: condiciones }
}

export async function listarEstudios(busqueda?: string) {
    const filtro = filtroBusqueda(busqueda, true)

    return await Estudio.findAll({
        ...(filtro ? { where: filtro } : {}),
        include: [
            {
                model: Paciente,
                as: 'paciente',
                attributes: ATRIBUTOS_PACIENTE_LISTADO,
            },
        ],
        order: [['fecha', 'DESC']],
    })
}

export async function buscarEstudioPorId(id: number) {
    const estudio = await Estudio.findByPk(id, {
        include: [
            {
                model: Paciente,
                as: 'paciente',
                attributes: ['id', 'nombre', 'apellido', 'dni'],
            },
            {
                model: AutorizacionEstudio,
                as: 'autorizaciones',
                required: false,
                include: [
                    {
                        model: Profesional,
                        as: 'profesional',
                        attributes: [
                            'id',
                            'nombre',
                            'apellido',
                            'especialidad',
                        ],
                    },
                ],
            },
        ],
    })

    return estudio
}

export async function obtenerEstudiosPorPaciente(
    pacienteId: number,
    busqueda?: string,
) {
    const paciente = await Paciente.findByPk(pacienteId)
    if (!paciente) {
        throw new AppError(404, 'Paciente no encontrado')
    }

    const fechaHoy = new Date().toISOString().slice(0, 10)
    const filtro = filtroBusqueda(busqueda, false)

    const estudios = await Estudio.findAll({
        where: filtro ? { [Op.and]: [{ pacienteId }, filtro] } : { pacienteId },
        include: [
            {
                model: AutorizacionEstudio,
                as: 'autorizaciones',
                required: false,
                where: {
                    estado: 'DISPONIBLE',
                    fechaVencimiento: { [Op.gte]: fechaHoy },
                },
                include: [
                    {
                        model: Profesional,
                        as: 'profesional',
                        attributes: [
                            'id',
                            'nombre',
                            'apellido',
                            'especialidad',
                        ],
                    },
                ],
            },
        ],
        order: [['fecha', 'DESC']],
    })

    return estudios
}

export async function crearEstudio(data: {
    pacienteId: number
    tipo: string
    fecha: string
    descripcion: string
    archivoURL?: string | null
}) {
    const paciente = await Paciente.findByPk(data.pacienteId)
    if (!paciente) {
        throw new AppError(404, 'Paciente no encontrado')
    }

    try {
        return await Estudio.create(data)
    } catch (error) {
        if (data.archivoURL) {
            await eliminarArchivoEstudio(data.archivoURL).catch(() => undefined)
        }
        throw error
    }
}

export async function adjuntarArchivoEstudio(id: number, archivoURL: string) {
    const estudio = await Estudio.findByPk(id)
    if (!estudio) {
        throw new AppError(404, 'Estudio no encontrado')
    }

    return await estudio.update({ archivoURL })
}

export async function actualizarArchivoEstudio(id: number, archivoURL: string) {
    const estudio = await Estudio.findByPk(id)
    if (!estudio) {
        throw new AppError(404, 'Estudio no encontrado')
    }

    const pathAnterior = estudio.archivoURL ?? null

    const actualizado = await estudio.update({ archivoURL })

    if (pathAnterior && pathAnterior !== archivoURL) {
        await eliminarArchivoEstudio(pathAnterior)
    }

    return actualizado
}

export async function actualizarEstudio(
    id: number,
    data: {
        tipo?: string
        fecha?: string
        descripcion?: string
    },
) {
    const estudio = await Estudio.findByPk(id)
    if (!estudio) {
        throw new AppError(404, 'Estudio no encontrado')
    }

    if (data.tipo !== undefined) {
        if (typeof data.tipo !== 'string' || data.tipo.trim().length === 0) {
            throw new AppError(400, 'El tipo de estudio es obligatorio')
        }
        data.tipo = data.tipo.trim()

        if (data.tipo.length > TIPO_MAXIMO) {
            throw new AppError(
                400,
                `El tipo de estudio debe tener hasta ${TIPO_MAXIMO} caracteres`,
            )
        }
    }

    if (data.fecha !== undefined) {
        if (typeof data.fecha !== 'string' || !esFechaValida(data.fecha)) {
            throw new AppError(
                400,
                'La fecha del estudio debe tener el formato YYYY-MM-DD',
            )
        }
    }

    if (data.descripcion !== undefined) {
        if (
            typeof data.descripcion !== 'string' ||
            data.descripcion.trim().length === 0
        ) {
            throw new AppError(400, 'La descripción es obligatoria')
        }
        data.descripcion = data.descripcion.trim()
    }

    return await estudio.update(data)
}

/**
 * Elimina el estudio junto con sus autorizaciones (la FK es RESTRICT) y,
 * una vez confirmada la transacción, su archivo del storage.
 */
export async function eliminarEstudio(id: number) {
    const estudio = await Estudio.findByPk(id)
    if (!estudio) {
        throw new AppError(404, 'Estudio no encontrado')
    }

    const pathAnterior = estudio.archivoURL ?? null

    await sequelize.transaction(async (transaction) => {
        await AutorizacionEstudio.destroy({
            where: { estudioId: id },
            transaction,
        })
        await estudio.destroy({ transaction })
    })

    if (pathAnterior) {
        await eliminarArchivoEstudio(pathAnterior).catch(() => undefined)
    }
}
