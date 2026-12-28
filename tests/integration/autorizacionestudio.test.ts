import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import jwt from 'jsonwebtoken'
import { Op } from 'sequelize'

vi.mock('../../src/models/index.js', async () => {
    const mocks = await import('../helpers/mocksModelos.js')

    return mocks.modelosMock()
})

vi.mock('../../src/config/database.js', async () => {
    const mocks = await import('../helpers/mocksModelos.js')

    return { default: mocks.databaseMock() }
})

vi.mock('../../src/services/storageService.js', () => ({
    subirArchivoEstudio: vi.fn().mockResolvedValue('estudios/5/archivo.pdf'),
    crearUrlFirmada: vi.fn().mockReturnValue({
        url: 'https://test.supabase.co/storage/v1/object/sign/estudios/5/archivo.pdf',
        expiresIn: 3600,
    }),
    eliminarArchivoEstudio: vi.fn().mockResolvedValue(undefined),
}))

import {
    autorizacionEstudioModel,
    estudioModel,
    pacienteModel,
    profesionalModel,
    simularCuentaActiva,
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

beforeEach(() => {
    vi.resetAllMocks()
    simularCuentaActiva()
    vi.stubEnv('JWT_SECRET', JWT_SECRET)
})

afterEach(() => {
    vi.unstubAllEnvs()
    vi.useRealTimers()
})

describe('GET /api/autorizacionestudios', () => {
    it('debe listar las autorizaciones', async () => {
        vi.mocked(autorizacionEstudioModel.findAll).mockResolvedValue([
            { id: 1 },
            { id: 2 },
        ])

        const respuesta = await request(app)
            .get('/api/autorizacionestudios')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body).toEqual([{ id: 1 }, { id: 2 }])
    })

    it('debe filtrar en el backend con el parámetro busqueda', async () => {
        vi.mocked(autorizacionEstudioModel.findAll).mockResolvedValue([])

        const respuesta = await request(app)
            .get('/api/autorizacionestudios')
            .query({ busqueda: 'gomez' })
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(200)
        expect(autorizacionEstudioModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.or]: expect.arrayContaining([
                        { '$profesional.apellido$': { [Op.iLike]: '%gomez%' } },
                    ]),
                },
            }),
        )
    })

    it('debe limitar la búsqueda de un paciente a sus propios estudios', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue({ id: 5 } as never)
        vi.mocked(autorizacionEstudioModel.findAll).mockResolvedValue([])

        const respuesta = await request(app)
            .get('/api/autorizacionestudios')
            .query({ busqueda: 'eco' })
            .set('Authorization', auth('PACIENTE'))

        expect(respuesta.status).toBe(200)
        expect(autorizacionEstudioModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                include: expect.arrayContaining([
                    expect.objectContaining({
                        as: 'estudio',
                        where: { pacienteId: 5 },
                        required: true,
                    }),
                ]),
                where: {
                    [Op.or]: expect.arrayContaining([
                        { '$estudio.tipo$': { [Op.iLike]: '%eco%' } },
                    ]),
                },
            }),
        )
    })

    it('debe responder 400 si la búsqueda no es un texto', async () => {
        const respuesta = await request(app)
            .get('/api/autorizacionestudios?busqueda=a&busqueda=b')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(400)
        expect(autorizacionEstudioModel.findAll).not.toHaveBeenCalled()
    })
})

describe('GET /api/autorizacionestudios/:id', () => {
    it('debe devolver la autorización con 200', async () => {
        vi.mocked(autorizacionEstudioModel.findByPk).mockResolvedValue({
            id: 5,
        } as never)

        const respuesta = await request(app)
            .get('/api/autorizacionestudios/5')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.id).toBe(5)
    })

    it('debe responder 404 si no existe', async () => {
        vi.mocked(autorizacionEstudioModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .get('/api/autorizacionestudios/99')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(404)
    })
})

