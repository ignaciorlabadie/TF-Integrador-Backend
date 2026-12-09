import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import jwt from 'jsonwebtoken'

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
    asignacionEspacioModel,
    pagoProfesionalModel,
    profesionalModel,
    simularCuentaActiva,
} from '../helpers/mocksModelos.js'
import { calculoPagoProfesionalService } from '../../src/services/calculoPagoProfesionalService.js'
import { tarifaProfesionalService } from '../../src/services/tarifaProfesionalService.js'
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

const tarifa = {
    id: 10,
    alcance: 'ESPECIALIDAD',
    especialidad: 'Kinesiología',
    profesionalId: null,
    tipoEspacio: 'GIMNASIO',
    precioPorHora: '100.00',
    fechaDesde: '2026-01-01',
    fechaHasta: null,
}

const pago = {
    id: 1,
    profesionalId: 5,
    periodo: '2026-03',
    tipoEspacio: 'GIMNASIO',
    horasCalculadas: '20.00',
    montoCalculado: '2000.00',
    montoConfirmado: '2100.50',
    comentario: 'Ajuste',
    estado: 'PAGADO',
    fechaPago: '2026-03-31',
    confirmadoPorUsuarioId: 1,
    profesional,
    confirmadoPor: {
        id: 1,
        email: 'admin@test.com',
    },
}

const datosCreacion = {
    profesionalId: 5,
    periodo: '2026-03',
    tipoEspacio: 'GIMNASIO',
    horasCalculadas: 20,
    montoCalculado: 2000,
    montoConfirmado: 2100.5,
    comentario: 'Ajuste',
    fechaPago: '2026-03-31',
}

beforeEach(() => {
    vi.resetAllMocks()
    simularCuentaActiva()
    vi.stubEnv('JWT_SECRET', JWT_SECRET)
    vi.mocked(bcrypt.hash).mockResolvedValue('hash-de-prueba' as never)
    vi.mocked(asignacionEspacioModel.findAll).mockResolvedValue([] as never)
})

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
})

describe('GET /api/pagos-profesional/calculo', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).get(
            '/api/pagos-profesional/calculo?profesionalId=5&periodo=2026-03',
        )

        expect(respuesta.status).toBe(401)
        expect(asignacionEspacioModel.findAll).not.toHaveBeenCalled()
    })

    it('debe responder 403 para PACIENTE', async () => {
        const respuesta = await request(app)
            .get(
                '/api/pagos-profesional/calculo?profesionalId=5&periodo=2026-03',
            )
            .set('Authorization', auth('PACIENTE'))

        expect(respuesta.status).toBe(403)
        expect(asignacionEspacioModel.findAll).not.toHaveBeenCalled()
    })

    it('debe responder 200 para ADMIN', async () => {
        vi.mocked(profesionalModel.findByPk).mockResolvedValue(
            profesional as never,
        )
        vi.spyOn(
            tarifaProfesionalService,
            'obtenerAplicable',
        ).mockResolvedValue(tarifa as never)

        const respuesta = await request(app)
            .get(
                '/api/pagos-profesional/calculo?profesionalId=5&periodo=2026-03',
            )
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.profesionalId).toBe(5)
        expect(respuesta.body.periodo).toBe('2026-03')
        expect(respuesta.body.items).toHaveLength(2)
        expect(respuesta.body.items[0]).toMatchObject({
            tipoEspacio: 'GIMNASIO',
            horasCalculadas: '0.00',
            montoCalculado: '0.00',
        })
    })

    it('debe forzar el profesionalId del token para PROFESIONAL', async () => {
        vi.mocked(profesionalModel.findOne).mockResolvedValue(
            profesional as never,
        )
        vi.mocked(profesionalModel.findByPk).mockResolvedValue(
            profesional as never,
        )
        vi.spyOn(
            tarifaProfesionalService,
            'obtenerAplicable',
        ).mockResolvedValue(null)

        const respuesta = await request(app)
            .get(
                '/api/pagos-profesional/calculo?profesionalId=999&periodo=2026-03&tipoEspacio=GIMNASIO',
            )
            .set('Authorization', auth('PROFESIONAL'))

        expect(respuesta.status).toBe(200)
        expect(asignacionEspacioModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({ profesionalId: 5 }),
            }),
        )
    })

    it('debe responder 400 si faltan parámetros', async () => {
        const respuesta = await request(app)
            .get('/api/pagos-profesional/calculo?profesionalId=5')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(400)
        expect(asignacionEspacioModel.findAll).not.toHaveBeenCalled()
    })
})

