import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'

import app from '../../src/app.js'
import { enviarEmailVerificacion } from '../../src/services/emailService.js'
import { usarBase } from './helpers/db.js'
import { authorization, crearPaciente, login } from './helpers/fixtures.js'

const base = usarBase()

describe('GET /api/usuarios?busqueda=', () => {
    async function buscar(termino: string) {
        const respuesta = await request(app)
            .get('/api/usuarios')
            .query({ busqueda: termino })
            .set('Authorization', authorization(base.admin().token))

        expect(respuesta.status).toBe(200)

        return respuesta.body as { email: string; password?: string }[]
    }

    it('filtra en la base por email, rol y estado sin exponer datos sensibles', async () => {
        await crearPaciente({ email: 'paciente.busqueda@tfi.local.com' })

        const porEmail = await buscar('BUSQUEDA@')
        expect(porEmail.map((u) => u.email)).toEqual([
            'paciente.busqueda@tfi.local.com',
        ])
        expect(porEmail[0]?.password).toBeUndefined()

        // rol es un ENUM: valida el cast a texto en Postgres
        const porRol = await buscar('admin')
        expect(porRol.map((u) => u.email)).toEqual([base.admin().email])

        const activos = await buscar('activo')
        expect(activos).toHaveLength(2)

        expect(await buscar('inactivo')).toEqual([])
    })
})

describe('sesión de una cuenta desactivada', () => {
    it('rechaza con 401 el token emitido antes de desactivar la cuenta', async () => {
        const registro = await crearPaciente({
            email: 'paciente.desactivado@tfi.local.com',
        })
        expect(registro.status).toBe(201)

        const sesion = await login('paciente.desactivado@tfi.local.com')
        expect(sesion.status).toBe(200)

        const token = sesion.body.token as string
        const usuarioId = sesion.body.usuario.id as number

        const antes = await request(app)
            .get('/api/pacientes/me')
            .set('Authorization', authorization(token))
        expect(antes.status).toBe(200)

        const desactivacion = await request(app)
            .patch(`/api/usuarios/${usuarioId}/desactivar`)
            .set('Authorization', authorization(base.admin().token))
        expect(desactivacion.status).toBe(200)

        const despues = await request(app)
            .get('/api/pacientes/me')
            .set('Authorization', authorization(token))
        expect(despues.status).toBe(401)
    })
})

describe('PUT /api/usuarios/:id (contraseña actual)', () => {
    it('exige la contraseña actual para cambiar la contraseña propia', async () => {
        await crearPaciente({ email: 'paciente.clave@tfi.local.com' })

        const sesion = await login('paciente.clave@tfi.local.com')
        const token = sesion.body.token as string
        const usuarioId = sesion.body.usuario.id as number

        const sinActual = await request(app)
            .put(`/api/usuarios/${usuarioId}`)
            .set('Authorization', authorization(token))
            .send({ password: 'NuevaPassword123' })
        expect(sinActual.status).toBe(400)

        const actualIncorrecta = await request(app)
            .put(`/api/usuarios/${usuarioId}`)
            .set('Authorization', authorization(token))
            .send({ password: 'NuevaPassword123', passwordActual: 'Otra12345' })
        expect(actualIncorrecta.status).toBe(400)

        const correcta = await request(app)
            .put(`/api/usuarios/${usuarioId}`)
            .set('Authorization', authorization(token))
            .send({
                password: 'NuevaPassword123',
                passwordActual: 'Password123',
            })
        expect(correcta.status).toBe(200)

        const nuevoLogin = await login(
            'paciente.clave@tfi.local.com',
            'NuevaPassword123',
        )
        expect(nuevoLogin.status).toBe(200)
    })
})

describe('PUT /api/usuarios/:id (cambio de email)', () => {
    it('obliga a confirmar el nuevo email antes de volver a iniciar sesión', async () => {
        vi.mocked(enviarEmailVerificacion).mockClear()
        await crearPaciente({ email: 'paciente.viejo@tfi.local.com' })

        const sesion = await login('paciente.viejo@tfi.local.com')
        const usuarioId = sesion.body.usuario.id as number

        const cambio = await request(app)
            .put(`/api/usuarios/${usuarioId}`)
            .set('Authorization', authorization(sesion.body.token as string))
            .send({
                email: 'paciente.nuevo@tfi.local.com',
                passwordActual: 'Password123',
            })
        expect(cambio.status).toBe(200)
        expect(cambio.body.emailVerificado).toBe(false)

        expect(enviarEmailVerificacion).toHaveBeenCalledTimes(1)
        const [destino, token] = vi.mocked(enviarEmailVerificacion).mock
            .calls[0]!

        expect(destino).toBe('paciente.nuevo@tfi.local.com')

        const sinVerificar = await login('paciente.nuevo@tfi.local.com')
        expect(sinVerificar.status).toBe(403)

        const verificacion = await request(app)
            .post('/api/auth/verificar-email')
            .send({ token })
        expect(verificacion.status).toBe(200)

        const verificado = await login('paciente.nuevo@tfi.local.com')
        expect(verificado.status).toBe(200)
    })
})

describe('PATCH /api/usuarios/:id/desactivar (cuenta propia)', () => {
    it('no deja que el único admin se desactive a sí mismo', async () => {
        const admin = base.admin()

        const respuesta = await request(app)
            .patch(`/api/usuarios/${admin.id}/desactivar`)
            .set('Authorization', authorization(admin.token))
        expect(respuesta.status).toBe(409)

        const sigueActivo = await request(app)
            .get(`/api/usuarios/${admin.id}`)
            .set('Authorization', authorization(admin.token))
        expect(sigueActivo.status).toBe(200)
        expect(sigueActivo.body.activo).toBe(true)
    })
})
