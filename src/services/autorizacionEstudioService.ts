import { Op, cast, col, fn, where as condicion } from 'sequelize'
import type { WhereOptions } from 'sequelize'
import { AutorizacionEstudio, Estudio, Profesional } from '../models/index.js'
import { ESTADOS_AUTORIZACION_ESTUDIO } from '../types/EstadoAutorizacionEstudio.js'
import type { EstadoAutorizacionEstudio } from '../types/EstadoAutorizacionEstudio.js'
import { AppError } from '../errors/AppError.js'
import { esNumeroEntero, patronContiene } from '../utils/busqueda.js'
import { esFechaValida } from '../utils/validacion.js'

/**
 * Lanza 409 si el profesional ya tiene una autorización vigente para el
 * estudio. `excluirId` deja afuera a la autorización que se está editando.
 */
async function verificarSinAutorizacionVigente(
    estudioId: number,
    profesionalId: number,
    excluirId?: number,
) {
    const fechaHoy = new Date().toISOString().slice(0, 10)

    const duplicado = await AutorizacionEstudio.findOne({
        where: {
            estudioId,
            profesionalId,
            estado: 'DISPONIBLE',
            fechaVencimiento: { [Op.gte]: fechaHoy },
            ...(excluirId === undefined ? {} : { id: { [Op.ne]: excluirId } }),
        },
    })

    if (duplicado) {
        throw new AppError(
            409,
            'Ya existe una autorización vigente para este profesional y estudio',
        )
    }
}

export async function autorizarProfesionalService(data: {
    estudioId: number
    profesionalId: number
    fechaAutorizacion: string
    fechaVencimiento: string
}) {
    const estudio = await Estudio.findByPk(data.estudioId)
    if (!estudio) {
        throw new AppError(404, 'Estudio no encontrado')
    }

    const profesional = await Profesional.findByPk(data.profesionalId)
    if (!profesional) {
        throw new AppError(404, 'Profesional no encontrado')
    }

    await verificarSinAutorizacionVigente(data.estudioId, data.profesionalId)

    return await AutorizacionEstudio.create({
        ...data,
        estado: 'DISPONIBLE',
    })
}

export async function revocarProfesionalService(id: number) {
    const autorizacion = await AutorizacionEstudio.findByPk(id)
    if (!autorizacion) {
        return null
    }

    autorizacion.revocarProfesional()
    return await autorizacion.save()
}

export async function verificarVigenciaService(id: number) {
    const autorizacion = await AutorizacionEstudio.findByPk(id)
    if (!autorizacion) {
        return null
    }

    return {
        id: autorizacion.id,
        estaVigente: autorizacion.estaVigente(),
        estaVencida: autorizacion.estaVencida(),
    }
}

export async function actualizarAutorizacion(
    id: number,
    data: {
        fechaAutorizacion?: string
        fechaVencimiento?: string
        estado?: EstadoAutorizacionEstudio
        profesionalId?: number
    },
) {
    const autorizacion = await AutorizacionEstudio.findByPk(id)
    if (!autorizacion) {
        throw new AppError(404, 'Autorización no encontrada')
    }

    // Se compara con undefined (y no con ??) para que un null se rechace.
    const fechaAutorizacion =
        data.fechaAutorizacion !== undefined
            ? data.fechaAutorizacion
            : autorizacion.fechaAutorizacion
    const fechaVencimiento =
        data.fechaVencimiento !== undefined
            ? data.fechaVencimiento
            : autorizacion.fechaVencimiento
    const estado = data.estado !== undefined ? data.estado : autorizacion.estado
    const profesionalId = data.profesionalId ?? autorizacion.profesionalId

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

    if (!ESTADOS_AUTORIZACION_ESTUDIO.includes(estado)) {
        throw new AppError(400, 'El estado debe ser DISPONIBLE o VENCIDO')
    }

    if (data.profesionalId !== undefined) {
        const profesional = await Profesional.findByPk(data.profesionalId)
        if (!profesional) {
            throw new AppError(404, 'Profesional no encontrado')
        }
    }

    const fechaHoy = new Date().toISOString().slice(0, 10)

    if (estado === 'DISPONIBLE' && fechaVencimiento >= fechaHoy) {
        await verificarSinAutorizacionVigente(
            autorizacion.estudioId,
            profesionalId,
            id,
        )
    }

    return await autorizacion.update(data)
}