describe('GET /api/pagos-profesional', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).get('/api/pagos-profesional')

        expect(respuesta.status).toBe(401)
        expect(pagoProfesionalModel.findAll).not.toHaveBeenCalled()
    })

    it('debe responder 403 para PACIENTE', async () => {
        const respuesta = await request(app)
            .get('/api/pagos-profesional')
            .set('Authorization', auth('PACIENTE'))

        expect(respuesta.status).toBe(403)
        expect(pagoProfesionalModel.findAll).not.toHaveBeenCalled()
    })

    it('debe responder 200 con filtros para ADMIN', async () => {
        vi.mocked(pagoProfesionalModel.findAll).mockResolvedValue([
            pago,
        ] as never)

        const respuesta = await request(app)
            .get(
                '/api/pagos-profesional?profesionalId=5&periodo=2026-03&tipoEspacio=GIMNASIO',
            )
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body).toHaveLength(1)
        expect(respuesta.body[0].montoConfirmado).toBe('2100.50')
        expect(pagoProfesionalModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    profesionalId: 5,
                    periodo: '2026-03',
                    tipoEspacio: 'GIMNASIO',
                },
            }),
        )
    })

    it('debe forzar el profesionalId del token para PROFESIONAL', async () => {
        vi.mocked(profesionalModel.findOne).mockResolvedValue(
            profesional as never,
        )
        vi.mocked(pagoProfesionalModel.findAll).mockResolvedValue([] as never)

        const respuesta = await request(app)
            .get('/api/pagos-profesional?profesionalId=999')
            .set('Authorization', auth('PROFESIONAL'))

        expect(respuesta.status).toBe(200)
        expect(pagoProfesionalModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { profesionalId: 5 },
            }),
        )
    })
})

describe('GET /api/pagos-profesional/:id', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).get('/api/pagos-profesional/1')

        expect(respuesta.status).toBe(401)
    })

    it('debe responder 403 para PACIENTE', async () => {
        const respuesta = await request(app)
            .get('/api/pagos-profesional/1')
            .set('Authorization', auth('PACIENTE'))

        expect(respuesta.status).toBe(403)
    })

    it('debe responder 200 para ADMIN', async () => {
        vi.mocked(pagoProfesionalModel.findByPk).mockResolvedValue(
            pago as never,
        )

        const respuesta = await request(app)
            .get('/api/pagos-profesional/1')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.estado).toBe('PAGADO')
    })

    it('debe responder 200 para PROFESIONAL si el pago es suyo', async () => {
        vi.mocked(pagoProfesionalModel.findByPk).mockResolvedValue(
            pago as never,
        )
        vi.mocked(profesionalModel.findOne).mockResolvedValue(
            profesional as never,
        )

        const respuesta = await request(app)
            .get('/api/pagos-profesional/1')
            .set('Authorization', auth('PROFESIONAL'))

        expect(respuesta.status).toBe(200)
    })

    it('debe responder 403 para PROFESIONAL si el pago es ajeno', async () => {
        vi.mocked(pagoProfesionalModel.findByPk).mockResolvedValue({
            ...pago,
            profesionalId: 6,
        } as never)
        vi.mocked(profesionalModel.findOne).mockResolvedValue(
            profesional as never,
        )

        const respuesta = await request(app)
            .get('/api/pagos-profesional/1')
            .set('Authorization', auth('PROFESIONAL'))

        expect(respuesta.status).toBe(403)
    })

    it('debe responder 404 si no existe', async () => {
        vi.mocked(pagoProfesionalModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .get('/api/pagos-profesional/999')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(404)
    })
})

