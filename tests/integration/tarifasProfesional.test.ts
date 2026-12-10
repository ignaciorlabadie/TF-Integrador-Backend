import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import jwt from 'jsonwebtoken'
import { Op } from 'sequelize'

vi.mock('../../src/models/index.js', async () => {
    const mocks = await import('../helpers/mocksModelos.js')

    return mocks.modelosMock()
})

vi.mock('../../src/models/Usuario.js', async () => {
    const mocks = await import('../helpers/mocksModelos.js')

    return { default: mocks.usuarioModel }
})

vi.mock('../../src/config/database.js', async () => {
    const mocks = await import('../helpers/mocksModelos.js')

    return { default: mocks.databaseMock() }
})

vi.mock('bcryptjs', () => ({
    default: {
        hash: vi.fn(),
        compare: vi.fn(),
    },
}))

import bcrypt from 'bcryptjs'
import {
    profesionalModel,
    tarifaProfesionalModel,
} from '../helpers/mocksModelos.js'
import app from '../../src/app.js'

const JWT_SECRET = 'secreto-de-prueba'

type Rol = 'PACIENTE' | 'PROFESIONAL' | 'ADMIN'

function tokenPara(id: number, rol: Rol) {
    return jwt.sign(
        { id, email: `${rol.toLowerCase()}@test.com`, rol },
        JWT_SECRET,
    )
}

function auth(rol: Rol) {
    return `Bearer ${tokenPara(1, rol)}`
}

const profesional = {
    id: 5,
    usuarioId: 1,
    nombre: 'Ana',
    apellido: 'López',
    matricula: 'MP-12345',
    especialidad: 'Kinesiología',
}

const tarifaEspecialidad = {
    id: 10,
    alcance: 'ESPECIALIDAD',
    especialidad: 'Kinesiología',
    profesionalId: null,
    tipoEspacio: 'GIMNASIO',
    precioPorHora: '100.00',
    fechaDesde: '2026-01-01',
    fechaHasta: null,
    profesional: null,
}

const tarifaProfesional = {
    id: 11,
    alcance: 'PROFESIONAL',
    especialidad: null,
    profesionalId: 5,
    tipoEspacio: 'CONSULTORIO',
    precioPorHora: '200.00',
    fechaDesde: '2026-01-01',
    fechaHasta: null,
    profesional,
}

const tarifaAjena = {
    id: 12,
    alcance: 'ESPECIALIDAD',
    especialidad: 'Traumatología',
    profesionalId: null,
    tipoEspacio: 'GIMNASIO',
    precioPorHora: '300.00',
    fechaDesde: '2026-01-01',
    fechaHasta: null,
    profesional: null,
}

const tarifaActualizada = {
    ...tarifaEspecialidad,
    precioPorHora: '160.00',
}

const datosCreacion = {
    alcance: 'ESPECIALIDAD',
    especialidad: 'Kinesiología',
    tipoEspacio: 'GIMNASIO',
    precioPorHora: '150.5',
    fechaDesde: '2026-01-01',
}

const datosActualizacion = {
    precioPorHora: '160.00',
}

beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv('JWT_SECRET', JWT_SECRET)
    vi.mocked(bcrypt.hash).mockResolvedValue('hash-de-prueba' as never)
})

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
})