export async function eliminarAutorizacion(id: number) {
    const autorizacion = await AutorizacionEstudio.findByPk(id)
    if (!autorizacion) {
        throw new AppError(404, 'Autorización no encontrada')
    }

    return await autorizacion.destroy()
}

const ATRIBUTOS_ESTUDIO_LISTADO = ['id', 'tipo']
const ATRIBUTOS_PROFESIONAL = ['id', 'nombre', 'apellido', 'especialidad']

/**
 * Condiciones (OR) de la búsqueda libre de autorizaciones: estado, fechas,
 * tipo de estudio y nombre/apellido del profesional (requiere los includes
 * `estudio` y `profesional`). Si el término es numérico, busca además por id
 * de la autorización o del estudio.
 */
function filtroBusqueda(busqueda?: string): WhereOptions | undefined {
    if (!busqueda) {
        return undefined
    }

    const patron = { [Op.iLike]: patronContiene(busqueda) }
    const condiciones: WhereOptions[] = [
        // estado es un ENUM y las fechas DATEONLY: se castean a texto para el ILIKE
        condicion(cast(col('AutorizacionEstudio.estado'), 'TEXT'), patron),
        condicion(
            cast(col('AutorizacionEstudio.fechaAutorizacion'), 'TEXT'),
            patron,
        ),
        condicion(
            cast(col('AutorizacionEstudio.fechaVencimiento'), 'TEXT'),
            patron,
        ),
        { '$estudio.tipo$': patron },
        { '$profesional.nombre$': patron },
        { '$profesional.apellido$': patron },
        condicion(
            fn(
                'concat_ws',
                ' ',
                col('profesional.nombre'),
                col('profesional.apellido'),
            ),
            patron,
        ),
    ]

    if (esNumeroEntero(busqueda)) {
        condiciones.push(
            { id: Number(busqueda) },
            { estudioId: Number(busqueda) },
        )
    }

    return { [Op.or]: condiciones }
}

/** Includes del listado: estudio (tipo) y datos públicos del profesional. */
function includesListado(pacienteId?: number) {
    return [
        {
            model: Estudio,
            as: 'estudio',
            attributes: ATRIBUTOS_ESTUDIO_LISTADO,
            ...(pacienteId === undefined
                ? {}
                : { where: { pacienteId }, required: true }),
        },
        {
            model: Profesional,
            as: 'profesional',
            attributes: ATRIBUTOS_PROFESIONAL,
        },
    ]
}

export async function listarAutorizaciones(busqueda?: string) {
    const filtro = filtroBusqueda(busqueda)

    return await AutorizacionEstudio.findAll({
        ...(filtro ? { where: filtro } : {}),
        include: includesListado(),
        order: [['id', 'ASC']],
    })
}

export async function listarAutorizacionesPorPaciente(
    pacienteId: number,
    busqueda?: string,
) {
    const filtro = filtroBusqueda(busqueda)

    return await AutorizacionEstudio.findAll({
        ...(filtro ? { where: filtro } : {}),
        include: includesListado(pacienteId),
        order: [['id', 'ASC']],
    })
}

export async function buscarAutorizacionPorId(id: number) {
    return await AutorizacionEstudio.findByPk(id, {
        include: [
            {
                model: Estudio,
                as: 'estudio',
                attributes: ['id', 'tipo'],
            },
            {
                model: Profesional,
                as: 'profesional',
                attributes: ['id', 'nombre', 'apellido', 'especialidad'],
            },
        ],
    })
}
