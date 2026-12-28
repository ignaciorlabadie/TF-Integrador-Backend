import { createHash, randomBytes } from 'node:crypto'

const TTL_VERIFICACION_EMAIL_POR_DEFECTO = 48

export function hashearToken(token: string): string {
    return createHash('sha256').update(token).digest('hex')
}

export function generarTokenReseteo(): { token: string; hash: string } {
    const token = randomBytes(32).toString('hex')

    return { token, hash: hashearToken(token) }
}

export function obtenerTtlVerificacionEmailHoras(): number {
    const configurado = Number(process.env.VERIFICACION_EMAIL_TTL_HORAS)

    if (!Number.isInteger(configurado) || configurado <= 0) {
        return TTL_VERIFICACION_EMAIL_POR_DEFECTO
    }

    return configurado
}