describe('POST /api/pagos-profesional', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app)
            .post('/api/pagos-profesional')
            .send(datosCreacion)

        expect(respuesta.status).toBe(401)
        expect(pagoProfesionalModel.create).not.toHaveBeenCalled()
    })

    it('debe responder 403 para PROFESIONAL', async () => {
        const respuesta = await request(app)
            .post('/api/pagos-profesional')
            .set('Authorization', auth('PROFESIONAL'))
            .send(datosCreacion)

        expect(respuesta.status).toBe(403)
        expect(pagoProfesionalModel.create).not.toHaveBeenCalled()
    })

    it('debe responder 201 y registrar quién confirmó', async () => {
        vi.mocked(profesionalModel.findByPk).mockResolvedValue(
            profesional as never,
        )
        vi.mocked(pagoProfesionalModel.findOne).mockResolvedValue(null)
        vi.mocked(pagoProfesionalModel.create).mockResolvedValue({
            id: 1,
        } as never)
        vi.mocked(pagoProfesionalModel.findByPk).mockResolvedValue(
            pago as never,
        )

        const respuesta = await request(app)
            .post('/api/pagos-profesional')
            .set('Authorization', auth('ADMIN'))
            .send(datosCreacion)

        expect(respuesta.status).toBe(201)
        expect(pagoProfesionalModel.create).toHaveBeenCalledWith(
            expect.objectContaining({
                profesionalId: 5,
                periodo: '2026-03',
                tipoEspacio: 'GIMNASIO',
                horasCalculadas: '20.00',
                montoCalculado: '2000.00',
                montoConfirmado: '2100.50',
                estado: 'PAGADO',
                confirmadoPorUsuarioId: 1,
            }),
        )
    })

    it('debe responder 400 con el body vacío', async () => {
        const respuesta = await request(app)
            .post('/api/pagos-profesional')
            .set('Authorization', auth('ADMIN'))
            .send({})

        expect(respuesta.status).toBe(400)
        expect(pagoProfesionalModel.create).not.toHaveBeenCalled()
    })

    it('debe responder 404 si el profesional no existe', async () => {
        vi.mocked(profesionalModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .post('/api/pagos-profesional')
            .set('Authorization', auth('ADMIN'))
            .send(datosCreacion)

        expect(respuesta.status).toBe(404)
        expect(pagoProfesionalModel.create).not.toHaveBeenCalled()
    })

    it('debe responder 409 si ya hay pago para periodo y tipo', async () => {
        vi.mocked(profesionalModel.findByPk).mockResolvedValue(
            profesional as never,
        )
        vi.mocked(pagoProfesionalModel.findOne).mockResolvedValue(pago as never)

        const respuesta = await request(app)
            .post('/api/pagos-profesional')
            .set('Authorization', auth('ADMIN'))
            .send(datosCreacion)

        expect(respuesta.status).toBe(409)
        expect(pagoProfesionalModel.create).not.toHaveBeenCalled()
    })
})

