import { PagoProfesional, Profesional, Usuario } from '../models/index.js'
import { calculoPagoProfesionalService } from './calculoPagoProfesionalService.js'
import { AppError } from '../errors/AppError.js'
import { MENSAJES } from '../errors/mensajes.js'
import { TIPOS_ESPACIO, type TipoEspacio } from '../types/TipoEspacio.js'
import { validarFecha } from '../utils/validacion.js'
import { validarEnteroPositivo } from '../utils/validarId.js'

export interface ListarPagosProfesionalFiltros {
    profesionalId?: number
    periodo?: string
    tipoEspacio?: TipoEspacio
}

export interface DatosPagoProfesional {
    profesionalId: number
    periodo: string
    tipoEspacio: TipoEspacio
    horasCalculadas: number | string
    montoCalculado?: number | string | null
    montoConfirmado: number | string
    comentario?: string | null
    fechaPago: string
    confirmadoPorUsuarioId?: number | null
}

export interface DatosActualizacionPagoProfesional {
    montoConfirmado?: number | string
    comentario?: string | null
    fechaPago?: string
}

interface DatosPagoValidados {
    profesionalId: number
    periodo: string
    tipoEspacio: TipoEspacio
    horasCalculadas: string
    montoCalculado: string | null
    montoConfirmado: string
    comentario: string | null
    fechaPago: string
    confirmadoPorUsuarioId: number | null
}

interface DatosActualizacionValidados {
    montoConfirmado?: string
    comentario?: string | null
    fechaPago?: string
}

const DECIMAL_REGEX = /^\d+(\.\d{1,2})?$/

function validarDecimal(
    valor: unknown,
    mensaje: string,
    permitirCero: boolean,
): string {
    const texto =
        typeof valor === 'number'
            ? String(valor)
            : typeof valor === 'string'
              ? valor.trim()
              : ''
    const numero = Number(texto)

    if (
        !DECIMAL_REGEX.test(texto) ||
        (permitirCero ? numero < 0 : numero <= 0)
    ) {
        throw new AppError(400, mensaje)
    }

    return numero.toFixed(2)
}

function validarPeriodo(valor: unknown): string {
    if (typeof valor !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(valor)) {
        throw new AppError(400, MENSAJES.PERIODO_INVALIDO)
    }

    return valor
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

function validarComentario(valor: unknown): string | null {
    if (valor === undefined || valor === null) {
        return null
    }

    if (typeof valor !== 'string') {
        throw new AppError(400, MENSAJES.PAGO_DATOS_INVALIDOS)
    }

    const texto = valor.trim()

    return texto === '' ? null : texto
}

function validarDatosCreacion(datos: DatosPagoProfesional): DatosPagoValidados {
    if (!datos || typeof datos !== 'object') {
        throw new AppError(400, MENSAJES.PAGO_DATOS_INVALIDOS)
    }

    const profesionalId = validarEnteroPositivo(
        datos.profesionalId,
        'ID del profesional',
    )
    const periodo = validarPeriodo(datos.periodo)
    const tipoEspacio = validarTipoEspacio(datos.tipoEspacio)
    const horasCalculadas = validarDecimal(
        datos.horasCalculadas,
        MENSAJES.PAGO_HORAS_INVALIDAS,
        true,
    )

    let montoCalculado: string | null = null

    if (datos.montoCalculado !== undefined && datos.montoCalculado !== null) {
        montoCalculado = validarDecimal(
            datos.montoCalculado,
            MENSAJES.PAGO_MONTO_INVALIDO,
            true,
        )
    }

    const montoConfirmado = validarDecimal(
        datos.montoConfirmado,
        MENSAJES.PAGO_MONTO_INVALIDO,
        false,
    )
    const fechaPago = validarFecha(datos.fechaPago)
    const comentario = validarComentario(datos.comentario)

    const confirmadoPorUsuarioId =
        datos.confirmadoPorUsuarioId === undefined ||
        datos.confirmadoPorUsuarioId === null
            ? null
            : validarEnteroPositivo(
                  datos.confirmadoPorUsuarioId,
                  'ID del usuario',
              )

    return {
        profesionalId,
        periodo,
        tipoEspacio,
        horasCalculadas,
        montoCalculado,
        montoConfirmado,
        comentario,
        fechaPago,
        confirmadoPorUsuarioId,
    }
}

function validarDatosActualizacion(
    datos: DatosActualizacionPagoProfesional,
): DatosActualizacionValidados {
    if (!datos || typeof datos !== 'object') {
        throw new AppError(400, MENSAJES.PAGO_DATOS_INVALIDOS)
    }

    const validados: DatosActualizacionValidados = {}

    if (datos.montoConfirmado !== undefined) {
        validados.montoConfirmado = validarDecimal(
            datos.montoConfirmado,
            MENSAJES.PAGO_MONTO_INVALIDO,
            false,
        )
    }

    if (datos.comentario !== undefined) {
        validados.comentario = validarComentario(datos.comentario)
    }

    if (datos.fechaPago !== undefined) {
        validados.fechaPago = validarFecha(datos.fechaPago)
    }

    if (Object.keys(validados).length === 0) {
        throw new AppError(400, MENSAJES.SIN_DATOS_ACTUALIZAR)
    }

    return validados
}

function incluirRelaciones() {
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
        {
            model: Usuario,
            as: 'confirmadoPor',
            attributes: ['id', 'email'],
        },
    ]
}

