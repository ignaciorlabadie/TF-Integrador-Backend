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
    subirArchivoEstudio,
    crearUrlFirmada,
    eliminarArchivoEstudio,
} from '../../src/services/storageService.js'
import {
    estudioModel,
    pacienteModel,
    simularCuentaActiva,
} from '../helpers/mocksModelos.js'
import app from '../../src/app.js'

const JWT_SECRET = 'secreto-de-prueba'

function tokenPara(id: number, rol: 'PACIENTE' | 'PROFESIONAL' | 'ADMIN') {
    return jwt.sign(
        { id, email: `${rol.toLowerCase()}@test.com`, rol },
        JWT_SECRET,
    )
}

function autenticado(rol: 'PACIENTE' | 'PROFESIONAL' | 'ADMIN', id = 1) {
    return {
        Authorization: `Bearer ${tokenPara(id, rol)}`,
    }
}

const estudioExistente = {
    id: 1,
    pacienteId: 5,
    tipo: 'Radiografía',
    fecha: '2025-03-10',
    descripcion: 'Control de rutina',
    archivoURL: null,
    paciente: {
        id: 5,
        nombre: 'Ana',
        apellido: 'Gomez',
        dni: '12345678',
    },
    autorizaciones: [],
}

beforeEach(() => {
    vi.clearAllMocks()
    simularCuentaActiva()
    vi.stubEnv('JWT_SECRET', JWT_SECRET)
})

afterEach(() => {
    vi.unstubAllEnvs()
})

describe('GET /api/estudios', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).get('/api/estudios')

        expect(respuesta.status).toBe(401)
        expect(estudioModel.findAll).not.toHaveBeenCalled()
    })

    it('debe responder 403 a un paciente', async () => {
        const respuesta = await request(app)
            .get('/api/estudios')
            .set(autenticado('PACIENTE', 1))

        expect(respuesta.status).toBe(403)
    })

    it('debe listar los estudios ordenados por fecha descendente como administrador', async () => {
        vi.mocked(estudioModel.findAll).mockResolvedValue([estudioExistente])

        const respuesta = await request(app)
            .get('/api/estudios')
            .set(autenticado('ADMIN', 99))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body).toEqual([estudioExistente])
        expect(estudioModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                order: [['fecha', 'DESC']],
            }),
        )
        expect(estudioModel.findAll).toHaveBeenCalledWith(
            expect.not.objectContaining({ where: expect.anything() }),
        )
    })

    it('debe filtrar en el backend con el parámetro busqueda', async () => {
        vi.mocked(estudioModel.findAll).mockResolvedValue([])

        const respuesta = await request(app)
            .get('/api/estudios')
            .query({ busqueda: '  radio  ' })
            .set(autenticado('ADMIN', 99))

        expect(respuesta.status).toBe(200)
        expect(estudioModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.or]: expect.arrayContaining([
                        { tipo: { [Op.iLike]: '%radio%' } },
                    ]),
                },
            }),
        )
    })

    it('debe responder 400 si la búsqueda supera los 100 caracteres', async () => {
        const respuesta = await request(app)
            .get('/api/estudios')
            .query({ busqueda: 'a'.repeat(101) })
            .set(autenticado('ADMIN', 99))

        expect(respuesta.status).toBe(400)
        expect(respuesta.body).toEqual({
            mensaje: 'La búsqueda debe ser un texto de hasta 100 caracteres',
        })
        expect(estudioModel.findAll).not.toHaveBeenCalled()
    })

    it('debe listar los estudios como profesional', async () => {
        vi.mocked(estudioModel.findAll).mockResolvedValue([])

        const respuesta = await request(app)
            .get('/api/estudios')
            .set(autenticado('PROFESIONAL', 7))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body).toEqual([])
    })
})

