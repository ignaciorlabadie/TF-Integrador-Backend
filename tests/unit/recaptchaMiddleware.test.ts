import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextFunction, Request, Response } from 'express'
import { verificarRecaptcha } from '../../src/middlewares/recaptchaMiddleware.js'
import { AppError } from '../../src/errors/AppError.js'

function crearMocks(body: Record<string, unknown>) {
    const req = { body, ip: '127.0.0.1' } as unknown as Request
    const res = {} as Response
    const next = vi.fn() as NextFunction

    return { req, res, next }
}

function respuestaGoogle(datos: unknown, ok = true) {
    return {
        ok,
        status: ok ? 200 : 500,
        json: vi.fn().mockResolvedValue(datos),
    }
}

describe('verificarRecaptcha', () => {
    let fetchMock: ReturnType<typeof vi.fn>

    beforeEach(() => {
        vi.stubEnv('RECAPTCHA_HABILITADO', 'true')
        vi.stubEnv('RECAPTCHA_SECRET_KEY', 'secreto-de-prueba')
        fetchMock = vi.fn()
        vi.stubGlobal('fetch', fetchMock)
        vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    afterEach(() => {
        vi.unstubAllEnvs()
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
    })

    it('no consulta a Google cuando está deshabilitado', async () => {
        vi.stubEnv('RECAPTCHA_HABILITADO', 'false')
        const { req, res, next } = crearMocks({
            email: 'a@b.com',
            recaptchaToken: 'x',
        })

        await verificarRecaptcha(req, res, next)

        expect(next).toHaveBeenCalledOnce()
        expect(fetchMock).not.toHaveBeenCalled()
        expect(req.body).toEqual({ email: 'a@b.com' })
    })

    it('responde 400 si falta el token', async () => {
        const { req, res, next } = crearMocks({ email: 'a@b.com' })

        await expect(verificarRecaptcha(req, res, next)).rejects.toMatchObject({
            statusCode: 400,
            message: 'Completá el reCAPTCHA',
        })
        expect(next).not.toHaveBeenCalled()
    })

    it('responde 400 si Google rechaza el token', async () => {
        fetchMock.mockResolvedValue(
            respuestaGoogle({
                success: false,
                'error-codes': ['invalid-input-response'],
            }),
        )
        const { req, res, next } = crearMocks({ recaptchaToken: 'malo' })

        await expect(verificarRecaptcha(req, res, next)).rejects.toMatchObject({
            statusCode: 400,
            message: 'reCAPTCHA inválido, intentá nuevamente',
        })
        expect(next).not.toHaveBeenCalled()
    })

    it('llama a next y quita el token cuando Google lo valida', async () => {
        fetchMock.mockResolvedValue(respuestaGoogle({ success: true }))
        const { req, res, next } = crearMocks({
            email: 'a@b.com',
            recaptchaToken: 'bueno',
        })

        await verificarRecaptcha(req, res, next)

        expect(next).toHaveBeenCalledOnce()
        expect(req.body).toEqual({ email: 'a@b.com' })

        const [url, opciones] = fetchMock.mock.calls[0]
        expect(url).toBe('https://www.google.com/recaptcha/api/siteverify')
        const parametros = new URLSearchParams(opciones.body)
        expect(parametros.get('secret')).toBe('secreto-de-prueba')
        expect(parametros.get('response')).toBe('bueno')
        expect(parametros.get('remoteip')).toBe('127.0.0.1')
    })

    it('responde 503 si no se puede contactar a Google', async () => {
        fetchMock.mockRejectedValue(new Error('sin red'))
        const { req, res, next } = crearMocks({ recaptchaToken: 'x' })

        const error = await verificarRecaptcha(req, res, next).catch((e) => e)

        expect(error).toBeInstanceOf(AppError)
        expect(error).toMatchObject({ statusCode: 503 })
    })

    it('responde 500 si falta RECAPTCHA_SECRET_KEY', async () => {
        vi.stubEnv('RECAPTCHA_SECRET_KEY', '')
        const { req, res, next } = crearMocks({ recaptchaToken: 'x' })

        await expect(verificarRecaptcha(req, res, next)).rejects.toMatchObject({
            statusCode: 500,
        })
        expect(fetchMock).not.toHaveBeenCalled()
    })
})
