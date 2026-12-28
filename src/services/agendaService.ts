/**
 * Servicio de agendas médicas.
 *
 * Responsabilidades:
 * - Consultar, crear, actualizar, desactivar y activar agendas.
 * - Validar día, horario y duración de turnos.
 * - Evitar superposiciones entre agendas activas del mismo profesional.
 * - Proteger los turnos futuros ante cambios de disponibilidad.
 *
 * Convenciones:
 * - diaSemana usa el ENUM del modelo: LUNES..DOMINGO.
 * - Las horas se normalizan a HH:mm; PostgreSQL puede devolver HH:mm:ss.
 * - No contiene lógica HTTP ni validación de roles: eso queda en el controller
 *
 * Política ante turnos futuros afectados:
 * - Por defecto la operación se bloquea con 409.
 * - El llamador puede solicitar la cancelación automática mediante opciones.
 *
 * Códigos de error:
 * - 400: entrada inválida.
 * - 404: agenda o profesional inexistente.
 * - 409: superposición o turnos futuros afectados.
 */

import { Op } from 'sequelize'
import type { WhereOptions } from 'sequelize'
import { Agenda, Profesional, Turno } from '../models/index.js'
import { AppError } from '../errors/AppError.js'
import { MENSAJES } from '../errors/mensajes.js'
import type { DiaSemana } from '../types/DiaSemana.js'
import {
    diaSemanaDeFecha,
    horaAMinutos,
    normalizarHoraPersistida,
    validarBloqueHorario,
} from '../utils/horarios.js'
import { validarEnteroPositivo } from '../utils/validarId.js'
import { validarDiaSemana } from '../utils/validacionesEntidades.js'
import { esNumeroEntero, patronContiene } from '../utils/busqueda.js'

export interface ListarAgendasFiltros {
    profesionalId?: number
    activo?: boolean
    diaSemana?: DiaSemana
    busqueda?: string
}

export interface ListarAgendasPorProfesionalFiltros {
    activo?: boolean
}

/**
 * Datos necesarios para crear una agenda.
 */
export interface DatosAgenda {
    profesionalId: number
    diaSemana: DiaSemana
    horaInicio: string
    horaFin: string
    duracionTurno: number
}

// profesionalId y activo quedan fuera a proposito:
// el dueño de la agenda no se cambia desde actualizar()
// y el alta se realiza con activar().
export type DatosActualizarAgenda = Partial<
    Pick<DatosAgenda, 'diaSemana' | 'horaInicio' | 'horaFin' | 'duracionTurno'>
>

/**
 * Permite resolver automáticamente los turnos que quedarían
 * fuera de la nueva disponibilidad al actualizar una agenda.
 */
export interface OpcionesActualizarAgenda {
    cancelarTurnosAfectados?: boolean
}

// Permite resolver automáticamente los turnos futuros antes de desactivar una agenda.

export interface OpcionesDesactivarAgenda {
    cancelarTurnosFuturos?: boolean
}

/**
 * Resultado interno de la validación de horario.
 * Incluye las horas normalizadas y los minutos ya calculados para evitar conversiones repetidas.
 */
interface HorarioValidado {
    diaSemana: DiaSemana
    horaInicio: string
    horaFin: string
    duracionTurno: number
    inicioMinutos: number
    finMinutos: number
}

/**
 * Incluye únicamente información pública del profesional.
 * Nunca se incluye Usuario para evitar exponer datos sensibles.
 */
function incluirProfesional() {
    return {
        model: Profesional,
        as: 'profesional',
        attributes: ['id', 'nombre', 'apellido', 'matricula', 'especialidad'],
    }
}

/**
 * Arma el where de búsqueda por texto.
 * Busca en los datos públicos del profesional y, si el término es numérico,
 * también por id de agenda o de profesional.
 */
function filtroBusqueda(busqueda?: string): { where?: WhereOptions } {
    if (!busqueda) {
        return {}
    }

    const patron = { [Op.iLike]: patronContiene(busqueda) }
    const condiciones: WhereOptions[] = [
        { '$profesional.nombre$': patron },
        { '$profesional.apellido$': patron },
        { '$profesional.especialidad$': patron },
        { '$profesional.matricula$': patron },
    ]

    if (esNumeroEntero(busqueda)) {
        condiciones.push(
            { id: Number(busqueda) },
            { profesionalId: Number(busqueda) },
        )
    }

    return { where: { [Op.or]: condiciones } }
}

/**
 * Valida y normaliza un bloque horario.
 *
 * Reglas:
 * - día perteneciente al ENUM;
 * - horas en formato HH:mm;
 * - horaInicio anterior a horaFin;
 * - duración entera y positiva;
 * - duración menor o igual al intervalo total.
 */
