import { Op, type Order, type WhereOptions } from 'sequelize'
import { Profesional, TarifaProfesional } from '../models/index.js'
import { AppError } from '../errors/AppError.js'
import { MENSAJES } from '../errors/mensajes.js'
import { ALCANCES_TARIFA, type AlcanceTarifa } from '../types/AlcanceTarifa.js'
import { TIPOS_ESPACIO, type TipoEspacio } from '../types/TipoEspacio.js'
import { validarFecha } from '../utils/validacion.js'
import { validarEnteroPositivo } from '../utils/validarId.js'
import { esNumeroEntero, patronContiene } from '../utils/busqueda.js'

export interface ListarTarifasProfesionalFiltros {
    alcance?: AlcanceTarifa
    especialidad?: string
    profesionalId?: number
    tipoEspacio?: TipoEspacio
    vigente?: boolean
    busqueda?: string
}

export interface DatosTarifaProfesional {
    alcance: AlcanceTarifa
    especialidad?: string | null
    profesionalId?: number | null
    tipoEspacio: TipoEspacio
    precioPorHora: number | string
    fechaDesde: string
    fechaHasta?: string | null
}

export interface DatosTarifaProfesionalActualizacion {
    alcance?: AlcanceTarifa
    especialidad?: string | null
    profesionalId?: number | null
    tipoEspacio?: TipoEspacio
    precioPorHora?: number | string
    fechaDesde?: string
    fechaHasta?: string | null
}

interface DatosTarifaValidados {
    alcance: AlcanceTarifa
    especialidad: string | null
    profesionalId: number | null
    tipoEspacio: TipoEspacio
    precioPorHora: string
    fechaDesde: string
    fechaHasta: string | null
}

const PRECIO_REGEX = /^\d+(\.\d{1,2})?$/

const ORDEN: Order = [
    ['fechaDesde', 'DESC'],
    ['id', 'DESC'],
]

function incluirProfesional() {
    return [
        {
            model: Profesional,
            as: 'profesional',
            attributes: [
                'id',
                'nombre',
                'apellido',
                'especialidad',
                'matricula',
            ],
        },
    ]
}

/**
 * Arma el where de búsqueda por texto: especialidad y datos del profesional,
 * o id/profesionalId si el término es numérico.
 */
function filtroBusqueda(busqueda?: string): { where?: WhereOptions } {
    if (!busqueda) {
        return {}
    }

    const patron = { [Op.iLike]: patronContiene(busqueda) }
    const condiciones: WhereOptions[] = [
        { especialidad: patron },
        { '$profesional.nombre$': patron },
        { '$profesional.apellido$': patron },
        { '$profesional.especialidad$': patron },
    ]

    if (esNumeroEntero(busqueda)) {
        condiciones.push(
            { id: Number(busqueda) },
            { profesionalId: Number(busqueda) },
        )
    }

    return { where: { [Op.or]: condiciones } }
}

function validarPrecioPorHora(valor: unknown): string {
    const texto =
        typeof valor === 'number'
            ? String(valor)
            : typeof valor === 'string'
              ? valor.trim()
              : ''
    const numero = Number(texto)

    if (!PRECIO_REGEX.test(texto) || numero <= 0) {
        throw new AppError(400, MENSAJES.TARIFA_PRECIO_INVALIDO)
    }

    return numero.toFixed(2)
}

function validarAlcance(valor: unknown): AlcanceTarifa {
    if (
        typeof valor !== 'string' ||
        !ALCANCES_TARIFA.includes(valor as AlcanceTarifa)
    ) {
        throw new AppError(400, MENSAJES.TARIFA_ALCANCE_INVALIDO)
    }

    return valor as AlcanceTarifa
}

function validarTipoEspacio(valor: unknown): TipoEspacio {
    if (
        typeof valor !== 'string' ||
        !TIPOS_ESPACIO.includes(valor as TipoEspacio)
    ) {
        throw new AppError(400, MENSAJES.TIPO_ESPACIO_INVALIDO)
    }

    return valor as TipoEspacio
}

function validarDatosCreacion(
    datos: DatosTarifaProfesional,
): DatosTarifaValidados {
    if (!datos || typeof datos !== 'object') {
        throw new AppError(400, MENSAJES.TARIFA_DATOS_INVALIDOS)
    }

    const alcance = validarAlcance(datos.alcance)
    const tipoEspacio = validarTipoEspacio(datos.tipoEspacio)
    const precioPorHora = validarPrecioPorHora(datos.precioPorHora)
    const fechaDesde = validarFecha(datos.fechaDesde)

    let fechaHasta: string | null = null

    if (datos.fechaHasta !== undefined && datos.fechaHasta !== null) {
        fechaHasta = validarFecha(datos.fechaHasta)
    }

    if (fechaHasta !== null && fechaHasta < fechaDesde) {
        throw new AppError(400, MENSAJES.RANGO_FECHAS_INVALIDO)
    }

    const especialidad = datos.especialidad?.trim() || null
    const profesionalId =
        datos.profesionalId === undefined || datos.profesionalId === null
            ? null
            : validarEnteroPositivo(datos.profesionalId, 'ID del profesional')

    if (
        alcance === 'ESPECIALIDAD' &&
        (!especialidad || profesionalId !== null)
    ) {
        throw new AppError(400, MENSAJES.TARIFA_ESPECIALIDAD_REQUERIDA)
    }

    if (
        alcance === 'PROFESIONAL' &&
        (!profesionalId || especialidad !== null)
    ) {
        throw new AppError(400, MENSAJES.TARIFA_PROFESIONAL_REQUERIDO)
    }

    return {
        alcance,
        especialidad,
        profesionalId,
        tipoEspacio,
        precioPorHora,
        fechaDesde,
        fechaHasta,
    }
}