describe('GET /api/estudios/:id', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).get('/api/estudios/1')

        expect(respuesta.status).toBe(401)
    })

    it('debe devolver el estudio con su paciente y autorizaciones', async () => {
        vi.mocked(estudioModel.findByPk).mockResolvedValue(
            estudioExistente as never,
        )

        const respuesta = await request(app)
            .get('/api/estudios/1')
            .set(autenticado('PROFESIONAL', 7))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.id).toBe(1)
        expect(respuesta.body.paciente.dni).toBe('12345678')
        expect(estudioModel.findByPk).toHaveBeenCalledWith(
            1,
            expect.any(Object),
        )
    })

    it('debe responder 404 cuando el estudio no existe', async () => {
        vi.mocked(estudioModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .get('/api/estudios/999')
            .set(autenticado('ADMIN', 99))

        expect(respuesta.status).toBe(404)
    })
})

describe('GET /api/estudios/paciente/:pacienteId', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).get('/api/estudios/paciente/5')

        expect(respuesta.status).toBe(401)
    })

    it('debe responder 403 a un profesional', async () => {
        const respuesta = await request(app)
            .get('/api/estudios/paciente/5')
            .set(autenticado('PROFESIONAL', 7))

        expect(respuesta.status).toBe(403)
    })

    it('debe responder 404 cuando el paciente no existe', async () => {
        vi.mocked(pacienteModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .get('/api/estudios/paciente/5')
            .set(autenticado('PACIENTE', 1))

        expect(respuesta.status).toBe(404)
    })

    it('debe listar los estudios del paciente con autorizaciones vigentes', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue({ id: 5 } as never)
        vi.mocked(pacienteModel.findByPk).mockResolvedValue({
            id: 5,
            nombre: 'Ana',
        } as never)
        vi.mocked(estudioModel.findAll).mockResolvedValue([estudioExistente])

        const respuesta = await request(app)
            .get('/api/estudios/paciente/5')
            .set(autenticado('PACIENTE', 1))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body).toEqual([estudioExistente])
        expect(estudioModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { pacienteId: 5 },
                order: [['fecha', 'DESC']],
            }),
        )
    })

    it('debe combinar el paciente con el parámetro busqueda', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue({ id: 5 } as never)
        vi.mocked(pacienteModel.findByPk).mockResolvedValue({
            id: 5,
        } as never)
        vi.mocked(estudioModel.findAll).mockResolvedValue([])

        const respuesta = await request(app)
            .get('/api/estudios/paciente/5')
            .query({ busqueda: 'sangre' })
            .set(autenticado('PACIENTE', 1))

        expect(respuesta.status).toBe(200)
        expect(estudioModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.and]: [
                        { pacienteId: 5 },
                        {
                            [Op.or]: expect.arrayContaining([
                                { tipo: { [Op.iLike]: '%sangre%' } },
                            ]),
                        },
                    ],
                },
            }),
        )
    })
})

