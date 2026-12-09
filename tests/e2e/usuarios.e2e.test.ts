import request from 'supertest'
import { describe, expect, it } from 'vitest'

import app from '../../src/app.js'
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