function validarDatosActualizacion(
    datos: DatosTarifaProfesionalActualizacion,
    existente: TarifaProfesional,
): DatosTarifaValidados {
    if (!datos || typeof datos !== 'object') {
        throw new AppError(400, MENSAJES.TARIFA_DATOS_INVALIDOS)
    }

    const hayDatos = Object.keys(datos).some(
        (clave) => (datos as Record<string, unknown>)[clave] !== undefined,
    )

    if (!hayDatos) {
        throw new AppError(400, MENSAJES.SIN_DATOS_ACTUALIZAR)
    }

    return validarDatosCreacion({
        alcance:
            datos.alcance !== undefined ? datos.alcance : existente.alcance,
        especialidad:
            datos.especialidad !== undefined
                ? datos.especialidad
                : existente.especialidad,
        profesionalId:
            datos.profesionalId !== undefined
                ? datos.profesionalId
                : existente.profesionalId,
        tipoEspacio:
            datos.tipoEspacio !== undefined
                ? datos.tipoEspacio
                : existente.tipoEspacio,
        precioPorHora:
            datos.precioPorHora !== undefined
                ? datos.precioPorHora
                : existente.precioPorHora,
        fechaDesde:
            datos.fechaDesde !== undefined
                ? datos.fechaDesde
                : existente.fechaDesde,
        fechaHasta:
            datos.fechaHasta !== undefined
                ? datos.fechaHasta
                : existente.fechaHasta,
    })
}

function haySolapamiento(
    inicioA: string,
    finA: string | null,
    inicioB: string,
    finB: string | null,
): boolean {
    const finBIndefinido = finB === null
    const finAIndefinido = finA === null

    const inicioAAntesDeFinB = finBIndefinido || inicioA <= finB
    const inicioBAntesDeFinA = finAIndefinido || inicioB <= finA

    return inicioAAntesDeFinB && inicioBAntesDeFinA
}

function whereClave(datos: DatosTarifaValidados): Record<string, unknown> {
    return datos.alcance === 'ESPECIALIDAD'
        ? {
              alcance: 'ESPECIALIDAD',
              especialidad: datos.especialidad,
              tipoEspacio: datos.tipoEspacio,
          }
        : {
              alcance: 'PROFESIONAL',
              profesionalId: datos.profesionalId,
              tipoEspacio: datos.tipoEspacio,
          }
}

async function verificarReferencias(
    datos: DatosTarifaValidados,
): Promise<void> {
    if (datos.alcance === 'PROFESIONAL') {
        const profesional = await Profesional.findByPk(
            datos.profesionalId as number,
        )

        if (!profesional) {
            throw new AppError(404, MENSAJES.PROFESIONAL_NO_ENCONTRADO)
        }

        return
    }

    const profesional = await Profesional.findOne({
        where: { especialidad: datos.especialidad as string },
    })

    if (!profesional) {
        throw new AppError(404, MENSAJES.ESPECIALIDAD_NO_ENCONTRADA)
    }
}

async function verificarSolapamiento(
    datos: DatosTarifaValidados,
    idExcluir?: number,
): Promise<void> {
    const where: Record<string, unknown> = { ...whereClave(datos) }

    if (idExcluir !== undefined) {
        where.id = { [Op.ne]: idExcluir }
    }

    const candidatas = await TarifaProfesional.findAll({ where })

    const conflicto = candidatas.some((candidata) => {
        if (idExcluir !== undefined && candidata.id === idExcluir) {
            return false
        }

        return haySolapamiento(
            datos.fechaDesde,
            datos.fechaHasta,
            candidata.fechaDesde,
            candidata.fechaHasta,
        )
    })

    if (conflicto) {
        throw new AppError(409, MENSAJES.TARIFA_SOLAPADA_PROFESIONAL)
    }
}

