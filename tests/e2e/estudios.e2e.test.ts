import request from 'supertest'
import { describe, expect, it } from 'vitest'

import app from '../../src/app.js'
import { AutorizacionEstudio, Estudio } from '../../src/models/index.js'
import { usarBase } from './helpers/db.js'
import {
    authorization,
    crearPaciente,
    crearProfesional,
    login,
} from './helpers/fixtures.js'

const base = usarBase()

/**
 * Dos pacientes con un estudio cada uno y una autorización por estudio para
 * el mismo profesional. Se crean directo en la base para no depender del
 * storage de archivos.
 */
async function prepararDatos() {
    const ana = await crearPaciente({
        email: 'ana.gomez@tfi.local.com',
        nombre: 'Ana',
        apellido: 'Gómez',
        dni: '30111001',
    })
    const juan = await crearPaciente({
        email: 'juan.perez@tfi.local.com',
        nombre: 'Juan',
        apellido: 'Pérez',
        dni: '30111002',
    })
    const profesional = await crearProfesional(base.admin().token, {
        nombre: 'Laura',
        apellido: 'Fernández',
    })

    const radiografia = await Estudio.create({
        pacienteId: ana.body.id,
        tipo: 'Radiografía de tórax',
        fecha: '2026-03-10',
        descripcion: 'Control anual',
    })
    const hemograma = await Estudio.create({
        pacienteId: juan.body.id,
        tipo: 'Hemograma',
        fecha: '2026-05-20',
        descripcion: 'Análisis de sangre 50% urgente',
    })

    for (const estudio of [radiografia, hemograma]) {
        await AutorizacionEstudio.create({
            estudioId: estudio.id,
            profesionalId: profesional.body.id,
            fechaAutorizacion: '2026-01-01',
            fechaVencimiento: '2099-12-31',
            estado: 'DISPONIBLE',
        })
    }

    const tokenAna = (await login('ana.gomez@tfi.local.com')).body
        .token as string

    return { ana, juan, radiografia, hemograma, tokenAna }
}

describe('GET /api/estudios?busqueda=', () => {
    async function buscar(termino: string) {
        const respuesta = await request(app)
            .get('/api/estudios')
            .query({ busqueda: termino })
            .set('Authorization', authorization(base.admin().token))

        expect(respuesta.status).toBe(200)

        return (respuesta.body as { tipo: string }[]).map((e) => e.tipo)
    }

    it('filtra en la base por tipo, descripción, fecha y paciente', async () => {
        await prepararDatos()

        expect(await buscar('RADIO')).toEqual(['Radiografía de tórax'])
        expect(await buscar('sangre')).toEqual(['Hemograma'])
        expect(await buscar('2026-05')).toEqual(['Hemograma'])
        expect(await buscar('gómez')).toEqual(['Radiografía de tórax'])
        expect(await buscar('juan pérez')).toEqual(['Hemograma'])
        expect(await buscar('inexistente')).toEqual([])
        expect(await buscar('')).toEqual(['Hemograma', 'Radiografía de tórax'])
    })

    it('busca por id exacto del estudio y toma los comodines como texto', async () => {
        const { radiografia } = await prepararDatos()

        expect(await buscar(String(radiografia.id))).toContain(
            'Radiografía de tórax',
        )
        expect(await buscar('50%')).toEqual(['Hemograma'])
        expect(await buscar('%')).toEqual(['Hemograma'])
    })

    it('incluye el nombre del paciente en el listado', async () => {
        await prepararDatos()

        const respuesta = await request(app)
            .get('/api/estudios')
            .query({ busqueda: 'hemograma' })
            .set('Authorization', authorization(base.admin().token))

        expect(respuesta.body[0].paciente).toEqual({
            id: expect.any(Number),
            nombre: 'Juan',
            apellido: 'Pérez',
        })
    })
})

