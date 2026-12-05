import type { NextFunction, Request, Response } from 'express'

import { AppError } from '../errors/AppError.js'
import { verificarTokenRecaptcha } from '../services/recaptchaService.js'

/**
 * Valida el token de Google reCAPTCHA v2 enviado en `req.body.recaptchaToken`.
 * Se desactiva con RECAPTCHA_HABILITADO=false (tests y e2e).
 */
export async function verificarRecaptcha(
    req: Request,
    _res: Response,
    next: NextFunction,
) {
    if (process.env.RECAPTCHA_HABILITADO === 'false') {
        if (req.body && typeof req.body === 'object') {
            delete req.body.recaptchaToken
        }

        return next()
    }

    const token: unknown = req.body?.recaptchaToken

    if (typeof token !== 'string' || !token.trim()) {
        throw new AppError(400, 'Completá el reCAPTCHA')
    }

    const valido = await verificarTokenRecaptcha(token, req.ip)

    if (!valido) {
        throw new AppError(400, 'reCAPTCHA inválido, intentá nuevamente')
    }

    delete req.body.recaptchaToken

    return next()
}
