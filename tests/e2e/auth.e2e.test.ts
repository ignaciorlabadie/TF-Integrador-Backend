import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'

import app from '../../src/app.js'
import { Usuario } from '../../src/models/index.js'
import { enviarEmailBienvenida } from '../../src/services/emailService.js'
import { MENSAJES } from '../../src/errors/mensajes.js'
import { EMAIL_ADMIN, PASSWORD_ADMIN, usarBase } from './helpers/db.js'
import { authorization, datosPaciente, login } from './helpers/fixtures.js'

usarBase()

describe('Verificación de email al registrarse', () => {
    it('bloquea el login hasta confirmar el email con el token recibido', async () => {
        vi.mocked(enviarEmailBienvenida).mockClear()
        const datos = datosPaciente({ email: 'verificar-e2e@tfi.local.com' })

        const alta = await request(app).post('/api/pacientes').send(datos)
        expect(alta.status).toBe(201)
        expect(alta.body.usuario.emailVerificado).toBe(false)

        const loginSinVerificar = await login('verificar-e2e@tfi.local.com')
        expect(loginSinVerificar.status).toBe(403)
        expect(loginSinVerificar.body.mensaje).toBe(
            MENSAJES.EMAIL_NO_VERIFICADO,
        )

        expect(enviarEmailBienvenida).toHaveBeenCalledTimes(1)
        const token = vi.mocked(enviarEmailBienvenida).mock.calls[0]![1]

        const verificacion = await request(app)
            .post('/api/auth/verificar-email')
            .send({ token })
        expect(verificacion.status).toBe(200)

        const loginVerificado = await login('verificar-e2e@tfi.local.com')
        expect(loginVerificado.status).toBe(200)

        const reuso = await request(app)
            .post('/api/auth/verificar-email')
            .send({ token })
        expect(reuso.status).toBe(400)
        expect(reuso.body.mensaje).toBe(MENSAJES.TOKEN_VERIFICACION_INVALIDO)
    })

    it('no expone el hash ni el vencimiento del token de verificación', async () => {
        const datos = datosPaciente({ email: 'sensibles-e2e@tfi.local.com' })

        const alta = await request(app).post('/api/pacientes').send(datos)

        expect(alta.status).toBe(201)
        expect(alta.body.usuario).not.toHaveProperty(
            'verificacionEmailTokenHash',
        )
        expect(alta.body.usuario).not.toHaveProperty(
            'verificacionEmailExpiresAt',
        )
    })
})

describe('POST /api/auth/login', () => {
    it('devuelve un token para credenciales válidas', async () => {
        const respuesta = await login(EMAIL_ADMIN, PASSWORD_ADMIN)

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.token).toBeTypeOf('string')
        expect(respuesta.body.usuario).toMatchObject({
            email: EMAIL_ADMIN,
            rol: 'ADMIN',
            activo: true,
        })
    })

    it('rechaza una contraseña incorrecta', async () => {
        const respuesta = await login(EMAIL_ADMIN, 'contraseña-incorrecta')

        expect(respuesta.status).toBe(401)
    })

    it('rechaza credenciales incompletas', async () => {
        const respuesta = await request(app)
            .post('/api/auth/login')
            .send({ email: EMAIL_ADMIN })

        expect(respuesta.status).toBe(400)
    })

    it('rechaza un usuario inactivo', async () => {
        await Usuario.update(
            { activo: false },
            { where: { email: EMAIL_ADMIN } },
        )

        const respuesta = await login(EMAIL_ADMIN, PASSWORD_ADMIN)

        expect(respuesta.status).toBe(403)
    })
})

describe('GET /api/auth/me', () => {
    it('devuelve el perfil del usuario autenticado', async () => {
        const sesion = await login(EMAIL_ADMIN, PASSWORD_ADMIN)

        const respuesta = await request(app)
            .get('/api/auth/me')
            .set('Authorization', authorization(sesion.body.token))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body).toMatchObject({
            email: EMAIL_ADMIN,
            rol: 'ADMIN',
            activo: true,
        })
    })

    it('rechaza la petición sin token', async () => {
        const respuesta = await request(app).get('/api/auth/me')

        expect(respuesta.status).toBe(401)
    })
})
