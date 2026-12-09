import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'

vi.mock('../../src/models/index.js', async () => {
    const mocks = await import('../helpers/mocksModelos.js')

    return mocks.modelosMock()
})

vi.mock('../../src/config/database.js', async () => {
    const mocks = await import('../helpers/mocksModelos.js')

    return { default: mocks.databaseMock() }
})

import { verificarToken } from '../../src/middlewares/authMiddleware.js'
import { AppError } from '../../src/errors/AppError.js'
import { MENSAJES } from '../../src/errors/mensajes.js'
import { simularCuentaActiva, usuarioModel } from '../helpers/mocksModelos.js'

const JWT_SECRET = 'secreto-de-prueba'

function crearMocks(authorization?: string) {
    const req = {
        headers: {
            authorization,
        },
    } as Request

    const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn().mockReturnThis(),
    } as unknown as Response

    const next = vi.fn() as NextFunction

    return { req, res, next }
}

async function capturarError(fn: () => Promise<unknown>): Promise<unknown> {
    try {
        await fn()
    } catch (error) {
        return error
    }

    return undefined
}

describe('verificarToken', () => {
    beforeEach(() => {
        vi.resetAllMocks()
        simularCuentaActiva()
        vi.stubEnv('JWT_SECRET', JWT_SECRET)
    })

    afterEach(() => {
        vi.unstubAllEnvs()
    })

    it('debe lanzar 401 si falta el token', async () => {
        const { req, res, next } = crearMocks()

        const error = await capturarError(() => verificarToken(req, res, next))

        expect(error).toBeInstanceOf(AppError)
        expect(error).toMatchObject({
            statusCode: 401,
            message: 'Token de autorización requerido',
        })
        expect(next).not.toHaveBeenCalled()
    })

    it('debe lanzar 401 si el token es inválido', async () => {
        const { req, res, next } = crearMocks('Bearer token-invalido')

        const error = await capturarError(() => verificarToken(req, res, next))

        expect(error).toBeInstanceOf(AppError)
        expect(error).toMatchObject({
            statusCode: 401,
            message: 'Token inválido o expirado',
        })
        expect(next).not.toHaveBeenCalled()
    })

    it('debe lanzar 401 si el token expiró', async () => {
        const token = jwt.sign(
            { id: 1, email: 'paciente@test.com', rol: 'PACIENTE' },
            JWT_SECRET,
            { expiresIn: -1 },
        )

        const { req, res, next } = crearMocks(`Bearer ${token}`)

        const error = await capturarError(() => verificarToken(req, res, next))

        expect(error).toBeInstanceOf(AppError)
        expect(error).toMatchObject({
            statusCode: 401,
            message: 'Token inválido o expirado',
        })
        expect(next).not.toHaveBeenCalled()
    })

    it('debe lanzar 500 si falta JWT_SECRET', async () => {
        vi.stubEnv('JWT_SECRET', '')

        const { req, res, next } = crearMocks('Bearer cualquier-token')

        const error = await capturarError(() => verificarToken(req, res, next))

        expect(error).toBeInstanceOf(AppError)
        expect(error).toMatchObject({
            statusCode: 500,
            message: 'JWT_SECRET no está configurado',
        })
        expect(next).not.toHaveBeenCalled()
    })

    it('debe lanzar 401 si el token tiene datos inválidos', async () => {
        const token = jwt.sign(
            {
                id: 'no-es-un-numero',
                email: 'paciente@test.com',
                rol: 'PACIENTE',
            },
            JWT_SECRET,
        )

        const { req, res, next } = crearMocks(`Bearer ${token}`)

        const error = await capturarError(() => verificarToken(req, res, next))

        expect(error).toBeInstanceOf(AppError)
        expect(error).toMatchObject({
            statusCode: 401,
            message: 'Token de autenticación inválido',
        })
        expect(next).not.toHaveBeenCalled()
    })

    it('debe lanzar 401 si el token está vacío', async () => {
        const { req, res, next } = crearMocks('Bearer ')

        const error = await capturarError(() => verificarToken(req, res, next))

        expect(error).toBeInstanceOf(AppError)
        expect(error).toMatchObject({
            statusCode: 401,
            message: 'Token de autenticación inválido',
        })
        expect(next).not.toHaveBeenCalled()
    })

    it('debe lanzar 401 si el esquema no es Bearer', async () => {
        const { req, res, next } = crearMocks('Basic token')

        const error = await capturarError(() => verificarToken(req, res, next))

        expect(error).toBeInstanceOf(AppError)
        expect(error).toMatchObject({
            statusCode: 401,
            message: 'Token de autorización requerido',
        })
        expect(next).not.toHaveBeenCalled()
    })

    it('debe validar el token y agregar el usuario a la request', async () => {
        const token = jwt.sign(
            { id: 1, email: 'paciente@test.com', rol: 'PACIENTE' },
            JWT_SECRET,
        )

        const { req, res, next } = crearMocks(`Bearer ${token}`)

        await verificarToken(req, res, next)

        expect(usuarioModel.count).toHaveBeenCalledWith({
            where: { id: 1, activo: true },
        })
        expect(req.usuario).toEqual({
            id: 1,
            email: 'paciente@test.com',
            rol: 'PACIENTE',
        })
        expect(next).toHaveBeenCalledOnce()
        expect(res.status).not.toHaveBeenCalled()
    })

    it('debe lanzar 401 si la cuenta está desactivada o ya no existe', async () => {
        usuarioModel.count.mockResolvedValue(0)

        const token = jwt.sign(
            { id: 1, email: 'paciente@test.com', rol: 'PACIENTE' },
            JWT_SECRET,
        )

        const { req, res, next } = crearMocks(`Bearer ${token}`)

        const error = await capturarError(() => verificarToken(req, res, next))

        expect(error).toBeInstanceOf(AppError)
        expect(error).toMatchObject({
            statusCode: 401,
            message: MENSAJES.CUENTA_INACTIVA,
        })
        expect(req.usuario).toBeUndefined()
        expect(next).not.toHaveBeenCalled()
    })

    it('no debe consultar la base si el token es inválido', async () => {
        const { req, res, next } = crearMocks('Bearer token-invalido')

        await capturarError(() => verificarToken(req, res, next))

        expect(usuarioModel.count).not.toHaveBeenCalled()
    })
})