describe('GET /api/tarifas-profesional', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).get('/api/tarifas-profesional')

        expect(respuesta.status).toBe(401)
        expect(tarifaProfesionalModel.findAll).not.toHaveBeenCalled()
    })

    it('debe responder 403 para PACIENTE', async () => {
        const respuesta = await request(app)
            .get('/api/tarifas-profesional')
            .set('Authorization', auth('PACIENTE'))

        expect(respuesta.status).toBe(403)
        expect(tarifaProfesionalModel.findAll).not.toHaveBeenCalled()
    })

    it('debe responder 200 con filtros para ADMIN', async () => {
        vi.mocked(tarifaProfesionalModel.findAll).mockResolvedValue([
            tarifaProfesional,
        ] as never)

        const respuesta = await request(app)
            .get(
                '/api/tarifas-profesional?alcance=PROFESIONAL&tipoEspacio=GIMNASIO&vigente=true',
            )
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body).toHaveLength(1)
        expect(respuesta.body[0].precioPorHora).toBe('200.00')
        expect(tarifaProfesionalModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    alcance: 'PROFESIONAL',
                    tipoEspacio: 'GIMNASIO',
                    fechaHasta: { [Op.is]: null },
                },
            }),
        )
    })

    it('debe limitar la lista del PROFESIONAL a propias y especialidad', async () => {
        vi.mocked(profesionalModel.findOne).mockResolvedValue(
            profesional as never,
        )
        vi.mocked(tarifaProfesionalModel.findAll).mockResolvedValue([] as never)

        const respuesta = await request(app)
            .get('/api/tarifas-profesional')
            .set('Authorization', auth('PROFESIONAL'))

        expect(respuesta.status).toBe(200)
        expect(tarifaProfesionalModel.findAll).toHaveBeenCalledTimes(2)
        expect(tarifaProfesionalModel.findAll).toHaveBeenNthCalledWith(
            1,
            expect.objectContaining({
                where: {
                    alcance: 'PROFESIONAL',
                    profesionalId: 5,
                },
            }),
        )
        expect(tarifaProfesionalModel.findAll).toHaveBeenNthCalledWith(
            2,
            expect.objectContaining({
                where: {
                    alcance: 'ESPECIALIDAD',
                    especialidad: 'Kinesiología',
                },
            }),
        )
    })

    it('debe responder 400 ante un filtro vigente inválido', async () => {
        const respuesta = await request(app)
            .get('/api/tarifas-profesional?vigente=quizas')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(400)
        expect(tarifaProfesionalModel.findAll).not.toHaveBeenCalled()
    })

    it('debe aplicar la búsqueda para ADMIN', async () => {
        vi.mocked(tarifaProfesionalModel.findAll).mockResolvedValue([] as never)

        const respuesta = await request(app)
            .get('/api/tarifas-profesional?busqueda=kinesio')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(200)
        expect(tarifaProfesionalModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.and]: [
                        {},
                        expect.objectContaining({
                            [Op.or]: expect.arrayContaining([
                                { especialidad: { [Op.iLike]: '%kinesio%' } },
                            ]),
                        }),
                    ],
                },
            }),
        )
    })

    it('debe aplicar la búsqueda al PROFESIONAL en sus dos listados', async () => {
        vi.mocked(profesionalModel.findOne).mockResolvedValue(
            profesional as never,
        )
        vi.mocked(tarifaProfesionalModel.findAll).mockResolvedValue([] as never)

        const respuesta = await request(app)
            .get('/api/tarifas-profesional?busqueda=ana')
            .set('Authorization', auth('PROFESIONAL'))

        expect(respuesta.status).toBe(200)
        expect(tarifaProfesionalModel.findAll).toHaveBeenCalledTimes(2)
        expect(tarifaProfesionalModel.findAll).toHaveBeenNthCalledWith(
            1,
            expect.objectContaining({
                where: {
                    [Op.and]: [
                        {
                            alcance: 'PROFESIONAL',
                            profesionalId: 5,
                        },
                        expect.objectContaining({
                            [Op.or]: expect.arrayContaining([
                                {
                                    '$profesional.nombre$': {
                                        [Op.iLike]: '%ana%',
                                    },
                                },
                            ]),
                        }),
                    ],
                },
            }),
        )
        expect(tarifaProfesionalModel.findAll).toHaveBeenNthCalledWith(
            2,
            expect.objectContaining({
                where: {
                    [Op.and]: [
                        {
                            alcance: 'ESPECIALIDAD',
                            especialidad: 'Kinesiología',
                        },
                        expect.objectContaining({
                            [Op.or]: expect.arrayContaining([
                                {
                                    '$profesional.nombre$': {
                                        [Op.iLike]: '%ana%',
                                    },
                                },
                            ]),
                        }),
                    ],
                },
            }),
        )
    })

    it('debe responder 400 si busqueda es demasiado larga', async () => {
        const respuesta = await request(app)
            .get(`/api/tarifas-profesional?busqueda=${'a'.repeat(101)}`)
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(400)
        expect(tarifaProfesionalModel.findAll).not.toHaveBeenCalled()
    })
})

