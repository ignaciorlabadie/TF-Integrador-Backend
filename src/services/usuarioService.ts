import { Op, cast, col, where } from 'sequelize'
import type { Transaction, WhereOptions } from 'sequelize'

import { Usuario } from '../models/index.js'
import { ATRIBUTOS_USUARIO_PUBLICOS } from '../models/atributosUsuario.js'
import type { CrearUsuario } from '../types/CrearUsuario.js'
import type { ActualizarUsuario } from '../types/ActualizarUsuario.js'
import { AppError } from '../errors/AppError.js'
import { MENSAJES } from '../errors/mensajes.js'
import { hashPassword, verificarPassword } from '../utils/passwords.js'
import { normalizarEmail } from '../utils/validacion.js'
import { esDuplicadoDe } from '../utils/erroresDb.js'
import { esNumeroEntero, patronContiene } from '../utils/busqueda.js'
import {
    generarTokenReseteo,
    obtenerTtlVerificacionEmailHoras,
} from '../utils/tokens.js'
import {
    enviarEmailBienvenida,
    enviarEmailVerificacion,
} from './emailService.js'

const atributosUsuario = {
    attributes: ATRIBUTOS_USUARIO_PUBLICOS,
}

function opcionesTransaccion(transaction?: Transaction): {
    transaction?: Transaction
} {
    if (!transaction) {
        return {}
    }

    return { transaction }
}

function filtroBusqueda(busqueda?: string): { where?: WhereOptions } {
    if (!busqueda) {
        return {}
    }

    const patron = { [Op.iLike]: patronContiene(busqueda) }
    const condiciones: WhereOptions[] = [
        { email: patron },
        // rol es un ENUM: hay que castearlo a texto para usar ILIKE
        where(cast(col('rol'), 'TEXT'), patron),
    ]

    const termino = busqueda.toLowerCase()

    if (termino === 'activo') {
        condiciones.push({ activo: true })
    } else if (termino === 'inactivo') {
        condiciones.push({ activo: false })
    }

    if (esNumeroEntero(busqueda)) {
        condiciones.push({ id: Number(busqueda) })
    }

    return { where: { [Op.or]: condiciones } }
}

/** Token y vencimiento para confirmar un email (cuenta nueva o email cambiado). */
function nuevaVerificacionEmail() {
    const { token, hash } = generarTokenReseteo()

    return {
        token,
        hash,
        expiresAt: new Date(
            Date.now() + obtenerTtlVerificacionEmailHoras() * 60 * 60 * 1000,
        ),
    }
}

/**
 * Nadie puede desactivar su propia cuenta. Como solo un ADMIN activo puede
 * desactivar cuentas (verificarToken rechaza las inactivas), esto también
 * garantiza que siempre quede al menos un ADMIN activo.
 */
function validarNoEsAutodesactivacion(id: number, actorId?: number) {
    if (actorId !== undefined && id === actorId) {
        throw new AppError(409, MENSAJES.NO_PUEDE_DESACTIVARSE)
    }
}

export class UsuarioService {
    async listar(busqueda?: string) {
        return Usuario.findAll({
            ...atributosUsuario,
            ...filtroBusqueda(busqueda),
            order: [['id', 'ASC']],
        })
    }

    async buscarPorId(id: number) {
        return Usuario.findByPk(id, {
            ...atributosUsuario,
        })
    }

    async buscarPorEmail(email: string) {
        const usuarioMail = normalizarEmail(email)

        return Usuario.findOne({
            where: { email: usuarioMail },
            ...atributosUsuario,
        })
    }

    async crearCuenta(
        datos: CrearUsuario,
        opciones: { transaction?: Transaction } = {},
    ) {
        const email = normalizarEmail(datos.email)

        const usuarioExistente = await Usuario.findOne({
            where: { email },
            ...opcionesTransaccion(opciones.transaction),
        })

        if (usuarioExistente) {
            throw new AppError(409, MENSAJES.EMAIL_YA_REGISTRADO)
        }

        const passwordHasheada = await hashPassword(datos.password)

        // Toda cuenta nueva arranca sin verificar: el link del email de
        // bienvenida la habilita para iniciar sesión.
        const verificacion = nuevaVerificacionEmail()

        try {
            const usuario = await Usuario.create(
                {
                    email,
                    password: passwordHasheada,
                    rol: datos.rol,
                    ...(datos.activo !== undefined
                        ? { activo: datos.activo }
                        : {}),
                    emailVerificado: false,
                    verificacionEmailTokenHash: verificacion.hash,
                    verificacionEmailExpiresAt: verificacion.expiresAt,
                },
                opcionesTransaccion(opciones.transaction),
            )

            return { usuario, tokenVerificacion: verificacion.token }
        } catch (error) {
            if (esDuplicadoDe(error, 'email')) {
                throw new AppError(409, MENSAJES.EMAIL_YA_REGISTRADO)
            }

            throw error
        }
    }