function validarHorario(
    diaSemana: unknown,
    horaInicio: unknown,
    horaFin: unknown,
    duracionTurno: unknown,
): HorarioValidado {
    const dia = validarDiaSemana(diaSemana)
    const bloque = validarBloqueHorario(horaInicio, horaFin)

    if (
        typeof duracionTurno !== 'number' ||
        !Number.isInteger(duracionTurno) ||
        duracionTurno <= 0
    ) {
        throw new AppError(400, MENSAJES.DURACION_TURNO_INVALIDA)
    }

    const totalMinutos = bloque.finMinutos - bloque.inicioMinutos

    if (duracionTurno > totalMinutos) {
        throw new AppError(400, MENSAJES.DURACION_TURNO_INCOMPATIBLE)
    }

    return {
        diaSemana: dia,
        horaInicio: bloque.horaInicio,
        horaFin: bloque.horaFin,
        duracionTurno,
        inicioMinutos: bloque.inicioMinutos,
        finMinutos: bloque.finMinutos,
    }
}

/**
 * Indica si un turno sigue siendo válido dentro de un horario.
 *
 * No alcanza con que esté dentro del rango: además debe pertenecer
 * a la grilla que empieza en horaInicio y avanza cada duracionTurno.
 * Así se detectan turnos desalineados o que quedarian superpuestos si cambia la duración.
 */
function turnoDentroDeHorario(turno: Turno, horario: HorarioValidado): boolean {
    if (diaSemanaDeFecha(turno.fecha) !== horario.diaSemana) {
        return false
    }

    const inicioTurno = horaAMinutos(turno.hora)

    if (inicioTurno === null) {
        return false
    }

    if (
        inicioTurno < horario.inicioMinutos ||
        inicioTurno >= horario.finMinutos
    ) {
        return false
    }

    if ((inicioTurno - horario.inicioMinutos) % horario.duracionTurno !== 0) {
        return false
    }

    return inicioTurno + horario.duracionTurno <= horario.finMinutos
}

/**
 * Verifica que no exista otra agenda activa superpuesta.
 *
 * Dos intervalos se superponen si:
 * nuevoInicio < existenteFin && nuevoFin > existenteInicio.
 *
 * Solo se comparan agendas activas: una inactiva no genera disponibilidad.
 * Al actualizar, se excluye la propia agenda mediante Op.ne.
 */
async function verificarSuperposicion(
    profesionalId: number,
    horario: HorarioValidado,
    agendaIdExcluida?: number,
): Promise<void> {
    const filtros = {
        profesionalId,
        diaSemana: horario.diaSemana,
        activo: true,
        horaInicio: { [Op.lt]: horario.horaFin },
        horaFin: { [Op.gt]: horario.horaInicio },
    }

    const superpuesta = await Agenda.findOne({
        where:
            agendaIdExcluida === undefined
                ? filtros
                : { ...filtros, id: { [Op.ne]: agendaIdExcluida } },
    })

    if (superpuesta) {
        throw new AppError(409, MENSAJES.AGENDA_SUPERPUESTA)
    }
}

/**
 * Obtiene los turnos futuros que todavía ocupan un cupo.
 *
 * Solo PENDIENTE y CONFIRMADO bloquean o cancelan la operación.
 * CANCELADO ya liberó el cupo y COMPLETADO no representa un turno futuro.
 */
async function obtenerTurnosFuturos(agendaId: number): Promise<Turno[]> {
    const hoy = new Date().toISOString().slice(0, 10)

    return Turno.findAll({
        where: {
            agendaId,
            fecha: { [Op.gte]: hoy },
            estado: { [Op.in]: ['PENDIENTE', 'CONFIRMADO'] },
        },
        order: [
            ['fecha', 'ASC'],
            ['hora', 'ASC'],
        ],
    })
}

/**
 * Cancela en bloque los turnos indicados.
 */
async function cancelarTurnos(turnos: Turno[]): Promise<void> {
    if (turnos.length === 0) {
        return
    }

    await Turno.update(
        { estado: 'CANCELADO' },
        {
            where: {
                id: {
                    [Op.in]: turnos.map((turno) => turno.id),
                },
            },
        },
    )
}

/**
 * Servicio de administración de agendas médicas.
 */