export class PagoProfesionalService {
    async listar(
        filtros: ListarPagosProfesionalFiltros = {},
    ): Promise<PagoProfesional[]> {
        const where: Record<string, unknown> = {}

        if (filtros.profesionalId !== undefined) {
            where.profesionalId = validarEnteroPositivo(
                filtros.profesionalId,
                'ID del profesional',
            )
        }

        if (filtros.periodo !== undefined) {
            where.periodo = validarPeriodo(filtros.periodo)
        }

        if (filtros.tipoEspacio !== undefined) {
            where.tipoEspacio = validarTipoEspacio(filtros.tipoEspacio)
        }

        return PagoProfesional.findAll({
            where,
            include: incluirRelaciones(),
            order: [
                ['periodo', 'DESC'],
                ['tipoEspacio', 'ASC'],
                ['id', 'DESC'],
            ],
        })
    }

    async buscarPorId(id: number): Promise<PagoProfesional | null> {
        return PagoProfesional.findByPk(
            validarEnteroPositivo(id, 'ID del pago'),
            { include: incluirRelaciones() },
        )
    }

    async crear(datos: DatosPagoProfesional): Promise<PagoProfesional | null> {
        const validados = validarDatosCreacion(datos)

        const profesional = await Profesional.findByPk(validados.profesionalId)

        if (!profesional) {
            throw new AppError(404, MENSAJES.PROFESIONAL_NO_ENCONTRADO)
        }

        const existente = await PagoProfesional.findOne({
            where: {
                profesionalId: validados.profesionalId,
                periodo: validados.periodo,
                tipoEspacio: validados.tipoEspacio,
            },
        })

        if (existente) {
            throw new AppError(409, MENSAJES.PAGO_YA_REGISTRADO)
        }

        const pago = await PagoProfesional.create({
            profesionalId: validados.profesionalId,
            periodo: validados.periodo,
            tipoEspacio: validados.tipoEspacio,
            horasCalculadas: validados.horasCalculadas,
            montoCalculado: validados.montoCalculado,
            montoConfirmado: validados.montoConfirmado,
            comentario: validados.comentario,
            estado: 'PAGADO',
            fechaPago: validados.fechaPago,
            confirmadoPorUsuarioId: validados.confirmadoPorUsuarioId,
        })

        return this.buscarPorId(pago.id)
    }

    async actualizar(
        id: number,
        datos: DatosActualizacionPagoProfesional,
    ): Promise<PagoProfesional | null> {
        const idValidado = validarEnteroPositivo(id, 'ID del pago')

        const existente = await PagoProfesional.findByPk(idValidado)

        if (!existente) {
            throw new AppError(404, MENSAJES.PAGO_NO_ENCONTRADO)
        }

        const validados = validarDatosActualizacion(datos)

        await PagoProfesional.update(validados, { where: { id: idValidado } })

        return this.buscarPorId(idValidado)
    }

    async recalcular(id: number): Promise<PagoProfesional | null> {
        const idValidado = validarEnteroPositivo(id, 'ID del pago')

        const existente = await PagoProfesional.findByPk(idValidado)

        if (!existente) {
            throw new AppError(404, MENSAJES.PAGO_NO_ENCONTRADO)
        }

        const calculo = await calculoPagoProfesionalService.calcular({
            profesionalId: existente.profesionalId,
            periodo: existente.periodo,
            tipoEspacio: existente.tipoEspacio,
        })

        const item = calculo.items[0]

        if (!item) {
            throw new AppError(500, MENSAJES.PAGO_DATOS_INVALIDOS)
        }

        await PagoProfesional.update(
            {
                horasCalculadas: item.horasCalculadas,
                montoCalculado: item.montoCalculado,
            },
            { where: { id: idValidado } },
        )

        return this.buscarPorId(idValidado)
    }
}

export const pagoProfesionalService = new PagoProfesionalService()
