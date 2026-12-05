import { AppError } from '../errors/AppError.js'

const RECAPTCHA_URL = 'https://www.google.com/recaptcha/api/siteverify'

type RespuestaRecaptcha = {
    success: boolean
    'error-codes'?: string[]
}

export async function verificarTokenRecaptcha(
    token: string,
    ip?: string,
): Promise<boolean> {
    const secreto = process.env.RECAPTCHA_SECRET_KEY

    if (!secreto) {
        throw new AppError(500, 'RECAPTCHA_SECRET_KEY no está configurado')
    }

    const parametros = new URLSearchParams({ secret: secreto, response: token })

    if (ip) {
        parametros.append('remoteip', ip)
    }

    let datos: RespuestaRecaptcha

    try {
        const respuesta = await fetch(RECAPTCHA_URL, {
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            body: parametros.toString(),
        })

        if (!respuesta.ok) {
            throw new Error(`Google respondió ${respuesta.status}`)
        }

        datos = (await respuesta.json()) as RespuestaRecaptcha
    } catch (error) {
        console.error('No se pudo verificar el reCAPTCHA:', error)
        throw new AppError(503, 'No se pudo verificar el reCAPTCHA')
    }

    return datos.success === true
}