export class AgendaService {
    /**
     * Lista agendas con filtros opcionales.
     * Incluye únicamente datos públicos del profesional; NUNCA datos de Usuario.
     */
    async listar(filtros: ListarAgendasFiltros = {}): Promise<Agenda[]> {
        const where: {
            profesionalId?: number
            activo?: boolean
            diaSemana?: DiaSemana
        } = {}

        if (filtros.profesionalId !== undefined) {
            where.profesionalId = validarEnteroPositivo(
                filtros.profesionalId,
                'profesionalId',
            )
        }

        if (filtros.activo !== undefined) {
            if (typeof filtros.activo !== 'boolean') {
                throw new AppError(400, 'El filtro activo debe ser booleano')
            }

            where.activo = filtros.activo
        }

        if (filtros.diaSemana !== undefined) {
            where.diaSemana = validarDiaSemana(filtros.diaSemana)
        }

        const filtro = filtroBusqueda(filtros.busqueda)
        const whereFinal: WhereOptions = filtro.where
            ? { [Op.and]: [where, filtro.where] }
            : where

        return Agenda.findAll({
            where: whereFinal,
            include: [incluirProfesional()],
            order: [['id', 'ASC']],
        })
    }

    /**
     * Devuelve la agenda o null si no existe.
     */
    async buscarPorId(id: number): Promise<Agenda | null> {
        return Agenda.findByPk(id, {
            include: [incluirProfesional()],
        })
    }

    /**
     * Lista las agendas de un profesional verificando que exista.
     *
     * El alcance de autorización se valida en el controller:
     * este servicio solo garantiza que filtra por el profesionalId recibido.
     */
    async listarPorProfesional(
        profesionalId: number,
        filtros: ListarAgendasPorProfesionalFiltros = {},
    ): Promise<Agenda[]> {
        const id = validarEnteroPositivo(profesionalId, 'profesionalId')
        const profesional = await Profesional.findByPk(id)

        if (!profesional) {
            throw new AppError(404, MENSAJES.PROFESIONAL_NO_ENCONTRADO)
        }

        const where: { profesionalId: number; activo?: boolean } = {
            profesionalId: id,
        }

        if (filtros.activo !== undefined) {
            if (typeof filtros.activo !== 'boolean') {
                throw new AppError(400, 'El filtro activo debe ser booleano')
            }

            where.activo = filtros.activo
        }

        return Agenda.findAll({
            where,
            include: [incluirProfesional()],
            order: [['id', 'ASC']],
        })
    }

    /**
     * Crea una agenda activa usando el valor por defecto del modelo.
     *
     * Orden de validación:
     * 1. profesionalId;
     * 2. horario y duración;
     * 3. existencia del profesional;
     * 4. superposición con otra agenda activa del mismo profesional y día.
     */
    async crear(datos: DatosAgenda): Promise<Agenda | null> {
        const profesionalId = validarEnteroPositivo(
            datos.profesionalId,
            'profesionalId',
        )

        // Se valida el horario antes de consultar la base, para fallar rápido ante datos inválidos.
        const horario = validarHorario(
            datos.diaSemana,
            datos.horaInicio,
            datos.horaFin,
            datos.duracionTurno,
        )
        const profesional = await Profesional.findByPk(profesionalId)

        if (!profesional) {
            throw new AppError(404, MENSAJES.PROFESIONAL_NO_ENCONTRADO)
        }

        await verificarSuperposicion(profesionalId, horario)

        // No se envía activo: Sequelize usa el default true del modelo
        const agenda = await Agenda.create({
            profesionalId,
            diaSemana: horario.diaSemana,
            horaInicio: horario.horaInicio,
            horaFin: horario.horaFin,
            duracionTurno: horario.duracionTurno,
        })

        return this.buscarPorId(agenda.id)
    }