describe('POST /api/estudios', () => {
    const datosEstudio = {
        pacienteId: '5',
        tipo: 'Resonancia',
        fecha: '2025-03-11',
        descripcion: 'Control de rodilla',
    }

    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).post('/api/estudios')

        expect(respuesta.status).toBe(401)
    })

    it('debe crear el estudio para el paciente autenticado ignorando el pacienteId del body', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue({ id: 5 } as never)
        vi.mocked(pacienteModel.findByPk).mockResolvedValue({
            id: 5,
            nombre: 'Ana',
        } as never)
        vi.mocked(estudioModel.create).mockResolvedValue({
            id: 3,
            ...datosEstudio,
            pacienteId: 5,
            archivoURL: null,
        } as never)

        const respuesta = await request(app)
            .post('/api/estudios')
            .set(autenticado('PACIENTE', 1))
            .send({ ...datosEstudio, pacienteId: '999' })

        expect(respuesta.status).toBe(201)
        expect(respuesta.body.pacienteId).toBe(5)
        expect(estudioModel.create).toHaveBeenCalledWith({
            pacienteId: 5,
            tipo: 'Resonancia',
            fecha: '2025-03-11',
            descripcion: 'Control de rodilla',
            archivoURL: null,
        })
    })

    it('debe rechazar un tipo de más de 100 caracteres sin subir el archivo', async () => {
        const respuesta = await request(app)
            .post('/api/estudios')
            .set(autenticado('ADMIN', 99))
            .field({ ...datosEstudio, tipo: 'a'.repeat(101) })
            .attach('archivo', Buffer.from('%PDF-1.4'), {
                filename: 'estudio.pdf',
                contentType: 'application/pdf',
            })

        expect(respuesta.status).toBe(400)
        expect(respuesta.body.mensaje).toBe(
            'El tipo de estudio debe tener hasta 100 caracteres',
        )
        expect(subirArchivoEstudio).not.toHaveBeenCalled()
        expect(estudioModel.create).not.toHaveBeenCalled()
    })

    it('debe rechazar cuando falta el tipo de estudio', async () => {
        const respuesta = await request(app)
            .post('/api/estudios')
            .set(autenticado('ADMIN', 99))
            .send({ ...datosEstudio, tipo: '' })

        expect(respuesta.status).toBe(400)
        expect(estudioModel.create).not.toHaveBeenCalled()
    })

    it('debe rechazar cuando la fecha tiene formato inválido', async () => {
        const respuesta = await request(app)
            .post('/api/estudios')
            .set(autenticado('ADMIN', 99))
            .send({ ...datosEstudio, fecha: '11-03-2025' })

        expect(respuesta.status).toBe(400)
    })

    it('debe rechazar cuando falta la descripción', async () => {
        const respuesta = await request(app)
            .post('/api/estudios')
            .set(autenticado('ADMIN', 99))
            .send({ ...datosEstudio, descripcion: '' })

        expect(respuesta.status).toBe(400)
    })

    it('debe responder 404 cuando el paciente no existe', async () => {
        vi.mocked(pacienteModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .post('/api/estudios')
            .set(autenticado('ADMIN', 99))
            .send(datosEstudio)

        expect(respuesta.status).toBe(404)
        expect(estudioModel.create).not.toHaveBeenCalled()
    })

    it('debe crear el estudio sin archivo como administrador', async () => {
        vi.mocked(pacienteModel.findByPk).mockResolvedValue({
            id: 5,
            nombre: 'Ana',
        } as never)
        vi.mocked(estudioModel.create).mockResolvedValue({
            id: 2,
            ...datosEstudio,
            pacienteId: 5,
            archivoURL: null,
        } as never)

        const respuesta = await request(app)
            .post('/api/estudios')
            .set(autenticado('ADMIN', 99))
            .send(datosEstudio)

        expect(respuesta.status).toBe(201)
        expect(respuesta.body.id).toBe(2)
        expect(respuesta.body.archivoURL).toBeNull()
        expect(estudioModel.create).toHaveBeenCalledWith({
            pacienteId: 5,
            tipo: 'Resonancia',
            fecha: '2025-03-11',
            descripcion: 'Control de rodilla',
            archivoURL: null,
        })
    })
})

describe('PUT /api/estudios/:id/archivo', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).put('/api/estudios/1/archivo')

        expect(respuesta.status).toBe(401)
    })

    it('debe permitir a un paciente reemplazar el archivo de su estudio', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue({ id: 5 } as never)
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            ...estudioExistente,
            archivoURL: 'estudios/5/archivo.pdf',
            update: vi.fn().mockResolvedValue({
                ...estudioExistente,
                archivoURL: 'estudios/5/nuevo.pdf',
            }),
        } as never)

        const respuesta = await request(app)
            .put('/api/estudios/1/archivo')
            .set(autenticado('PACIENTE', 1))
            .attach('archivo', Buffer.from('contenido'), 'nuevo.pdf')

        expect(respuesta.status).toBe(200)
    })

    it('debe responder 400 si no se proporciona un archivo', async () => {
        const respuesta = await request(app)
            .put('/api/estudios/1/archivo')
            .set(autenticado('PROFESIONAL', 7))

        expect(respuesta.status).toBe(400)
    })

    it('debe responder 404 cuando el estudio no existe', async () => {
        vi.mocked(estudioModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .put('/api/estudios/1/archivo')
            .set(autenticado('PROFESIONAL', 7))
            .attach('archivo', Buffer.from('contenido'), 'nuevo.pdf')

        expect(respuesta.status).toBe(404)
    })

    it('debe actualizar el archivo del estudio', async () => {
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            ...estudioExistente,
            update: vi.fn().mockResolvedValue({
                ...estudioExistente,
                archivoURL: 'estudios/5/nuevo.pdf',
            }),
        } as never)

        const respuesta = await request(app)
            .put('/api/estudios/1/archivo')
            .set(autenticado('ADMIN', 99))
            .attach('archivo', Buffer.from('contenido'), 'nuevo.pdf')

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.archivoURL).toBe('estudios/5/nuevo.pdf')
        expect(subirArchivoEstudio).toHaveBeenCalled()
    })
})

