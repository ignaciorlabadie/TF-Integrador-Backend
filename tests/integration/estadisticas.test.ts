import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import jwt from 'jsonwebtoken'

vi.mock('../../src/models/index.js', async () => {
    const mocks = await import('../helpers/mocksModelos.js')

    return mocks.modelosMock()
})

vi.mock('../../src/config/database.js', async () => {
    const mocks = await import('../helpers/mocksModelos.js')

    return { default: mocks.databaseMock() }
})

import app from '../../src/app.js'
import {
    profesionalModel,
    simularCuentaActiva,
    turnoModel,
} from '../helpers/mocksModelos.js'

const JWT_SECRET = 'secreto-de-prueba'

type RolToken = 'PACIENTE' | 'PROFESIONAL' | 'ADMIN'

function auth(rol: RolToken) {
    const token = jwt.sign(
        { id: 1, email: `${rol.toLowerCase()}@test.com`, rol },
        JWT_SECRET,
    )

    return `Bearer ${token}`
}

const RUTAS = [
    '/api/estadisticas/cancelados-por-mes',
    '/api/estadisticas/turnos-por-dia',
    '/api/estadisticas/profesional-top-por-dia',
    '/api/estadisticas/turnos-por-profesional',
]

beforeEach(() => {
    vi.resetAllMocks()
    simularCuentaActiva()
    vi.useFakeTimers({ toFake: ['Date'] })
    // Hora local: miércoles 16 de diciembre de 2026.
    vi.setSystemTime(new Date(2026, 11, 16, 10, 0))
    vi.stubEnv('JWT_SECRET', JWT_SECRET)
    vi.mocked(turnoModel.findAll).mockResolvedValue([])
    vi.mocked(profesionalModel.findAll).mockResolvedValue([
        { id: 2, nombre: 'Juan', apellido: 'Perez' },
    ] as never)
})

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
})

describe.each(RUTAS)('GET %s', (ruta) => {
    it('rechaza la petición sin token', async () => {
        const respuesta = await request(app).get(ruta)

        expect(respuesta.status).toBe(401)
        expect(turnoModel.findAll).not.toHaveBeenCalled()
    })

    it.each(['PACIENTE', 'PROFESIONAL'] as const)(
        'rechaza a un %s',
        async (rol) => {
            const respuesta = await request(app)
                .get(ruta)
                .set('Authorization', auth(rol))

            expect(respuesta.status).toBe(403)
            expect(turnoModel.findAll).not.toHaveBeenCalled()
        },
    )

    it('responde 200 a un ADMIN con el rango y los datos', async () => {
        const respuesta = await request(app)
            .get(ruta)
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body).toEqual(
            expect.objectContaining({
                desde: expect.any(String),
                hasta: expect.any(String),
                datos: expect.any(Array),
            }),
        )
    })
})

describe('GET /api/estadisticas/turnos-por-dia', () => {
    it('con periodo=mes devuelve todos los días del mes actual', async () => {
        vi.mocked(turnoModel.findAll).mockResolvedValue([
            { fecha: '2026-12-16', cantidad: '3' },
        ] as never)

        const respuesta = await request(app)
            .get('/api/estadisticas/turnos-por-dia?periodo=mes')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.desde).toBe('2026-12-01')
        expect(respuesta.body.datos).toHaveLength(31)
        expect(respuesta.body.datos[15]).toEqual({
            fecha: '2026-12-16',
            cantidad: 3,
        })
    })

    it('rechaza un periodo inválido', async () => {
        const respuesta = await request(app)
            .get('/api/estadisticas/turnos-por-dia?periodo=anio')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(400)
    })
})

describe('GET /api/estadisticas/turnos-por-profesional', () => {
    it('devuelve el nombre del profesional y la cantidad', async () => {
        vi.mocked(turnoModel.findAll).mockResolvedValue([
            { profesionalId: 2, cantidad: '7' },
        ] as never)

        const respuesta = await request(app)
            .get('/api/estadisticas/turnos-por-profesional')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.datos).toEqual([
            {
                profesional: { id: 2, nombre: 'Juan', apellido: 'Perez' },
                cantidad: 7,
            },
        ])
    })

    it('responde 500 si falla la base', async () => {
        vi.mocked(turnoModel.findAll).mockRejectedValue(new Error('DB caída'))

        const respuesta = await request(app)
            .get('/api/estadisticas/turnos-por-profesional')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(500)
    })
})