describe('GET /api/autorizacionestudios/:id/vigencia', () => {
    it('debe devolver la vigencia con 200', async () => {
        vi.mocked(autorizacionEstudioModel.findByPk).mockResolvedValue({
            id: 5,
            estaVigente: () => true,
            estaVencida: () => false,
        } as never)

        const respuesta = await request(app)
            .get('/api/autorizacionestudios/5/vigencia')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body).toEqual({
            id: 5,
            estaVigente: true,
            estaVencida: false,
        })
    })

    it('debe responder 404 si no existe', async () => {
        vi.mocked(autorizacionEstudioModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .get('/api/autorizacionestudios/99/vigencia')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(404)
    })
})

describe('POST /api/autorizacionestudios', () => {
    const datos = {
        estudioId: '1',
        profesionalId: '2',
        fechaAutorizacion: '2026-11-01',
        fechaVencimiento: '2026-12-01',
    }

    it('debe crear la autorización con 201', async () => {
        vi.mocked(estudioModel.findByPk).mockResolvedValue({ id: 1 } as never)
        vi.mocked(profesionalModel.findByPk).mockResolvedValue({
            id: 2,
        } as never)
        vi.mocked(autorizacionEstudioModel.findOne).mockResolvedValue(null)
        vi.mocked(autorizacionEstudioModel.create).mockResolvedValue({
            id: 10,
            ...datos,
            estado: 'DISPONIBLE',
        } as never)

        const respuesta = await request(app)
            .post('/api/autorizacionestudios')
            .set('Authorization', auth('ADMIN'))
            .send(datos)

        expect(respuesta.status).toBe(201)
        expect(respuesta.body.id).toBe(10)
        expect(respuesta.body.estado).toBe('DISPONIBLE')
    })

    it('debe crear la autorización para un paciente sobre su propio estudio', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue({ id: 5 } as never)
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            id: 1,
            pacienteId: 5,
        } as never)
        vi.mocked(profesionalModel.findByPk).mockResolvedValue({
            id: 2,
        } as never)
        vi.mocked(autorizacionEstudioModel.findOne).mockResolvedValue(null)
        vi.mocked(autorizacionEstudioModel.create).mockResolvedValue({
            id: 11,
            ...datos,
            estado: 'DISPONIBLE',
        } as never)

        const respuesta = await request(app)
            .post('/api/autorizacionestudios')
            .set('Authorization', auth('PACIENTE'))
            .send(datos)

        expect(respuesta.status).toBe(201)
        expect(respuesta.body.id).toBe(11)
    })

    it('debe responder 404 si el paciente intenta autorizar un estudio ajeno', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue({ id: 5 } as never)
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            id: 1,
            pacienteId: 99,
        } as never)

        const respuesta = await request(app)
            .post('/api/autorizacionestudios')
            .set('Authorization', auth('PACIENTE'))
            .send(datos)

        expect(respuesta.status).toBe(404)
        expect(autorizacionEstudioModel.create).not.toHaveBeenCalled()
    })

    it('debe responder 400 si la fecha de autorización es inválida', async () => {
        const respuesta = await request(app)
            .post('/api/autorizacionestudios')
            .set('Authorization', auth('ADMIN'))
            .send({ ...datos, fechaAutorizacion: 'invalida' })

        expect(respuesta.status).toBe(400)
    })

    it('debe responder 400 si el vencimiento es anterior a la autorización', async () => {
        const respuesta = await request(app)
            .post('/api/autorizacionestudios')
            .set('Authorization', auth('ADMIN'))
            .send({
                ...datos,
                fechaAutorizacion: '2026-12-01',
                fechaVencimiento: '2026-11-01',
            })

        expect(respuesta.status).toBe(400)
    })

    it('debe responder 404 si el estudio no existe', async () => {
        vi.mocked(estudioModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .post('/api/autorizacionestudios')
            .set('Authorization', auth('ADMIN'))
            .send(datos)

        expect(respuesta.status).toBe(404)
    })

    it('debe responder 404 si el profesional no existe', async () => {
        vi.mocked(estudioModel.findByPk).mockResolvedValue({ id: 1 } as never)
        vi.mocked(profesionalModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .post('/api/autorizacionestudios')
            .set('Authorization', auth('ADMIN'))
            .send(datos)

        expect(respuesta.status).toBe(404)
    })

    it('debe responder 409 si ya existe una autorización vigente', async () => {
        vi.useFakeTimers()
        vi.setSystemTime(new Date('2026-11-07T10:00:00.000Z'))

        vi.mocked(estudioModel.findByPk).mockResolvedValue({ id: 1 } as never)
        vi.mocked(profesionalModel.findByPk).mockResolvedValue({
            id: 2,
        } as never)
        vi.mocked(autorizacionEstudioModel.findOne).mockResolvedValue({
            id: 1,
        } as never)

        const respuesta = await request(app)
            .post('/api/autorizacionestudios')
            .set('Authorization', auth('ADMIN'))
            .send(datos)

        expect(respuesta.status).toBe(409)
    })
})

