import { Op } from 'sequelize'
import type { WhereOptions } from 'sequelize'

import { Estudio, Paciente, Turno, Usuario } from '../models/index.js'
import { ATRIBUTOS_USUARIO_PUBLICOS } from '../models/atributosUsuario.js'
import sequelize from '../config/database.js'
import { usuarioService } from './usuarioService.js'
import { enviarEmailBienvenida } from './emailService.js'
import type { CrearPaciente } from '../types/CrearPaciente.js'
import type { ActualizarPaciente } from '../types/ActualizarPaciente.js'
import { AppError } from '../errors/AppError.js'
import { MENSAJES } from '../errors/mensajes.js'
import { normalizarEmail } from '../utils/validacion.js'
import { esDuplicadoDe } from '../utils/erroresDb.js'
import { esNumeroEntero, patronContiene } from '../utils/busqueda.js'

const atributosUsuario = {
    attributes: ATRIBUTOS_USUARIO_PUBLICOS,
}

function filtroBusqueda(busqueda?: string): { where?: WhereOptions } {
    if (!busqueda) {
        return {}
    }

    const patron = { [Op.iLike]: patronContiene(busqueda) }
    const condiciones: WhereOptions[] = [
        { nombre: patron },
        { apellido: patron },
        { dni: patron },
        { telefono: patron },
        { '$usuario.email$': patron },
    ]

    if (esNumeroEntero(busqueda)) {
        condiciones.push({ id: Number(busqueda) })
    }

    return { where: { [Op.or]: condiciones } }
}

export class PacienteService {
    async listar(busqueda?: string) {
        return Paciente.findAll({
            ...filtroBusqueda(busqueda),
            include: [
                {
                    model: Usuario,
                    as: 'usuario',
                    ...atributosUsuario,
                },
            ],
            order: [['id', 'ASC']],
        })
    }

    async buscarPorId(id: number) {
        return Paciente.findByPk(id, {
            include: [
                {
                    model: Usuario,
                    as: 'usuario',
                    ...atributosUsuario,
                },
            ],
        })
    }

    async buscarPorUsuarioId(usuarioId: number) {
        return Paciente.findOne({
            where: { usuarioId },
            include: [
                {
                    model: Usuario,
                    as: 'usuario',
                    ...atributosUsuario,
                },
            ],
        })
    }

    async crear(datos: CrearPaciente) {
        const email = normalizarEmail(datos.email)

        const { paciente, tokenVerificacion } = await sequelize.transaction(
            async (transaction) => {
                const pacienteExistente = await Paciente.findOne({
                    where: { dni: datos.dni },
                    transaction,
                })

                if (pacienteExistente) {
                    throw new AppError(409, MENSAJES.DNI_YA_REGISTRADO)
                }

                const { usuario, tokenVerificacion } =
                    await usuarioService.crearCuenta(
                        {
                            email,
                            password: datos.password,
                            rol: 'PACIENTE',
                        },
                        { transaction },
                    )

                try {
                    const paciente = await Paciente.create(
                        {
                            usuarioId: usuario.id,
                            nombre: datos.nombre,
                            apellido: datos.apellido,
                            dni: datos.dni,
                            telefono: datos.telefono,
                            fechaNacimiento: datos.fechaNacimiento,
                            direccion: datos.direccion,
                        },
                        { transaction },
                    )

                    return { paciente, tokenVerificacion }
                } catch (error) {
                    if (esDuplicadoDe(error, 'dni')) {
                        throw new AppError(409, MENSAJES.DNI_YA_REGISTRADO)
                    }

                    throw error
                }
            },
        )

        enviarEmailBienvenida(email, tokenVerificacion, datos.nombre).catch(
            (error) => {
                console.error('No se pudo enviar el email de bienvenida', error)
            },
        )

        return Paciente.findByPk(paciente.id, {
            include: [
                {
                    model: Usuario,
                    as: 'usuario',
                    ...atributosUsuario,
                },
            ],
        })
    }

    async actualizar(id: number, datos: ActualizarPaciente) {
        const paciente = await Paciente.findByPk(id)

        if (!paciente) {
            throw new AppError(404, 'Paciente no encontrado')
        }

        if (datos.dni !== undefined && datos.dni !== paciente.dni) {
            const pacienteExistente = await Paciente.findOne({
                where: { dni: datos.dni },
            })

            if (pacienteExistente && pacienteExistente.id !== id) {
                throw new AppError(409, MENSAJES.DNI_YA_REGISTRADO)
            }

            paciente.dni = datos.dni
        }

        if (datos.nombre !== undefined) {
            paciente.nombre = datos.nombre
        }

        if (datos.apellido !== undefined) {
            paciente.apellido = datos.apellido
        }

        if (datos.telefono !== undefined) {
            paciente.telefono = datos.telefono
        }

        if (datos.fechaNacimiento !== undefined) {
            paciente.fechaNacimiento = datos.fechaNacimiento
        }

        if (datos.direccion !== undefined) {
            paciente.direccion = datos.direccion
        }

        await paciente.save()

        return Paciente.findByPk(id, {
            include: [
                {
                    model: Usuario,
                    as: 'usuario',
                    ...atributosUsuario,
                },
            ],
        })
    }

    /**
     * Baja lógica: desactiva la cuenta del paciente y conserva su historial
     * (turnos, estudios). Es la alternativa a eliminar cuando hay historial.
     */
    async desactivar(id: number) {
        const paciente = await Paciente.findByPk(id)

        if (!paciente) {
            throw new AppError(404, MENSAJES.PACIENTE_NO_ENCONTRADO)
        }

        await usuarioService.desactivar(paciente.usuarioId)

        return this.buscarPorId(id)
    }

    async reactivar(id: number) {
        const paciente = await Paciente.findByPk(id)

        if (!paciente) {
            throw new AppError(404, MENSAJES.PACIENTE_NO_ENCONTRADO)
        }

        await usuarioService.reactivar(paciente.usuarioId)

        return this.buscarPorId(id)
    }

    async eliminar(id: number) {
        const paciente = await Paciente.findByPk(id)

        if (!paciente) {
            throw new AppError(404, 'Paciente no encontrado')
        }

        const [cantidadTurnos, cantidadEstudios] = await Promise.all([
            Turno.count({ where: { pacienteId: id } }),
            Estudio.count({ where: { pacienteId: id } }),
        ])

        if (cantidadTurnos > 0 || cantidadEstudios > 0) {
            throw new AppError(409, MENSAJES.PACIENTE_CON_HISTORIAL)
        }

        const usuarioId = paciente.usuarioId

        await sequelize.transaction(async (transaction) => {
            await paciente.destroy({ transaction })
            await Usuario.destroy({ where: { id: usuarioId }, transaction })
        })
    }
}

export const pacienteService = new PacienteService()
