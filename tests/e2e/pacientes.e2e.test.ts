import request from 'supertest'
import { describe, expect, it } from 'vitest'

import app from '../../src/app.js'
import { usarBase } from './helpers/db.js'
import {
    authorization,
    crearAgenda,
    crearPaciente,
    crearProfesional,
    crearTurno,
    datosPaciente,
    login,
    proximoDia,
} from './helpers/fixtures.js'

const base = usarBase()

describe('POST /api/pacientes', () => {
    it('crea el usuario y el perfil de forma pública', async () => {
        const respuesta = await crearPaciente()

        expect(respuesta.status).toBe(201)
        expect(respuesta.body).toMatchObject({
            nombre: 'Paciente',
            apellido: 'E2E',
            dni: '30111223',
        })
        expect(respuesta.body.usuario).toMatchObject({
            email: 'paciente-e2e@tfi.local.com',
            rol: 'PACIENTE',
        })
        expect(respuesta.body.usuario.password).toBeUndefined()
    })

    it('rechaza un email duplicado', async () => {
        await crearPaciente()
        const respuesta = await crearPaciente({ dni: '30111224' })

        expect(respuesta.status).toBe(409)
    })

    it('rechaza un DNI inválido', async () => {
        const respuesta = await crearPaciente({ dni: '123' })

        expect(respuesta.status).toBe(400)
    })
})

describe('POST /api/pacientes/admin', () => {
    it('el ADMIN da de alta un paciente que debe verificar su email', async () => {
        const respuesta = await request(app)
            .post('/api/pacientes/admin')
            .set('Authorization', authorization(base.admin().token))
            .send(datosPaciente())

        expect(respuesta.status).toBe(201)
        expect(respuesta.body.usuario).toMatchObject({
            email: 'paciente-e2e@tfi.local.com',
            rol: 'PACIENTE',
            emailVerificado: false,
        })
        expect(respuesta.body.usuario.password).toBeUndefined()

        const intento = await login('paciente-e2e@tfi.local.com')

        expect(intento.status).toBe(403)
    })

    it('rechaza el alta pedida por un paciente', async () => {
        await crearPaciente()
        const sesion = await login('paciente-e2e@tfi.local.com')

        const respuesta = await request(app)
            .post('/api/pacientes/admin')
            .set('Authorization', authorization(sesion.body.token as string))
            .send(
                datosPaciente({ email: 'otro@tfi.local.com', dni: '30111299' }),
            )

        expect(respuesta.status).toBe(403)
    })
})

describe('GET /api/pacientes/me', () => {
    it('devuelve el perfil del paciente autenticado', async () => {
        const creado = await crearPaciente()
        const sesion = await login(creado.body.usuario.email)

        expect(sesion.status).toBe(200)

        const respuesta = await request(app)
            .get('/api/pacientes/me')
            .set('Authorization', authorization(sesion.body.token))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.id).toBe(creado.body.id)
    })

    it('rechaza la petición sin token', async () => {
        const respuesta = await request(app).get('/api/pacientes/me')

        expect(respuesta.status).toBe(401)
    })
})

describe('PUT /api/pacientes/me', () => {
    it('actualiza los datos del perfil propio', async () => {
        const creado = await crearPaciente()
        const sesion = await login(creado.body.usuario.email)

        const respuesta = await request(app)
            .put('/api/pacientes/me')
            .set('Authorization', authorization(sesion.body.token))
            .send({ nombre: 'Nombre Actualizado' })

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.nombre).toBe('Nombre Actualizado')
    })
})

describe('GET /api/pacientes?busqueda=', () => {
    async function buscar(termino: string) {
        const respuesta = await request(app)
            .get('/api/pacientes')
            .query({ busqueda: termino })
            .set('Authorization', authorization(base.admin().token))

        expect(respuesta.status).toBe(200)

        return (respuesta.body as { apellido: string }[]).map(
            (paciente) => paciente.apellido,
        )
    }

    it('filtra en la base por apellido, DNI y email de la cuenta', async () => {
        await crearPaciente({
            email: 'ana.gomez@tfi.local.com',
            apellido: 'Gómez',
            dni: '30111001',
        })
        await crearPaciente({
            email: 'juan.perez@tfi.local.com',
            apellido: 'Pérez',
            dni: '30111002',
        })

        expect(await buscar('GÓM')).toEqual(['Gómez'])
        expect(await buscar('111002')).toEqual(['Pérez'])
        expect(await buscar('juan.perez@')).toEqual(['Pérez'])
        expect(await buscar('inexistente')).toEqual([])
        expect(await buscar('')).toEqual(['Gómez', 'Pérez'])
    })

    it('toma los comodines como texto literal', async () => {
        await crearPaciente()

        expect(await buscar('%')).toEqual([])
    })
})

describe('baja de un paciente con historial', () => {
    it('no se puede eliminar, pero sí desactivar y reactivar', async () => {
        const admin = base.admin()
        const profesional = await crearProfesional(admin.token)
        const agenda = await crearAgenda(admin.token, profesional.body.id)
        const paciente = await crearPaciente()
        const email = paciente.body.usuario.email as string
        const sesion = await login(email)
        const tokenPaciente = sesion.body.token as string

        const turno = await crearTurno(tokenPaciente, {
            pacienteId: paciente.body.id,
            profesionalId: profesional.body.id,
            agendaId: agenda.body.id,
            fecha: proximoDia('LUNES'),
        })
        expect(turno.status).toBe(201)

        const eliminacion = await request(app)
            .delete(`/api/pacientes/${paciente.body.id}`)
            .set('Authorization', authorization(admin.token))
        expect(eliminacion.status).toBe(409)

        const desactivacion = await request(app)
            .patch(`/api/pacientes/${paciente.body.id}/desactivar`)
            .set('Authorization', authorization(admin.token))
        expect(desactivacion.status).toBe(200)
        expect(desactivacion.body.usuario.activo).toBe(false)

        expect((await login(email)).status).toBe(403)

        const perfil = await request(app)
            .get('/api/pacientes/me')
            .set('Authorization', authorization(tokenPaciente))
        expect(perfil.status).toBe(401)

        // El historial se conserva
        const turnos = await request(app)
            .get('/api/turnos')
            .set('Authorization', authorization(admin.token))
        expect(turnos.status).toBe(200)
        expect(turnos.body.map((t: { id: number }) => t.id)).toContain(
            turno.body.id,
        )

        const reactivacion = await request(app)
            .patch(`/api/pacientes/${paciente.body.id}/reactivar`)
            .set('Authorization', authorization(admin.token))
        expect(reactivacion.status).toBe(200)
        expect(reactivacion.body.usuario.activo).toBe(true)

        expect((await login(email)).status).toBe(200)
    })
})