describe('PATCH /api/autorizacionestudios/:id/revocar', () => {
    it('debe revocar la autorización con 200', async () => {
        const instancia = {
            id: 5,
            revocarProfesional: vi.fn(),
            save: vi.fn().mockResolvedValue({ id: 5, estado: 'VENCIDO' }),
        }
        vi.mocked(autorizacionEstudioModel.findByPk).mockResolvedValue(
            instancia as never,
        )

        const respuesta = await request(app)
            .patch('/api/autorizacionestudios/5/revocar')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.estado).toBe('VENCIDO')
    })

    it('debe permitir a un paciente revocar su propia autorización', async () => {
        const instancia = {
            id: 5,
            estudioId: 1,
            revocarProfesional: vi.fn(),
            save: vi.fn().mockResolvedValue({ id: 5, estado: 'VENCIDO' }),
        }
        vi.mocked(autorizacionEstudioModel.findByPk).mockResolvedValue(
            instancia as never,
        )
        vi.mocked(pacienteModel.findOne).mockResolvedValue({ id: 5 } as never)
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            id: 1,
            pacienteId: 5,
        } as never)

        const respuesta = await request(app)
            .patch('/api/autorizacionestudios/5/revocar')
            .set('Authorization', auth('PACIENTE'))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.estado).toBe('VENCIDO')
    })

    it('debe responder 404 si el paciente intenta revocar una autorización ajena', async () => {
        const instancia = {
            id: 5,
            estudioId: 1,
            revocarProfesional: vi.fn(),
            save: vi.fn(),
        }
        vi.mocked(autorizacionEstudioModel.findByPk).mockResolvedValue(
            instancia as never,
        )
        vi.mocked(pacienteModel.findOne).mockResolvedValue({ id: 5 } as never)
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            id: 1,
            pacienteId: 99,
        } as never)

        const respuesta = await request(app)
            .patch('/api/autorizacionestudios/5/revocar')
            .set('Authorization', auth('PACIENTE'))

        expect(respuesta.status).toBe(404)
        expect(instancia.revocarProfesional).not.toHaveBeenCalled()
    })

    it('debe responder 404 si no existe', async () => {
        vi.mocked(autorizacionEstudioModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .patch('/api/autorizacionestudios/99/revocar')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(404)
    })
})

describe('Acceso a /api/autorizacionestudios', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).get('/api/autorizacionestudios')

        expect(respuesta.status).toBe(401)
    })

    it('debe permitir el acceso a un paciente', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue({ id: 5 } as never)
        vi.mocked(autorizacionEstudioModel.findAll).mockResolvedValue([])

        const respuesta = await request(app)
            .get('/api/autorizacionestudios')
            .set('Authorization', auth('PACIENTE'))

        expect(respuesta.status).toBe(200)
    })

    it('debe permitir el acceso a un profesional', async () => {
        vi.mocked(autorizacionEstudioModel.findAll).mockResolvedValue([])

        const respuesta = await request(app)
            .get('/api/autorizacionestudios')
            .set('Authorization', auth('PROFESIONAL'))

        expect(respuesta.status).toBe(200)
    })
})