describe('GET /api/estudios/paciente/:pacienteId?busqueda=', () => {
    it('busca solo dentro de los estudios del paciente', async () => {
        const { ana, tokenAna } = await prepararDatos()

        const buscar = async (termino: string) => {
            const respuesta = await request(app)
                .get(`/api/estudios/paciente/${ana.body.id}`)
                .query({ busqueda: termino })
                .set('Authorization', authorization(tokenAna))

            expect(respuesta.status).toBe(200)

            return (respuesta.body as { tipo: string }[]).map((e) => e.tipo)
        }

        expect(await buscar('control')).toEqual(['Radiografía de tórax'])
        // El hemograma es de otro paciente: no aparece aunque coincida.
        expect(await buscar('hemograma')).toEqual([])
    })
})

describe('GET /api/autorizacionestudios?busqueda=', () => {
    async function buscar(termino: string, token = base.admin().token) {
        const respuesta = await request(app)
            .get('/api/autorizacionestudios')
            .query({ busqueda: termino })
            .set('Authorization', authorization(token))

        expect(respuesta.status).toBe(200)

        return respuesta.body as {
            estudioId: number
            estudio: { tipo: string }
            profesional: Record<string, unknown>
        }[]
    }

    it('filtra en la base por estudio, profesional, estado y fecha', async () => {
        const { radiografia, hemograma } = await prepararDatos()

        const porEstudio = await buscar('hemo')
        expect(porEstudio.map((a) => a.estudioId)).toEqual([hemograma.id])
        expect(porEstudio[0]?.estudio.tipo).toBe('Hemograma')

        expect(await buscar('fernández')).toHaveLength(2)
        expect(await buscar('laura fern')).toHaveLength(2)
        expect(await buscar('disponible')).toHaveLength(2)
        expect(await buscar('2099')).toHaveLength(2)
        expect(await buscar('vencido')).toEqual([])
        expect(
            (await buscar(String(radiografia.id))).map((a) => a.estudioId),
        ).toContain(radiografia.id)
    })

    it('incluye solo los datos públicos del profesional', async () => {
        await prepararDatos()

        const [autorizacion] = await buscar('')

        expect(Object.keys(autorizacion?.profesional ?? {}).sort()).toEqual([
            'apellido',
            'especialidad',
            'id',
            'nombre',
        ])
    })

    it('un paciente busca solo entre las autorizaciones de sus estudios', async () => {
        const { radiografia, tokenAna } = await prepararDatos()

        expect((await buscar('', tokenAna)).map((a) => a.estudioId)).toEqual([
            radiografia.id,
        ])
        expect(await buscar('hemo', tokenAna)).toEqual([])
    })
})

describe('DELETE /api/estudios/:id', () => {
    it('elimina el estudio con sus autorizaciones y no toca las demás', async () => {
        const { radiografia, hemograma, tokenAna } = await prepararDatos()

        const respuesta = await request(app)
            .delete(`/api/estudios/${radiografia.id}`)
            .set('Authorization', authorization(tokenAna))

        expect(respuesta.status).toBe(200)
        expect(await Estudio.findByPk(radiografia.id)).toBeNull()

        const restantes = await AutorizacionEstudio.findAll()
        expect(restantes.map((a) => a.estudioId)).toEqual([hemograma.id])
    })
})

describe('PUT /api/autorizacionestudios/:id', () => {
    it('no permite reactivar una autorización si ya hay otra vigente', async () => {
        const { radiografia, tokenAna } = await prepararDatos()
        const vigente = await AutorizacionEstudio.findOne({
            where: { estudioId: radiografia.id },
        })
        const revocada = await AutorizacionEstudio.create({
            estudioId: radiografia.id,
            profesionalId: vigente?.profesionalId,
            fechaAutorizacion: '2026-01-01',
            fechaVencimiento: '2099-12-31',
            estado: 'VENCIDO',
        })

        const actualizar = (id: number | undefined, cuerpo: object) =>
            request(app)
                .put(`/api/autorizacionestudios/${id}`)
                .set('Authorization', authorization(tokenAna))
                .send(cuerpo)

        const duplicada = await actualizar(revocada.id, {
            estado: 'DISPONIBLE',
        })
        expect(duplicada.status).toBe(409)

        // Editar la propia autorización vigente no cuenta como duplicado.
        const editada = await actualizar(vigente?.id, {
            fechaVencimiento: '2098-12-31',
        })
        expect(editada.status).toBe(200)
        expect(editada.body.fechaVencimiento).toBe('2098-12-31')
    })
})