describe('GET /api/tarifas-profesional/:id', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).get('/api/tarifas-profesional/10')

        expect(respuesta.status).toBe(401)
    })

    it('debe responder 403 para PACIENTE', async () => {
        const respuesta = await request(app)
            .get('/api/tarifas-profesional/10')
            .set('Authorization', auth('PACIENTE'))

        expect(respuesta.status).toBe(403)
    })

    it('debe responder 200 para ADMIN', async () => {
        vi.mocked(tarifaProfesionalModel.findByPk).mockResolvedValue(
            tarifaEspecialidad as never,
        )

        const respuesta = await request(app)
            .get('/api/tarifas-profesional/10')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.precioPorHora).toBe('100.00')
    })

    it('debe responder 200 para PROFESIONAL si ve su tarifa', async () => {
        vi.mocked(tarifaProfesionalModel.findByPk).mockResolvedValue(
            tarifaProfesional as never,
        )
        vi.mocked(profesionalModel.findOne).mockResolvedValue(
            profesional as never,
        )

        const respuesta = await request(app)
            .get('/api/tarifas-profesional/11')
            .set('Authorization', auth('PROFESIONAL'))

        expect(respuesta.status).toBe(200)
    })

    it('debe responder 403 para PROFESIONAL si la tarifa es ajena', async () => {
        vi.mocked(tarifaProfesionalModel.findByPk).mockResolvedValue(
            tarifaAjena as never,
        )
        vi.mocked(profesionalModel.findOne).mockResolvedValue(
            profesional as never,
        )

        const respuesta = await request(app)
            .get('/api/tarifas-profesional/12')
            .set('Authorization', auth('PROFESIONAL'))

        expect(respuesta.status).toBe(403)
    })

    it('debe responder 404 si no existe', async () => {
        vi.mocked(tarifaProfesionalModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .get('/api/tarifas-profesional/999')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(404)
    })

    it('debe responder 400 si el ID es inválido', async () => {
        const respuesta = await request(app)
            .get('/api/tarifas-profesional/abc')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(400)
    })
})

describe('POST /api/tarifas-profesional', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app)
            .post('/api/tarifas-profesional')
            .send(datosCreacion)

        expect(respuesta.status).toBe(401)
        expect(tarifaProfesionalModel.create).not.toHaveBeenCalled()
    })

    it('debe responder 403 para PROFESIONAL', async () => {
        const respuesta = await request(app)
            .post('/api/tarifas-profesional')
            .set('Authorization', auth('PROFESIONAL'))
            .send(datosCreacion)

        expect(respuesta.status).toBe(403)
        expect(tarifaProfesionalModel.create).not.toHaveBeenCalled()
    })

    it('debe responder 201 y normalizar el precio', async () => {
        vi.mocked(profesionalModel.findOne).mockResolvedValue(
            profesional as never,
        )
        vi.mocked(tarifaProfesionalModel.findAll).mockResolvedValue([] as never)
        vi.mocked(tarifaProfesionalModel.create).mockResolvedValue({
            id: 10,
        } as never)
        vi.mocked(tarifaProfesionalModel.findByPk).mockResolvedValue(
            tarifaEspecialidad as never,
        )

        const respuesta = await request(app)
            .post('/api/tarifas-profesional')
            .set('Authorization', auth('ADMIN'))
            .send(datosCreacion)

        expect(respuesta.status).toBe(201)
        expect(respuesta.body.precioPorHora).toBe('100.00')
        expect(tarifaProfesionalModel.create).toHaveBeenCalledWith({
            alcance: 'ESPECIALIDAD',
            especialidad: 'Kinesiología',
            profesionalId: null,
            tipoEspacio: 'GIMNASIO',
            precioPorHora: '150.50',
            fechaDesde: '2026-01-01',
            fechaHasta: null,
        })
    })

    it('debe responder 400 con el body vacío', async () => {
        const respuesta = await request(app)
            .post('/api/tarifas-profesional')
            .set('Authorization', auth('ADMIN'))
            .send({})

        expect(respuesta.status).toBe(400)
        expect(tarifaProfesionalModel.create).not.toHaveBeenCalled()
    })

    it('debe responder 404 si la especialidad no existe', async () => {
        vi.mocked(profesionalModel.findOne).mockResolvedValue(null)

        const respuesta = await request(app)
            .post('/api/tarifas-profesional')
            .set('Authorization', auth('ADMIN'))
            .send(datosCreacion)

        expect(respuesta.status).toBe(404)
        expect(tarifaProfesionalModel.create).not.toHaveBeenCalled()
    })

    it('debe responder 409 si ya existe una tarifa vigente', async () => {
        vi.mocked(profesionalModel.findOne).mockResolvedValue(
            profesional as never,
        )
        vi.mocked(tarifaProfesionalModel.findAll).mockResolvedValue([
            tarifaEspecialidad,
        ] as never)

        const respuesta = await request(app)
            .post('/api/tarifas-profesional')
            .set('Authorization', auth('ADMIN'))
            .send(datosCreacion)

        expect(respuesta.status).toBe(409)
        expect(tarifaProfesionalModel.create).not.toHaveBeenCalled()
    })
})