describe('PUT /api/autorizacionestudios/:id', () => {
    const datosActualizacion = {
        fechaAutorizacion: '2026-11-02',
        fechaVencimiento: '2026-12-02',
        estado: 'DISPONIBLE',
        profesionalId: '2',
    }

    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).put('/api/autorizacionestudios/5')

        expect(respuesta.status).toBe(401)
    })

    it('debe responder 403 a un profesional', async () => {
        const respuesta = await request(app)
            .put('/api/autorizacionestudios/5')
            .set('Authorization', auth('PROFESIONAL'))
            .send(datosActualizacion)

        expect(respuesta.status).toBe(403)
    })

    it('debe responder 404 cuando la autorización no existe', async () => {
        vi.mocked(autorizacionEstudioModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .put('/api/autorizacionestudios/99')
            .set('Authorization', auth('ADMIN'))
            .send(datosActualizacion)

        expect(respuesta.status).toBe(404)
    })

    it('debe actualizar la autorización como administrador', async () => {
        vi.mocked(autorizacionEstudioModel.findByPk).mockResolvedValue({
            id: 5,
            estudioId: 1,
            update: vi.fn().mockResolvedValue({
                id: 5,
                ...datosActualizacion,
            }),
        } as never)
        vi.mocked(profesionalModel.findByPk).mockResolvedValue({
            id: 2,
        } as never)

        const respuesta = await request(app)
            .put('/api/autorizacionestudios/5')
            .set('Authorization', auth('ADMIN'))
            .send(datosActualizacion)

        expect(respuesta.status).toBe(200)
    })

    it('debe permitir a un paciente actualizar su propia autorización', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue({ id: 5 } as never)
        vi.mocked(autorizacionEstudioModel.findByPk).mockResolvedValue({
            id: 5,
            estudioId: 1,
            update: vi.fn().mockResolvedValue({
                id: 5,
                ...datosActualizacion,
            }),
        } as never)
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            id: 1,
            pacienteId: 5,
        } as never)
        vi.mocked(profesionalModel.findByPk).mockResolvedValue({
            id: 2,
        } as never)

        const respuesta = await request(app)
            .put('/api/autorizacionestudios/5')
            .set('Authorization', auth('PACIENTE'))
            .send(datosActualizacion)

        expect(respuesta.status).toBe(200)
    })

    it('debe responder 404 si el paciente intenta actualizar una autorización ajena', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue({ id: 5 } as never)
        vi.mocked(autorizacionEstudioModel.findByPk).mockResolvedValue({
            id: 5,
            estudioId: 1,
        } as never)
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            id: 1,
            pacienteId: 99,
        } as never)

        const respuesta = await request(app)
            .put('/api/autorizacionestudios/5')
            .set('Authorization', auth('PACIENTE'))
            .send(datosActualizacion)

        expect(respuesta.status).toBe(404)
    })

    it('debe rechazar si la fecha de vencimiento es anterior a la de autorización', async () => {
        vi.mocked(autorizacionEstudioModel.findByPk).mockResolvedValue({
            id: 5,
            estudioId: 1,
            update: vi.fn(),
        } as never)

        const respuesta = await request(app)
            .put('/api/autorizacionestudios/5')
            .set('Authorization', auth('ADMIN'))
            .send({
                ...datosActualizacion,
                fechaAutorizacion: '2026-12-01',
                fechaVencimiento: '2026-11-01',
            })

        expect(respuesta.status).toBe(400)
    })
})