describe('GET /api/estudios/:id/archivo', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).get('/api/estudios/1/archivo')

        expect(respuesta.status).toBe(401)
    })

    it('debe responder 404 cuando el estudio no existe', async () => {
        vi.mocked(estudioModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .get('/api/estudios/1/archivo')
            .set(autenticado('PROFESIONAL', 7))

        expect(respuesta.status).toBe(404)
    })

    it('debe responder 404 cuando el estudio no tiene archivo', async () => {
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            ...estudioExistente,
            archivoURL: null,
        } as never)

        const respuesta = await request(app)
            .get('/api/estudios/1/archivo')
            .set(autenticado('PROFESIONAL', 7))

        expect(respuesta.status).toBe(404)
    })

    it('debe devolver la URL firmada del archivo', async () => {
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            ...estudioExistente,
            archivoURL: 'estudios/5/archivo.pdf',
        } as never)

        const respuesta = await request(app)
            .get('/api/estudios/1/archivo')
            .set(autenticado('ADMIN', 99))

        expect(respuesta.status).toBe(200)
        expect(respuesta.body).toEqual({
            url: 'https://test.supabase.co/storage/v1/object/sign/estudios/5/archivo.pdf',
            expiresIn: 3600,
        })
        expect(crearUrlFirmada).toHaveBeenCalledWith('estudios/5/archivo.pdf')
    })
})

describe('PUT /api/estudios/:id', () => {
    const datosActualizacion = {
        tipo: 'Tomografía',
        fecha: '2025-04-15',
        descripcion: 'Control de seguimiento',
    }

    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).put('/api/estudios/1')

        expect(respuesta.status).toBe(401)
    })

    it('debe responder 403 a un profesional', async () => {
        const respuesta = await request(app)
            .put('/api/estudios/1')
            .set(autenticado('PROFESIONAL', 7))
            .send(datosActualizacion)

        expect(respuesta.status).toBe(403)
    })

    it('debe responder 404 cuando el estudio no existe', async () => {
        vi.mocked(estudioModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .put('/api/estudios/999')
            .set(autenticado('ADMIN', 99))
            .send(datosActualizacion)

        expect(respuesta.status).toBe(404)
    })

    it('debe actualizar el estudio como administrador', async () => {
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            ...estudioExistente,
            update: vi.fn().mockResolvedValue({
                ...estudioExistente,
                ...datosActualizacion,
            }),
        } as never)

        const respuesta = await request(app)
            .put('/api/estudios/1')
            .set(autenticado('ADMIN', 99))
            .send(datosActualizacion)

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.tipo).toBe('Tomografía')
    })

    it('debe permitir a un paciente actualizar su propio estudio', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue({ id: 5 } as never)
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            ...estudioExistente,
            pacienteId: 5,
            update: vi.fn().mockResolvedValue({
                ...estudioExistente,
                ...datosActualizacion,
            }),
        } as never)

        const respuesta = await request(app)
            .put('/api/estudios/1')
            .set(autenticado('PACIENTE', 1))
            .send(datosActualizacion)

        expect(respuesta.status).toBe(200)
    })

    it('debe responder 404 si el paciente intenta actualizar un estudio ajeno', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue({ id: 5 } as never)
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            ...estudioExistente,
            pacienteId: 99,
        } as never)

        const respuesta = await request(app)
            .put('/api/estudios/1')
            .set(autenticado('PACIENTE', 1))
            .send(datosActualizacion)

        expect(respuesta.status).toBe(404)
    })

    it('debe rechazar cuando falta el tipo de estudio', async () => {
        const respuesta = await request(app)
            .put('/api/estudios/1')
            .set(autenticado('ADMIN', 99))
            .send({ ...datosActualizacion, tipo: '' })

        expect(respuesta.status).toBe(400)
    })

    it('debe rechazar cuando la fecha tiene formato inválido', async () => {
        const respuesta = await request(app)
            .put('/api/estudios/1')
            .set(autenticado('ADMIN', 99))
            .send({ ...datosActualizacion, fecha: '11-03-2025' })

        expect(respuesta.status).toBe(400)
    })

    it('debe rechazar cuando falta la descripción', async () => {
        const respuesta = await request(app)
            .put('/api/estudios/1')
            .set(autenticado('ADMIN', 99))
            .send({ ...datosActualizacion, descripcion: '' })

        expect(respuesta.status).toBe(400)
    })
})

