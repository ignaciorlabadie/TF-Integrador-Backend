import type { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'

import { Usuario } from '../models/index.js'
import { AppError } from '../errors/AppError.js'
import { MENSAJES } from '../errors/mensajes.js'
import { ROLES, type Rol } from '../types/Rol.js'

interface DatosToken {
    id: number
    email: string
    rol: Rol
}

declare module 'express-serve-static-core' {
    interface Request {
        usuario?: DatosToken
    }
}

function leerDatosToken(req: Request): DatosToken {
    const authorization = req.headers.authorization

    if (!authorization || !authorization.startsWith('Bearer ')) {
        throw new AppError(401, 'Token de autorización requerido')
    }

    const token = authorization.split(' ')[1]

    if (!token) {
        throw new AppError(401, 'Token de autenticación inválido')
    }

    const jwtSecret = process.env.JWT_SECRET

    if (!jwtSecret) {
        throw new AppError(500, 'JWT_SECRET no está configurado')
    }

    try {
        const datos = jwt.verify(token, jwtSecret)

        if (
            typeof datos === 'string' ||
            typeof datos.id !== 'number' ||
            typeof datos.email !== 'string' ||
            !ROLES.includes(datos.rol)
        ) {
            throw new AppError(401, 'Token de autenticación inválido')
        }

        return {
            id: datos.id,
            email: datos.email,
            rol: datos.rol as DatosToken['rol'],
        }
    } catch (error) {
        if (error instanceof AppError) {
            throw error
        }

        throw new AppError(401, 'Token inválido o expirado')
    }
}

export async function verificarToken(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    const datos = leerDatosToken(req)

    // El JWT sigue siendo válido aunque la cuenta se haya desactivado o
    // eliminado después del login: se confirma contra la base en cada request.
    const cuentaActiva = await Usuario.count({
        where: { id: datos.id, activo: true },
    })

    if (!cuentaActiva) {
        throw new AppError(401, MENSAJES.CUENTA_INACTIVA)
    }

    req.usuario = datos

    return next()
}