    /**
     * Actualiza solo día, horaInicio, horaFin y duracionTurno.
     *
     * Si el cambio deja turnos futuros fuera de la nueva disponibilidad:
     * - sin opciones: lanza 409 y no modifica nada;
     * - con cancelarTurnosAfectados: cancela esos turnos y aplica el cambio.
     */
    async actualizar(
        id: number,
        datos: DatosActualizarAgenda,
        opciones: OpcionesActualizarAgenda = {},
    ): Promise<Agenda | null> {
        const agenda = await Agenda.findByPk(id)

        if (!agenda) {
            throw new AppError(404, MENSAJES.AGENDA_NO_ENCONTRADA)
        }

        // Se combinan los datos recibidos con los actuales para validar
        // el horario completo resultante, aunque la actualización sea parcial.
        const horaInicio =
            datos.horaInicio !== undefined
                ? datos.horaInicio
                : normalizarHoraPersistida(agenda.horaInicio, 'horaInicio')

        const horaFin =
            datos.horaFin !== undefined
                ? datos.horaFin
                : normalizarHoraPersistida(agenda.horaFin, 'horaFin')

        const horario = validarHorario(
            datos.diaSemana !== undefined ? datos.diaSemana : agenda.diaSemana,
            horaInicio,
            horaFin,
            datos.duracionTurno !== undefined
                ? datos.duracionTurno
                : agenda.duracionTurno,
        )

        const horarioActual = validarHorario(
            agenda.diaSemana,
            normalizarHoraPersistida(agenda.horaInicio, 'horaInicio'),
            normalizarHoraPersistida(agenda.horaFin, 'horaFin'),
            agenda.duracionTurno,
        )

        // Se comparan horas normalizadas para detectar cambios reales
        // y evitar consultas innecesarias a turnos y superposiciones.
        const cambiaHorario =
            horario.diaSemana !== horarioActual.diaSemana ||
            horario.horaInicio !== horarioActual.horaInicio ||
            horario.horaFin !== horarioActual.horaFin ||
            horario.duracionTurno !== horarioActual.duracionTurno

        if (cambiaHorario) {
            await verificarSuperposicion(
                agenda.profesionalId,
                horario,
                agenda.id,
            )

            const turnosFuturos = await obtenerTurnosFuturos(agenda.id)
            const turnosAfectados = turnosFuturos.filter(
                (turno) => !turnoDentroDeHorario(turno, horario),
            )

            if (turnosAfectados.length > 0) {
                if (opciones.cancelarTurnosAfectados === true) {
                    await cancelarTurnos(turnosAfectados)
                } else {
                    // Política por defecto: no dejar turnos confirmados
                    // fuera de la disponibilidad sin resolución explícita.
                    throw new AppError(
                        409,
                        `${MENSAJES.TURNOS_FUTUROS_AFECTADOS}. Cancelá o reprogramá esos turnos antes de continuar`,
                    )
                }
            }

            agenda.diaSemana = horario.diaSemana
            agenda.horaInicio = horario.horaInicio
            agenda.horaFin = horario.horaFin
            agenda.duracionTurno = horario.duracionTurno

            await agenda.save()
        }

        return this.buscarPorId(id)
    }

    /**
     * Desactiva una agenda. Es idempotente (se puede llamar varias veces sin efecto, por ejemplo, que ya esté desactivada).
     *
     * Si existen turnos futuros pendientes o confirmados:
     * - sin opciones: lanza 409;
     * - con cancelarTurnosFuturos: los cancela y luego desactiva la agenda.
     *
     * Una agenda inactiva no genera nuevos turnos porque el modelo Agenda
     * devuelve disponibilidad 0/false cuando activo es false.
     */
    async desactivar(
        id: number,
        opciones: OpcionesDesactivarAgenda = {},
    ): Promise<Agenda | null> {
        const agenda = await Agenda.findByPk(id)

        if (!agenda) {
            throw new AppError(404, MENSAJES.AGENDA_NO_ENCONTRADA)
        }

        // Si ya está inactiva no hace falta volver a guardarla.
        if (!agenda.activo) {
            return this.buscarPorId(id)
        }

        const turnosFuturos = await obtenerTurnosFuturos(agenda.id)

        if (turnosFuturos.length > 0) {
            if (opciones.cancelarTurnosFuturos === true) {
                await cancelarTurnos(turnosFuturos)
            } else {
                // Política por defecto: no desactivar una agenda
                // que todavía tiene turnos futuros sin resolver.
                throw new AppError(
                    409,
                    `${MENSAJES.TURNOS_FUTUROS_PENDIENTES}. Cancelá o reprogramá esos turnos antes de continuar`,
                )
            }
        }

        agenda.activo = false

        await agenda.save()

        return this.buscarPorId(id)
    }

    /**
     * Reactiva una agenda desactivada. Es idempotente: si ya está activa,
     * la devuelve sin guardar cambios.
     *
     * Antes de activarla verifica que no exista otra agenda activa del mismo
     * profesional, día y rango horario. De existir, lanza 409.
     *
     * Devuelve la agenda con el profesional asociado.
     */
    async activar(id: number): Promise<Agenda | null> {
        const agenda = await Agenda.findByPk(id)

        if (!agenda) {
            throw new AppError(404, MENSAJES.AGENDA_NO_ENCONTRADA)
        }

        if (agenda.activo) {
            return this.buscarPorId(id)
        }

        const horario = validarHorario(
            agenda.diaSemana,
            normalizarHoraPersistida(agenda.horaInicio, 'horaInicio'),
            normalizarHoraPersistida(agenda.horaFin, 'horaFin'),
            agenda.duracionTurno,
        )

        await verificarSuperposicion(agenda.profesionalId, horario, agenda.id)

        agenda.activo = true
        await agenda.save()

        return this.buscarPorId(id)
    }
}

export const agendaService = new AgendaService()