describe('PUT /api/tarifas-profesional/:id', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app)
            .put('/api/tarifas-profesional/10')
            .send(datosActualizacion)

        expect(respuesta.status).toBe(401)
        expect(tarifaProfesionalModel.update).not.toHaveBeenCalled()
    })

    it('debe responder 403 para PROFESIONAL', async () => {
        const respuesta = await request(app)
            .put('/api/tarifas-profesional/10')
            .set('Authorization', auth('PROFESIONAL'))
            .send(datosActualizacion)

        expect(respuesta.status).toBe(403)
        expect(tarifaProfesionalModel.update).not.toHaveBeenCalled()
    })

    it('debe responder 200 actualizando parcialmente', async () => {
        vi.mocked(tarifaProfesionalModel.findByPk)
            .mockResolvedValueOnce(tarifaEspecialidad as never)
            .mockResolvedValueOnce(tarifaActualizada as never)
        vi.mocked(profesionalModel.findOne).mockResolvedValue(
            profesional as never,
        )
        vi.mocked(tarifaProfesionalModel.findAll).mockResolvedValue([] as never)
        vi.mocked(tarifaProfesionalModel.update).mockResolvedValue([1] as never)

        const respuesta = await request(app)
            .put('/api/tarifas-profesional/10')
            .set('Authorization', auth('ADMIN'))
            .send(datosActualizacion)

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.precioPorHora).toBe('160.00')
        expect(tarifaProfesionalModel.update).toHaveBeenCalledWith(
            {
                alcance: 'ESPECIALIDAD',
                especialidad: 'Kinesiología',
                profesionalId: null,
                tipoEspacio: 'GIMNASIO',
                precioPorHora: '160.00',
                fechaDesde: '2026-01-01',
                fechaHasta: null,
            },
            { where: { id: 10 } },
        )
    })

    it('debe responder 400 con el body vacío', async () => {
        const respuesta = await request(app)
            .put('/api/tarifas-profesional/10')
            .set('Authorization', auth('ADMIN'))
            .send({})

        expect(respuesta.status).toBe(400)
        expect(tarifaProfesionalModel.update).not.toHaveBeenCalled()
    })

    it('debe responder 404 si la tarifa no existe', async () => {
        vi.mocked(tarifaProfesionalModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .put('/api/tarifas-profesional/999')
            .set('Authorization', auth('ADMIN'))
            .send(datosActualizacion)

        expect(respuesta.status).toBe(404)
        expect(tarifaProfesionalModel.update).not.toHaveBeenCalled()
    })

    it('debe responder 409 si se superpone con otra tarifa', async () => {
        vi.mocked(tarifaProfesionalModel.findByPk).mockResolvedValue(
            tarifaEspecialidad as never,
        )
        vi.mocked(profesionalModel.findOne).mockResolvedValue(
            profesional as never,
        )
        vi.mocked(tarifaProfesionalModel.findAll).mockResolvedValue([
            { ...tarifaEspecialidad, id: 99 },
        ] as never)

        const respuesta = await request(app)
            .put('/api/tarifas-profesional/10')
            .set('Authorization', auth('ADMIN'))
            .send(datosActualizacion)

        expect(respuesta.status).toBe(409)
        expect(tarifaProfesionalModel.update).not.toHaveBeenCalled()
    })
})

describe('DELETE /api/tarifas-profesional/:id', () => {
    it('debe responder 404 porque no existe ruta de borrado', async () => {
        const respuesta = await request(app)
            .delete('/api/tarifas-profesional/10')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(404)
        expect(tarifaProfesionalModel.destroy).not.toHaveBeenCalled()
    })
})