    async crear(datos: CrearUsuario) {
        const { usuario, tokenVerificacion } = await this.crearCuenta({
            email: datos.email,
            password: datos.password,
            rol: datos.rol,
            ...(datos.activo !== undefined ? { activo: datos.activo } : {}),
        })

        // Se envía aunque la cuenta se cree inactiva: la verificación del
        // email es necesaria igual para iniciar sesión cuando se reactive.
        enviarEmailBienvenida(usuario.email, tokenVerificacion).catch(
            (error) => {
                console.error('No se pudo enviar el email de bienvenida', error)
            },
        )

        return {
            id: usuario.id,
            email: usuario.email,
            rol: usuario.rol,
            activo: usuario.activo,
        }
    }

    /**
     * @param actorId usuario que hace el cambio (el del token), para impedir
     *   que se desactive a sí mismo.
     */
    async actualizar(id: number, datos: ActualizarUsuario, actorId?: number) {
        if (datos.activo === false) {
            validarNoEsAutodesactivacion(id, actorId)
        }

        const usuario = await Usuario.findByPk(id)

        if (!usuario) {
            throw new AppError(404, 'Usuario no encontrado')
        }

        if (
            datos.passwordActual !== undefined &&
            !(await verificarPassword(datos.passwordActual, usuario.password))
        ) {
            throw new AppError(400, MENSAJES.PASSWORD_ACTUAL_INCORRECTA)
        }

        let tokenVerificacion: string | undefined

        if (datos.email !== undefined) {
            const email = normalizarEmail(datos.email)

            const usuarioExistente = await Usuario.findOne({
                where: { email },
            })

            if (usuarioExistente && usuarioExistente.id !== id) {
                throw new AppError(409, MENSAJES.EMAIL_YA_REGISTRADO)
            }

            // Un email nuevo hay que confirmarlo igual que en el alta: hasta
            // entonces la cuenta no puede iniciar sesión.
            if (email !== usuario.email) {
                const verificacion = nuevaVerificacionEmail()

                usuario.email = email
                usuario.emailVerificado = false
                usuario.verificacionEmailTokenHash = verificacion.hash
                usuario.verificacionEmailExpiresAt = verificacion.expiresAt
                tokenVerificacion = verificacion.token
            }
        }

        if (datos.activo !== undefined) {
            usuario.activo = datos.activo
        }

        if (datos.password !== undefined) {
            usuario.password = await hashPassword(datos.password)
        }

        try {
            await usuario.save()
        } catch (error) {
            if (esDuplicadoDe(error, 'email')) {
                throw new AppError(409, MENSAJES.EMAIL_YA_REGISTRADO)
            }

            throw error
        }

        if (tokenVerificacion !== undefined) {
            enviarEmailVerificacion(usuario.email, tokenVerificacion).catch(
                (error) => {
                    console.error(
                        'No se pudo enviar el email de verificación',
                        error,
                    )
                },
            )
        }

        return Usuario.findByPk(id, {
            ...atributosUsuario,
        })
    }

    async desactivar(id: number, actorId?: number) {
        validarNoEsAutodesactivacion(id, actorId)

        // El usuario no se elimina, cambia el campo 'activo' a false.
        const usuario = await Usuario.findByPk(id)

        if (!usuario) {
            throw new AppError(404, 'Usuario no encontrado')
        }

        if (!usuario.activo) {
            throw new AppError(409, 'El usuario ya está desactivado')
        }

        usuario.activo = false

        await usuario.save()

        return Usuario.findByPk(id, {
            ...atributosUsuario,
        })
    }

    async reactivar(id: number) {
        const usuario = await Usuario.findByPk(id)

        if (!usuario) {
            throw new AppError(404, 'Usuario no encontrado')
        }

        if (usuario.activo) {
            throw new AppError(409, 'El usuario ya está activo')
        }

        usuario.activo = true

        await usuario.save()

        return Usuario.findByPk(id, {
            ...atributosUsuario,
        })
    }
}

export const usuarioService = new UsuarioService()