describe('PUT /api/estudios/:id - datos inválidos', () => {
    it.each([
        ['tipo de más de 100 caracteres', { tipo: 'a'.repeat(101) }],
        ['fecha null', { fecha: null }],
        ['cuerpo sin campos editables', { pacienteId: 9 }],
        ['sin cuerpo', undefined],
    ])('debe responder 400 con %s', async (_caso, cuerpo) => {
        const update = vi.fn()
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            ...estudioExistente,
            update,
        } as never)

        const respuesta = await request(app)
            .put('/api/estudios/1')
            .set(autenticado('ADMIN', 99))
            .send(cuerpo)

        expect(respuesta.status).toBe(400)
        expect(update).not.toHaveBeenCalled()
    })
})

describe('DELETE /api/estudios/:id', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).delete('/api/estudios/1')

        expect(respuesta.status).toBe(401)
    })

    it('debe responder 403 a un profesional', async () => {
        const respuesta = await request(app)
            .delete('/api/estudios/1')
            .set(autenticado('PROFESIONAL', 7))

        expect(respuesta.status).toBe(403)
    })

    it('debe responder 404 cuando el estudio no existe', async () => {
        vi.mocked(estudioModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .delete('/api/estudios/999')
            .set(autenticado('ADMIN', 99))

        expect(respuesta.status).toBe(404)
    })

    it('debe eliminar el estudio como administrador', async () => {
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            ...estudioExistente,
            archivoURL: null,
            destroy: vi.fn().mockResolvedValue(1),
        } as never)

        const respuesta = await request(app)
            .delete('/api/estudios/1')
            .set(autenticado('ADMIN', 99))

        expect(respuesta.status).toBe(200)
    })

    it('debe eliminar el archivo de storage si el estudio tiene uno', async () => {
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            ...estudioExistente,
            archivoURL: 'estudios/5/archivo.pdf',
            destroy: vi.fn().mockResolvedValue(1),
        } as never)

        const respuesta = await request(app)
            .delete('/api/estudios/1')
            .set(autenticado('ADMIN', 99))

        expect(respuesta.status).toBe(200)
        expect(eliminarArchivoEstudio).toHaveBeenCalledWith(
            'estudios/5/archivo.pdf',
        )
    })

    it('debe permitir a un paciente eliminar su propio estudio', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue({ id: 5 } as never)
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            ...estudioExistente,
            pacienteId: 5,
            archivoURL: null,
            destroy: vi.fn().mockResolvedValue(1),
        } as never)

        const respuesta = await request(app)
            .delete('/api/estudios/1')
            .set(autenticado('PACIENTE', 1))

        expect(respuesta.status).toBe(200)
    })

    it('debe responder 404 si el paciente intenta eliminar un estudio ajeno', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue({ id: 5 } as never)
        vi.mocked(estudioModel.findByPk).mockResolvedValue({
            ...estudioExistente,
            pacienteId: 99,
        } as never)

        const respuesta = await request(app)
            .delete('/api/estudios/1')
            .set(autenticado('PACIENTE', 1))

        expect(respuesta.status).toBe(404)
    })
})