describe('PUT /api/autorizacionestudios/:id - validaciones y duplicados', () => {
    const update = vi.fn()

    function simularAutorizacion(datos: Record<string, unknown> = {}) {
        vi.mocked(autorizacionEstudioModel.findByPk).mockResolvedValue({
            id: 5,
            estudioId: 1,
            profesionalId: 2,
            fechaAutorizacion: '2026-01-01',
            fechaVencimiento: '2099-12-31',
            estado: 'DISPONIBLE',
            update,
            ...datos,
        } as never)
    }

    function actualizar(cuerpo?: object) {
        return request(app)
            .put('/api/autorizacionestudios/5')
            .set('Authorization', auth('ADMIN'))
            .send(cuerpo)
    }

    it.each([
        ['estado inexistente', { estado: 'REVOCADO' }],
        ['estado null', { estado: null }],
        ['profesionalId no numérico', { profesionalId: 'abc' }],
        ['profesionalId null', { profesionalId: null }],
        ['fechaAutorizacion null', { fechaAutorizacion: null }],
        ['fechaVencimiento null', { fechaVencimiento: null }],
        ['cuerpo sin campos editables', { estudioId: 9 }],
        ['sin cuerpo', undefined],
    ])('debe responder 400 con %s', async (_caso, cuerpo) => {
        simularAutorizacion()

        const respuesta = await actualizar(cuerpo)

        expect(respuesta.status).toBe(400)
        expect(update).not.toHaveBeenCalled()
    })

    it('debe responder 409 si al reactivarla ya hay otra vigente', async () => {
        simularAutorizacion({ estado: 'VENCIDO' })
        vi.mocked(autorizacionEstudioModel.findOne).mockResolvedValue({
            id: 6,
        } as never)

        const respuesta = await actualizar({ estado: 'DISPONIBLE' })

        expect(respuesta.status).toBe(409)
        expect(update).not.toHaveBeenCalled()
        expect(autorizacionEstudioModel.findOne).toHaveBeenCalledWith({
            where: expect.objectContaining({
                estudioId: 1,
                profesionalId: 2,
                id: { [Op.ne]: 5 },
            }),
        })
    })

    it('no debe buscar duplicados si queda vencida', async () => {
        simularAutorizacion()
        update.mockResolvedValue({ id: 5, estado: 'VENCIDO' })

        const respuesta = await actualizar({ estado: 'VENCIDO' })

        expect(respuesta.status).toBe(200)
        expect(autorizacionEstudioModel.findOne).not.toHaveBeenCalled()
        expect(update).toHaveBeenCalledWith({ estado: 'VENCIDO' })
    })
})

describe('DELETE /api/autorizacionestudios/:id', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).delete(
            '/api/autorizacionestudios/5',
        )

        expect(respuesta.status).toBe(401)
    })

    it('debe responder 403 a un profesional', async () => {
        const respuesta = await request(app)
            .delete('/api/autorizacionestudios/5')
            .set('Authorization', auth('PROFESIONAL'))

        expect(respuesta.status).toBe(403)
    })

    it('debe responder 404 cuando la autorización no existe', async () => {
        vi.mocked(autorizacionEstudioModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .delete('/api/autorizacionestudios/99')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(404)
    })

    it('debe eliminar la autorización como administrador', async () => {
        vi.mocked(autorizacionEstudioModel.findByPk).mockResolvedValue({
            id: 5,
            destroy: vi.fn().mockResolvedValue(1),
        } as never)

        const respuesta = await request(app)
            .delete('/api/autorizacionestudios/5')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(200)
    })

    it('debe permitir a un paciente eliminar su propia autorización', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue({ id: 5 } as never)
        vi.mocked(autorizacionEstudioModel.findByPk).mockResolvedValue({
            id: 5,
            estudioId: 1,
            destroy: vi.fn().mockResolvedValue(1),
        } as never)
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            id: 1,
            pacienteId: 5,
        } as never)

        const respuesta = await request(app)
            .delete('/api/autorizacionestudios/5')
            .set('Authorization', auth('PACIENTE'))

        expect(respuesta.status).toBe(200)
    })

    it('debe responder 404 si el paciente intenta eliminar una autorización ajena', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue({ id: 5 } as never)
        vi.mocked(autorizacionEstudioModel.findByPk).mockResolvedValue({
            id: 5,
            estudioId: 1,
        } as never)
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            id: 1,
            pacienteId: 99,
        } as never)

        const respuesta = await request(app)
            .delete('/api/autorizacionestudios/5')
            .set('Authorization', auth('PACIENTE'))

        expect(respuesta.status).toBe(404)
    })
})
