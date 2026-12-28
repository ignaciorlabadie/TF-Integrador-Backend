import request from 'supertest'
import { describe, expect, it } from 'vitest'

import app from '../../src/app.js'
import { usarBase } from './helpers/db.js'
import {
    authorization,
    crearPaciente,
    crearProfesional,
    login,
} from './helpers/fixtures.js'

const { admin } = usarBase()

describe('POST /api/profesionales', () => {
    it('crea el usuario y el perfil profesional', async () => {
        const respuesta = await crearProfesional(admin().token)

        expect(respuesta.status).toBe(201)
        expect(respuesta.body).toMatchObject({
            nombre: 'Profesional',
            dni: '27111223',
            matricula: 'MP-E2E',
        })
        expect(respuesta.body.usuario).toMatchObject({
            rol: 'PROFESIONAL',
        })
    })

    it('rechaza un DNI duplicado', async () => {
        await crearProfesional(admin().token)

        const respuesta = await crearProfesional(admin().token, {
            email: 'otro-profesional-e2e@tfi.local.com',
            dni: '27111223',
            matricula: 'MP-E2E-2',
        })

        expect(respuesta.status).toBe(409)
    })

    it('rechaza una matrícula duplicada', async () => {
        await crearProfesional(admin().token)

        const respuesta = await crearProfesional(admin().token, {
            email: 'otro-profesional-e2e@tfi.local.com',
            dni: '27111224',
        })

        expect(respuesta.status).toBe(409)
    })

    it('rechaza a un usuario sin rol ADMIN', async () => {
        const paciente = await crearPaciente()
        const sesion = await login(paciente.body.usuario.email)

        const respuesta = await crearProfesional(sesion.body.token)

        expect(respuesta.status).toBe(403)
    })
})

describe('GET /api/profesionales', () => {
    it('muestra al paciente solo los datos públicos', async () => {
        await crearProfesional(admin().token)
        const paciente = await crearPaciente()
        const sesion = await login(paciente.body.usuario.email)

        const respuesta = await request(app)
            .get('/api/profesionales')
            .set('Authorization', authorization(sesion.body.token))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.length).toBeGreaterThan(0)

        for (const profesional of respuesta.body) {
            expect(Object.keys(profesional).sort()).toEqual([
                'apellido',
                'especialidad',
                'id',
                'nombre',
            ])
        }
    })

    it('muestra al admin todos los datos', async () => {
        await crearProfesional(admin().token)

        const respuesta = await request(app)
            .get('/api/profesionales')
            .set('Authorization', authorization(admin().token))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body[0]).toHaveProperty('dni')
        expect(respuesta.body[0]).toHaveProperty('matricula')
    })
})

describe('PUT /api/profesionales/:id', () => {
    it('permite al profesional actualizar su propio perfil', async () => {
        const creado = await crearProfesional(admin().token)
        const sesion = await login(creado.body.usuario.email)

        const respuesta = await request(app)
            .put(`/api/profesionales/${creado.body.id}`)
            .set('Authorization', authorization(sesion.body.token))
            .send({ especialidad: 'Cardiologia' })

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.especialidad).toBe('Cardiologia')
    })

    it('rechaza la actualización del perfil de otro profesional', async () => {
        const propio = await crearProfesional(admin().token)
        const ajeno = await crearProfesional(admin().token, {
            email: 'otro-profesional-e2e@tfi.local.com',
            dni: '27111224',
            matricula: 'MP-E2E-2',
        })
        const sesion = await login(propio.body.usuario.email)

        const respuesta = await request(app)
            .put(`/api/profesionales/${ajeno.body.id}`)
            .set('Authorization', authorization(sesion.body.token))
            .send({ especialidad: 'Cardiologia' })

        expect(respuesta.status).toBe(403)
    })
})

describe('GET /api/profesionales?busqueda=', () => {
    async function buscar(token: string, termino: string) {
        const respuesta = await request(app)
            .get('/api/profesionales')
            .query({ busqueda: termino })
            .set('Authorization', authorization(token))

        expect(respuesta.status).toBe(200)

        return respuesta.body as { nombre: string; apellido: string }[]
    }

    async function crearDosProfesionales() {
        await crearProfesional(admin().token)
        await crearProfesional(admin().token, {
            email: 'laura-sosa-e2e@tfi.local.com',
            nombre: 'Laura',
            apellido: 'Sosa',
            dni: '27999888',
            matricula: 'MP-E2E-2',
            especialidad: 'Cardiologia',
        })
    }

    it('filtra en la base por especialidad y nombre completo', async () => {
        await crearDosProfesionales()

        const porEspecialidad = await buscar(admin().token, 'CARDIO')
        expect(porEspecialidad.map((p) => p.nombre)).toEqual(['Laura'])

        // concat_ws de nombre y apellido: valida el SQL en Postgres
        const porNombreCompleto = await buscar(admin().token, 'laura sosa')
        expect(porNombreCompleto.map((p) => p.nombre)).toEqual(['Laura'])

        expect(await buscar(admin().token, 'zzz')).toEqual([])
    })

    it('busca por DNI solo para el ADMIN', async () => {
        await crearDosProfesionales()
        const paciente = await crearPaciente()
        const sesion = await login(paciente.body.usuario.email)

        const comoAdmin = await buscar(admin().token, '27999888')
        expect(comoAdmin.map((p) => p.nombre)).toEqual(['Laura'])

        expect(await buscar(sesion.body.token, '27999888')).toEqual([])
    })
})
