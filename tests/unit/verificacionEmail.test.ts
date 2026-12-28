import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../src/models/index.js', async () => {
    const mocks = await import('../helpers/mocksModelos.js')

    return mocks.modelosMock()
})

vi.mock('../../src/config/database.js', async () => {
    const mocks = await import('../helpers/mocksModelos.js')

    return { default: mocks.databaseMock() }
})

vi.mock('../../src/services/emailService.js', () => ({
    enviarEmailRecuperacion: vi.fn(),
}))

import { Usuario } from '../../src/models/index.js'

import { verificarEmail } from '../../src/services/authService.js'
import { MENSAJES } from '../../src/errors/mensajes.js'
import { hashearToken } from '../../src/utils/tokens.js'

function usuarioSinVerificar(extra: Record<string, unknown> = {}) {
    return {
        id: 1,
        email: 'usuario@example.com',
        rol: 'PACIENTE',
        activo: true,
        emailVerificado: false,
        verificacionEmailTokenHash: hashearToken('token-valido'),
        verificacionEmailExpiresAt: new Date(Date.now() + 60_000),
        save: vi.fn().mockResolvedValue(undefined),
        ...extra,
    }
}

beforeEach(() => {
    vi.clearAllMocks()
})

describe('verificarEmail', () => {
    it('debe marcar el email como verificado y limpiar el token', async () => {
        const usuario = usuarioSinVerificar()
        vi.mocked(Usuario.findOne).mockResolvedValue(usuario as never)

        await verificarEmail('token-valido')

        expect(Usuario.findOne).toHaveBeenCalledWith({
            where: { verificacionEmailTokenHash: hashearToken('token-valido') },
        })
        expect(usuario.emailVerificado).toBe(true)
        expect(usuario.verificacionEmailTokenHash).toBeNull()
        expect(usuario.verificacionEmailExpiresAt).toBeNull()
        expect(usuario.save).toHaveBeenCalled()
    })

    it('debe rechazar un token inexistente o ya usado', async () => {
        vi.mocked(Usuario.findOne).mockResolvedValue(null)

        await expect(verificarEmail('token-invalido')).rejects.toMatchObject({
            statusCode: 400,
            message: MENSAJES.TOKEN_VERIFICACION_INVALIDO,
        })
    })

    it('debe rechazar un token expirado sin modificar el usuario', async () => {
        const usuario = usuarioSinVerificar({
            verificacionEmailExpiresAt: new Date(Date.now() - 1000),
        })
        vi.mocked(Usuario.findOne).mockResolvedValue(usuario as never)

        await expect(verificarEmail('token-valido')).rejects.toMatchObject({
            statusCode: 400,
            message: MENSAJES.TOKEN_VERIFICACION_INVALIDO,
        })

        expect(usuario.emailVerificado).toBe(false)
        expect(usuario.save).not.toHaveBeenCalled()
    })
})
