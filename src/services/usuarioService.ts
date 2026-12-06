import type { Transaction } from 'sequelize'

import Usuario from '../models/Usuario.js'
import { ATRIBUTOS_USUARIO_PUBLICOS } from '../models/atributosUsuario.js'
import type { CrearUsuario } from '../types/CrearUsuario.js'
import type { ActualizarUsuario } from '../types/ActualizarUsuario.js'
import { AppError } from '../errors/AppError.js'
import { MENSAJES } from '../errors/mensajes.js'
import { hashPassword } from '../utils/passwords.js'
import { normalizarEmail } from '../utils/validacion.js'
import { esDuplicadoDe } from '../utils/erroresDb.js'
import {
    generarTokenReseteo,
    obtenerTtlVerificacionEmailHoras,
} from '../utils/tokens.js'
import { enviarEmailBienvenida } from './emailService.js'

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

export class UsuarioService {
    async listar() {
        return Usuario.findAll({
            ...atributosUsuario,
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
        const { token, hash } = generarTokenReseteo()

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
                    verificacionEmailTokenHash: hash,
                    verificacionEmailExpiresAt: new Date(
                        Date.now() +
                            obtenerTtlVerificacionEmailHoras() * 60 * 60 * 1000,
                    ),
                },
                opcionesTransaccion(opciones.transaction),
            )

            return { usuario, tokenVerificacion: token }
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

    async actualizar(id: number, datos: ActualizarUsuario) {
        const usuario = await Usuario.findByPk(id)

        if (!usuario) {
            throw new AppError(404, 'Usuario no encontrado')
        }

        if (datos.email !== undefined) {
            const email = normalizarEmail(datos.email)

            const usuarioExistente = await Usuario.findOne({
                where: { email },
            })

            if (usuarioExistente && usuarioExistente.id !== id) {
                throw new AppError(409, MENSAJES.EMAIL_YA_REGISTRADO)
            }

            usuario.email = email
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

        return Usuario.findByPk(id, {
            ...atributosUsuario,
        })
    }

    async desactivar(id: number) {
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