export class TarifaProfesionalService {
    async listar(
        filtros: ListarTarifasProfesionalFiltros = {},
    ): Promise<TarifaProfesional[]> {
        const where: Record<string, unknown> = {}

        if (filtros.alcance !== undefined) {
            where.alcance = validarAlcance(filtros.alcance)
        }

        if (filtros.especialidad !== undefined) {
            if (
                typeof filtros.especialidad !== 'string' ||
                !filtros.especialidad.trim()
            ) {
                throw new AppError(400, MENSAJES.TARIFA_DATOS_INVALIDOS)
            }

            where.especialidad = filtros.especialidad.trim()
        }

        if (filtros.profesionalId !== undefined) {
            where.profesionalId = validarEnteroPositivo(
                filtros.profesionalId,
                'ID del profesional',
            )
        }

        if (filtros.tipoEspacio !== undefined) {
            where.tipoEspacio = validarTipoEspacio(filtros.tipoEspacio)
        }

        if (filtros.vigente !== undefined) {
            if (typeof filtros.vigente !== 'boolean') {
                throw new AppError(400, MENSAJES.FILTRO_VIGENTE_INVALIDO)
            }

            where.fechaHasta = filtros.vigente
                ? { [Op.is]: null }
                : { [Op.not]: null }
        }

        const filtro = filtroBusqueda(filtros.busqueda)
        const whereFinal = (
            filtro.where ? { [Op.and]: [where, filtro.where] } : where
        ) as WhereOptions

        return TarifaProfesional.findAll({
            where: whereFinal,
            include: incluirProfesional(),
            order: ORDEN,
        })
    }

    async buscarPorId(id: number): Promise<TarifaProfesional | null> {
        return TarifaProfesional.findByPk(
            validarEnteroPositivo(id, 'ID de la tarifa'),
            { include: incluirProfesional() },
        )
    }

    async crear(
        datos: DatosTarifaProfesional,
    ): Promise<TarifaProfesional | null> {
        const datosValidados = validarDatosCreacion(datos)

        await verificarReferencias(datosValidados)
        await verificarSolapamiento(datosValidados)

        const tarifa = await TarifaProfesional.create({
            alcance: datosValidados.alcance,
            especialidad: datosValidados.especialidad,
            profesionalId: datosValidados.profesionalId,
            tipoEspacio: datosValidados.tipoEspacio,
            precioPorHora: datosValidados.precioPorHora,
            fechaDesde: datosValidados.fechaDesde,
            fechaHasta: datosValidados.fechaHasta,
        })

        return this.buscarPorId(tarifa.id)
    }

    async actualizar(
        id: number,
        datos: DatosTarifaProfesionalActualizacion,
    ): Promise<TarifaProfesional | null> {
        const idValidado = validarEnteroPositivo(id, 'ID de la tarifa')

        const existente = await TarifaProfesional.findByPk(idValidado)

        if (!existente) {
            throw new AppError(404, MENSAJES.TARIFA_PROFESIONAL_NO_ENCONTRADA)
        }

        const datosValidados = validarDatosActualizacion(datos, existente)

        await verificarReferencias(datosValidados)
        await verificarSolapamiento(datosValidados, idValidado)

        await TarifaProfesional.update(
            {
                alcance: datosValidados.alcance,
                especialidad: datosValidados.especialidad,
                profesionalId: datosValidados.profesionalId,
                tipoEspacio: datosValidados.tipoEspacio,
                precioPorHora: datosValidados.precioPorHora,
                fechaDesde: datosValidados.fechaDesde,
                fechaHasta: datosValidados.fechaHasta,
            },
            { where: { id: idValidado } },
        )

        return this.buscarPorId(idValidado)
    }

    async obtenerAplicable(
        profesionalId: number,
        tipoEspacio: TipoEspacio,
        fecha: string,
    ): Promise<TarifaProfesional | null> {
        const profesionalIdValidado = validarEnteroPositivo(
            profesionalId,
            'ID del profesional',
        )
        const tipoEspacioValidado = validarTipoEspacio(tipoEspacio)
        const fechaValidada = validarFecha(fecha)

        const profesional = await Profesional.findByPk(profesionalIdValidado)

        if (!profesional) {
            throw new AppError(404, MENSAJES.PROFESIONAL_NO_ENCONTRADO)
        }

        const whereBase: Record<string, unknown> = {
            tipoEspacio: tipoEspacioValidado,
            fechaDesde: { [Op.lte]: fechaValidada },
            [Op.or]: [
                { fechaHasta: { [Op.is]: null } },
                { fechaHasta: { [Op.gte]: fechaValidada } },
            ],
        }

        const porProfesional = await TarifaProfesional.findOne({
            where: {
                ...whereBase,
                alcance: 'PROFESIONAL',
                profesionalId: profesionalIdValidado,
            },
            include: incluirProfesional(),
            order: ORDEN,
        })

        if (porProfesional) {
            return porProfesional
        }

        if (!profesional.especialidad) {
            return null
        }

        return TarifaProfesional.findOne({
            where: {
                ...whereBase,
                alcance: 'ESPECIALIDAD',
                especialidad: profesional.especialidad,
            },
            include: incluirProfesional(),
            order: ORDEN,
        })
    }
}

export const tarifaProfesionalService = new TarifaProfesionalService()