describe('PUT /api/pagos-profesional/:id', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app)
            .put('/api/pagos-profesional/1')
            .send({ montoConfirmado: 2200 })

        expect(respuesta.status).toBe(401)
        expect(pagoProfesionalModel.update).not.toHaveBeenCalled()
    })

    it('debe responder 403 para PROFESIONAL', async () => {
        const respuesta = await request(app)
            .put('/api/pagos-profesional/1')
            .set('Authorization', auth('PROFESIONAL'))
            .send({ montoConfirmado: 2200 })

        expect(respuesta.status).toBe(403)
        expect(pagoProfesionalModel.update).not.toHaveBeenCalled()
    })

    it('debe responder 200 corrigiendo solo campos permitidos', async () => {
        vi.mocked(pagoProfesionalModel.findByPk)
            .mockResolvedValueOnce(pago as never)
            .mockResolvedValueOnce(pago as never)
        vi.mocked(pagoProfesionalModel.update).mockResolvedValue([1] as never)

        const respuesta = await request(app)
            .put('/api/pagos-profesional/1')
            .set('Authorization', auth('ADMIN'))
            .send({
                montoConfirmado: 2200.5,
                comentario: 'Corregido',
                fechaPago: '2026-04-01',
            })

        expect(respuesta.status).toBe(200)
        expect(pagoProfesionalModel.update).toHaveBeenCalledWith(
            {
                montoConfirmado: '2200.50',
                comentario: 'Corregido',
                fechaPago: '2026-04-01',
            },
            { where: { id: 1 } },
        )
    })

    it('debe responder 400 con el body vacío', async () => {
        const respuesta = await request(app)
            .put('/api/pagos-profesional/1')
            .set('Authorization', auth('ADMIN'))
            .send({})

        expect(respuesta.status).toBe(400)
        expect(pagoProfesionalModel.update).not.toHaveBeenCalled()
    })

    it('debe responder 404 si el pago no existe', async () => {
        vi.mocked(pagoProfesionalModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .put('/api/pagos-profesional/999')
            .set('Authorization', auth('ADMIN'))
            .send({ montoConfirmado: 2200 })

        expect(respuesta.status).toBe(404)
        expect(pagoProfesionalModel.update).not.toHaveBeenCalled()
    })
})

describe('POST /api/pagos-profesional/:id/recalcular', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).post(
            '/api/pagos-profesional/1/recalcular',
        )

        expect(respuesta.status).toBe(401)
    })

    it('debe responder 403 para PROFESIONAL', async () => {
        const respuesta = await request(app)
            .post('/api/pagos-profesional/1/recalcular')
            .set('Authorization', auth('PROFESIONAL'))

        expect(respuesta.status).toBe(403)
    })

    it('debe responder 200 recalculando sin tocar el monto confirmado', async () => {
        vi.mocked(pagoProfesionalModel.findByPk)
            .mockResolvedValueOnce(pago as never)
            .mockResolvedValueOnce(pago as never)
        vi.mocked(pagoProfesionalModel.update).mockResolvedValue([1] as never)
        vi.spyOn(calculoPagoProfesionalService, 'calcular').mockResolvedValue({
            profesionalId: 5,
            periodo: '2026-03',
            items: [
                {
                    tipoEspacio: 'GIMNASIO',
                    horasCalculadas: '25.00',
                    montoCalculado: '2500.00',
                    tarifaAplicada: null,
                    tarifasAplicadas: [],
                    detalle: [],
                    observaciones: [],
                },
            ],
        })

        const respuesta = await request(app)
            .post('/api/pagos-profesional/1/recalcular')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(200)
        expect(pagoProfesionalModel.update).toHaveBeenCalledWith(
            {
                horasCalculadas: '25.00',
                montoCalculado: '2500.00',
            },
            { where: { id: 1 } },
        )
    })

    it('debe responder 404 si el pago no existe', async () => {
        vi.mocked(pagoProfesionalModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .post('/api/pagos-profesional/999/recalcular')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(404)
    })
})

describe('DELETE /api/pagos-profesional/:id', () => {
    it('debe responder 404 porque no existe ruta de borrado', async () => {
        const respuesta = await request(app)
            .delete('/api/pagos-profesional/1')
            .set('Authorization', auth('ADMIN'))

        expect(respuesta.status).toBe(404)
        expect(pagoProfesionalModel.destroy).not.toHaveBeenCalled()
    })
})
