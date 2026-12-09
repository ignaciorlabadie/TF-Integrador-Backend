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

vi.mock('../../src/services/emailService.js', () => ({
    enviarEmailBienvenida: vi.fn(),
    enviarEmailVerificacion: vi.fn(),
    enviarEmailRecuperacion: vi.fn(),
    enviarEmailTurnoCreado: vi.fn(),
    enviarEmailTurnoCancelado: vi.fn(),
}))

import bcrypt from 'bcryptjs'
import { usuarioModel, simularCuentaActiva } from '../helpers/mocksModelos.js'
import {
    enviarEmailBienvenida,
    enviarEmailVerificacion,
} from '../../src/services/emailService.js'
import { MENSAJES } from '../../src/errors/mensajes.js'
import app from '../../src/app.js'

const JWT_SECRET = 'secreto-de-prueba'

function tokenPara(id: number, rol: 'PACIENTE' | 'PROFESIONAL' | 'ADMIN') {
    return jwt.sign(
        { id, email: `${rol.toLowerCase()}@test.com`, rol },
        JWT_SECRET,
    )
}

beforeEach(() => {
    vi.resetAllMocks()
    simularCuentaActiva()
    vi.stubEnv('JWT_SECRET', JWT_SECRET)
    vi.mocked(bcrypt.hash).mockResolvedValue('hash-de-prueba' as never)
    vi.mocked(enviarEmailBienvenida).mockResolvedValue(undefined)
    vi.mocked(enviarEmailVerificacion).mockResolvedValue(undefined)
})

afterEach(() => {
    vi.unstubAllEnvs()
})

describe('POST /usuarios', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).post('/api/usuarios').send({
            email: 'profesional@test.com',
            password: 'Password123',
            rol: 'PROFESIONAL',
        })

        expect(respuesta.status).toBe(401)
        expect(usuarioModel.create).not.toHaveBeenCalled()
    })

    it('debe responder 403 a un paciente', async () => {
        const respuesta = await request(app)
            .post('/api/usuarios')
            .set('Authorization', `Bearer ${tokenPara(1, 'PACIENTE')}`)
            .send({
                email: 'profesional@test.com',
                password: 'Password123',
                rol: 'PROFESIONAL',
            })

        expect(respuesta.status).toBe(403)
        expect(usuarioModel.create).not.toHaveBeenCalled()
    })

    it('debe crear un profesional como administrador', async () => {
        vi.mocked(usuarioModel.findOne).mockResolvedValue(null)
        vi.mocked(usuarioModel.create).mockResolvedValue({
            id: 1,
            email: 'profesional@test.com',
            rol: 'PROFESIONAL',
            activo: true,
        } as never)

        const respuesta = await request(app)
            .post('/api/usuarios')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send({
                email: 'profesional@test.com',
                password: 'Password123',
                rol: 'PROFESIONAL',
            })

        expect(respuesta.status).toBe(201)
        expect(respuesta.body).toEqual({
            id: 1,
            email: 'profesional@test.com',
            rol: 'PROFESIONAL',
            activo: true,
        })

        expect(enviarEmailBienvenida).toHaveBeenCalledWith(
            'profesional@test.com',
            expect.stringMatching(/^[a-f0-9]{64}$/),
        )
        expect(usuarioModel.create).toHaveBeenCalledWith(
            expect.objectContaining({ emailVerificado: false }),
            {},
        )
    })

    it('debe rechazar el alta de un paciente', async () => {
        const respuesta = await request(app)
            .post('/api/usuarios')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send({
                email: 'paciente@test.com',
                password: 'Password123',
                rol: 'PACIENTE',
            })

        expect(respuesta.status).toBe(400)
        expect(usuarioModel.create).not.toHaveBeenCalled()
    })

    it('debe rechazar un rol inválido', async () => {
        const respuesta = await request(app)
            .post('/api/usuarios')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send({
                email: 'usuario@test.com',
                password: 'Password123',
                rol: 'SUPERVISOR',
            })

        expect(respuesta.status).toBe(400)
        expect(usuarioModel.create).not.toHaveBeenCalled()
    })

    it('debe rechazar un email inválido', async () => {
        const respuesta = await request(app)
            .post('/api/usuarios')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send({
                email: 'no-es-un-email',
                password: 'Password123',
                rol: 'PROFESIONAL',
            })

        expect(respuesta.status).toBe(400)
        expect(usuarioModel.create).not.toHaveBeenCalled()
    })

    it('debe rechazar una contraseña corta', async () => {
        const respuesta = await request(app)
            .post('/api/usuarios')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send({
                email: 'profesional@test.com',
                password: 'corta',
                rol: 'PROFESIONAL',
            })

        expect(respuesta.status).toBe(400)
    })

    it('debe rechazar un email ya registrado', async () => {
        vi.mocked(usuarioModel.findOne).mockResolvedValue({
            id: 1,
            email: 'profesional@test.com',
        } as never)

        const respuesta = await request(app)
            .post('/api/usuarios')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send({
                email: 'profesional@test.com',
                password: 'Password123',
                rol: 'PROFESIONAL',
            })

        expect(respuesta.status).toBe(409)
        expect(usuarioModel.create).not.toHaveBeenCalled()
    })
})

describe('GET /usuarios', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).get('/api/usuarios')

        expect(respuesta.status).toBe(401)
    })

    it('debe responder 403 a un paciente', async () => {
        const respuesta = await request(app)
            .get('/api/usuarios')
            .set('Authorization', `Bearer ${tokenPara(1, 'PACIENTE')}`)

        expect(respuesta.status).toBe(403)
    })

    it('debe responder 401 si la cuenta del token fue desactivada', async () => {
        vi.mocked(usuarioModel.count).mockResolvedValue(0)

        const respuesta = await request(app)
            .get('/api/usuarios')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(401)
        expect(respuesta.body).toEqual({ mensaje: MENSAJES.CUENTA_INACTIVA })
        expect(usuarioModel.findAll).not.toHaveBeenCalled()
    })

    it('debe listar usuarios a un administrador', async () => {
        vi.mocked(usuarioModel.findAll).mockResolvedValue([])

        const respuesta = await request(app)
            .get('/api/usuarios')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(200)
        expect(respuesta.body).toEqual([])
    })

    it('debe filtrar en la base cuando llega busqueda', async () => {
        vi.mocked(usuarioModel.findAll).mockResolvedValue([])

        const respuesta = await request(app)
            .get('/api/usuarios?busqueda=clinica')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(200)
        expect(usuarioModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.or]: expect.arrayContaining([
                        { email: { [Op.iLike]: '%clinica%' } },
                    ]),
                },
                order: [['id', 'ASC']],
            }),
        )
    })

    it('debe responder 400 si la búsqueda llega repetida', async () => {
        const respuesta = await request(app)
            .get('/api/usuarios?busqueda=a&busqueda=b')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(400)
        expect(respuesta.body).toHaveProperty('mensaje')
        expect(usuarioModel.findAll).not.toHaveBeenCalled()
    })
})

describe('GET /api/usuarios/:id', () => {
    it('debe permitir al propio usuario ver su perfil', async () => {
        vi.mocked(usuarioModel.findByPk).mockResolvedValue({
            id: 1,
            email: 'paciente@test.com',
            rol: 'PACIENTE',
            activo: true,
        } as never)

        const respuesta = await request(app)
            .get('/api/usuarios/1')
            .set('Authorization', `Bearer ${tokenPara(1, 'PACIENTE')}`)

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.id).toBe(1)
    })

    it('debe impedir que un paciente vea a otro usuario', async () => {
        const respuesta = await request(app)
            .get('/api/usuarios/2')
            .set('Authorization', `Bearer ${tokenPara(1, 'PACIENTE')}`)

        expect(respuesta.status).toBe(403)
        expect(usuarioModel.findByPk).not.toHaveBeenCalled()
    })

    it('debe permitir a un administrador ver cualquier usuario', async () => {
        vi.mocked(usuarioModel.findByPk).mockResolvedValue({
            id: 2,
            email: 'otro@test.com',
            rol: 'PACIENTE',
            activo: true,
        } as never)

        const respuesta = await request(app)
            .get('/api/usuarios/2')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(200)
    })
})

describe('PUT /api/usuarios/:id', () => {
    it('debe permitir al propio usuario cambiar su contraseña', async () => {
        const usuario = {
            id: 1,
            email: 'paciente@test.com',
            password: 'hash-viejo',
            rol: 'PACIENTE',
            activo: true,
            save: vi.fn(),
        }

        vi.mocked(usuarioModel.findByPk).mockResolvedValue(usuario as never)
        vi.mocked(bcrypt.compare).mockResolvedValue(true as never)

        const respuesta = await request(app)
            .put('/api/usuarios/1')
            .set('Authorization', `Bearer ${tokenPara(1, 'PACIENTE')}`)
            .send({
                password: 'nueva-clave-123',
                passwordActual: 'Password123',
            })

        expect(respuesta.status).toBe(200)
        expect(bcrypt.compare).toHaveBeenCalledWith('Password123', 'hash-viejo')
        expect(usuario.save).toHaveBeenCalled()
    })

    it('debe enviar el email de verificación al cambiar el email', async () => {
        const usuario = {
            id: 2,
            email: 'otro@test.com',
            password: 'hash-viejo',
            rol: 'PROFESIONAL',
            activo: true,
            emailVerificado: true,
            save: vi.fn(),
        }

        vi.mocked(usuarioModel.findByPk).mockResolvedValue(usuario as never)
        vi.mocked(usuarioModel.findOne).mockResolvedValue(null)

        const respuesta = await request(app)
            .put('/api/usuarios/2')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send({ email: 'Nuevo@Test.com' })

        expect(respuesta.status).toBe(200)
        expect(usuario.emailVerificado).toBe(false)
        expect(enviarEmailVerificacion).toHaveBeenCalledWith(
            'nuevo@test.com',
            expect.any(String),
        )
    })

    it('debe responder 400 si el propio usuario no envía la contraseña actual', async () => {
        const respuesta = await request(app)
            .put('/api/usuarios/1')
            .set('Authorization', `Bearer ${tokenPara(1, 'PACIENTE')}`)
            .send({ email: 'nuevo@test.com' })

        expect(respuesta.status).toBe(400)
        expect(respuesta.body).toEqual({
            mensaje: MENSAJES.PASSWORD_ACTUAL_REQUERIDA,
        })
        expect(usuarioModel.findByPk).not.toHaveBeenCalled()
    })

    it('debe responder 400 si la contraseña actual es incorrecta', async () => {
        const usuario = {
            id: 1,
            email: 'paciente@test.com',
            password: 'hash-viejo',
            rol: 'PACIENTE',
            activo: true,
            save: vi.fn(),
        }

        vi.mocked(usuarioModel.findByPk).mockResolvedValue(usuario as never)
        vi.mocked(bcrypt.compare).mockResolvedValue(false as never)

        const respuesta = await request(app)
            .put('/api/usuarios/1')
            .set('Authorization', `Bearer ${tokenPara(1, 'PACIENTE')}`)
            .send({ password: 'nueva-clave-123', passwordActual: 'equivocada' })

        expect(respuesta.status).toBe(400)
        expect(respuesta.body).toEqual({
            mensaje: MENSAJES.PASSWORD_ACTUAL_INCORRECTA,
        })
        expect(usuario.save).not.toHaveBeenCalled()
    })

    it('no debe pedir la contraseña actual a un admin que edita otra cuenta', async () => {
        const usuario = {
            id: 2,
            email: 'otro@test.com',
            password: 'hash-viejo',
            rol: 'PACIENTE',
            activo: true,
            save: vi.fn(),
        }

        vi.mocked(usuarioModel.findByPk).mockResolvedValue(usuario as never)

        const respuesta = await request(app)
            .put('/api/usuarios/2')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send({ password: 'nueva-clave-123' })

        expect(respuesta.status).toBe(200)
        expect(bcrypt.compare).not.toHaveBeenCalled()
        expect(usuario.save).toHaveBeenCalled()
    })

    it('debe impedir que un usuario no admin modifique el campo activo', async () => {
        const respuesta = await request(app)
            .put('/api/usuarios/1')
            .set('Authorization', `Bearer ${tokenPara(1, 'PACIENTE')}`)
            .send({ activo: false })

        expect(respuesta.status).toBe(403)
    })
})

describe('PATCH /api/usuarios/:id/desactivar', () => {
    it('debe desactivar un usuario como administrador', async () => {
        const usuario = {
            id: 1,
            email: 'paciente@test.com',
            activo: true,
            save: vi.fn(),
        }

        vi.mocked(usuarioModel.findByPk).mockResolvedValue(usuario as never)

        const respuesta = await request(app)
            .patch('/api/usuarios/1/desactivar')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(200)
        expect(usuario.save).toHaveBeenCalled()
    })
})

describe('PATCH /api/usuarios/:id/desactivar (cuenta propia)', () => {
    it('debe impedir que un administrador se desactive a sí mismo', async () => {
        const respuesta = await request(app)
            .patch('/api/usuarios/99/desactivar')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(409)
        expect(respuesta.body).toEqual({
            mensaje: MENSAJES.NO_PUEDE_DESACTIVARSE,
        })
        expect(usuarioModel.findByPk).not.toHaveBeenCalled()
    })

    it('debe impedir que un administrador ponga activo=false en su cuenta', async () => {
        const respuesta = await request(app)
            .put('/api/usuarios/99')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send({ activo: false })

        expect(respuesta.status).toBe(409)
        expect(respuesta.body).toEqual({
            mensaje: MENSAJES.NO_PUEDE_DESACTIVARSE,
        })
    })
})

describe('PATCH /api/usuarios/:id/reactivar', () => {
    it('debe reactivar un usuario como administrador', async () => {
        const usuario = {
            id: 1,
            email: 'paciente@test.com',
            activo: false,
            save: vi.fn(),
        }

        vi.mocked(usuarioModel.findByPk).mockResolvedValue(usuario as never)

        const respuesta = await request(app)
            .patch('/api/usuarios/1/reactivar')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(200)
        expect(usuario.save).toHaveBeenCalled()
    })
})

describe('GET /api/roles', () => {
    it('debe listar los roles disponibles', async () => {
        const respuesta = await request(app).get('/api/roles')

        expect(respuesta.status).toBe(200)
        expect(respuesta.body).toEqual(['PACIENTE', 'PROFESIONAL', 'ADMIN'])
    })
})

describe('GET /api/usuarios/email/:email', () => {
    it('debe responder 403 a un paciente', async () => {
        const respuesta = await request(app)
            .get('/api/usuarios/email/profesional@test.com')
            .set('Authorization', `Bearer ${tokenPara(1, 'PACIENTE')}`)

        expect(respuesta.status).toBe(403)
        expect(usuarioModel.findOne).not.toHaveBeenCalled()
    })

    it('debe rechazar un email vacío', async () => {
        const respuesta = await request(app)
            .get('/api/usuarios/email/%20')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(400)
        expect(usuarioModel.findOne).not.toHaveBeenCalled()
    })

    it('debe responder 404 si no existe', async () => {
        vi.mocked(usuarioModel.findOne).mockResolvedValue(null)

        const respuesta = await request(app)
            .get('/api/usuarios/email/inexistente@test.com')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(404)
    })

    it('debe devolver el usuario encontrado', async () => {
        vi.mocked(usuarioModel.findOne).mockResolvedValue({
            id: 1,
            email: 'profesional@test.com',
            rol: 'PROFESIONAL',
            activo: true,
        } as never)

        const respuesta = await request(app)
            .get('/api/usuarios/email/profesional@test.com')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.email).toBe('profesional@test.com')
    })
})

describe('GET /api/usuarios/:id (validaciones)', () => {
    it('debe responder 400 ante un ID inválido', async () => {
        const respuesta = await request(app)
            .get('/api/usuarios/abc')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(400)
        expect(usuarioModel.findByPk).not.toHaveBeenCalled()
    })

    it('debe responder 404 si no existe', async () => {
        vi.mocked(usuarioModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .get('/api/usuarios/999')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(404)
    })
})

describe('PUT /api/usuarios/:id (validaciones)', () => {
    it('debe rechazar una actualización sin datos', async () => {
        const respuesta = await request(app)
            .put('/api/usuarios/1')
            .set('Authorization', `Bearer ${tokenPara(1, 'PACIENTE')}`)
            .send({})

        expect(respuesta.status).toBe(400)
        expect(usuarioModel.findByPk).not.toHaveBeenCalled()
    })

    it('debe rechazar un email inválido', async () => {
        const respuesta = await request(app)
            .put('/api/usuarios/1')
            .set('Authorization', `Bearer ${tokenPara(1, 'PACIENTE')}`)
            .send({ email: 'no-es-un-email' })

        expect(respuesta.status).toBe(400)
        expect(usuarioModel.findByPk).not.toHaveBeenCalled()
    })

    it('debe responder 409 si el email pertenece a otro usuario', async () => {
        vi.mocked(usuarioModel.findByPk).mockResolvedValueOnce({
            id: 1,
            email: 'paciente@test.com',
            activo: true,
            save: vi.fn(),
        } as never)
        vi.mocked(bcrypt.compare).mockResolvedValue(true as never)
        vi.mocked(usuarioModel.findOne).mockResolvedValue({
            id: 2,
            email: 'otro@test.com',
        } as never)

        const respuesta = await request(app)
            .put('/api/usuarios/1')
            .set('Authorization', `Bearer ${tokenPara(1, 'PACIENTE')}`)
            .send({ email: 'otro@test.com', passwordActual: 'Password123' })

        expect(respuesta.status).toBe(409)
    })

    it('debe responder 404 si no existe', async () => {
        vi.mocked(usuarioModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .put('/api/usuarios/999')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send({ activo: false })

        expect(respuesta.status).toBe(404)
    })

    it('debe permitir a un administrador cambiar el estado', async () => {
        const usuario = {
            id: 1,
            email: 'paciente@test.com',
            activo: true,
            save: vi.fn(),
        }

        vi.mocked(usuarioModel.findByPk)
            .mockResolvedValueOnce(usuario as never)
            .mockResolvedValueOnce({
                ...usuario,
                activo: false,
            } as never)

        const respuesta = await request(app)
            .put('/api/usuarios/1')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send({ activo: false })

        expect(respuesta.status).toBe(200)
        expect(usuario.save).toHaveBeenCalled()
        expect(respuesta.body.activo).toBe(false)
    })
})

describe('PATCH /api/usuarios/:id/desactivar (validaciones)', () => {
    it('debe responder 403 a un no administrador', async () => {
        const respuesta = await request(app)
            .patch('/api/usuarios/1/desactivar')
            .set('Authorization', `Bearer ${tokenPara(1, 'PROFESIONAL')}`)

        expect(respuesta.status).toBe(403)
    })

    it('debe responder 404 si no existe', async () => {
        vi.mocked(usuarioModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .patch('/api/usuarios/999/desactivar')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(404)
    })

    it('debe responder 409 si ya está desactivado', async () => {
        vi.mocked(usuarioModel.findByPk).mockResolvedValue({
            id: 1,
            activo: false,
            save: vi.fn(),
        } as never)

        const respuesta = await request(app)
            .patch('/api/usuarios/1/desactivar')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(409)
    })
})

describe('PATCH /api/usuarios/:id/reactivar (validaciones)', () => {
    it('debe responder 403 a un no administrador', async () => {
        const respuesta = await request(app)
            .patch('/api/usuarios/1/reactivar')
            .set('Authorization', `Bearer ${tokenPara(1, 'PROFESIONAL')}`)

        expect(respuesta.status).toBe(403)
    })

    it('debe responder 404 si no existe', async () => {
        vi.mocked(usuarioModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .patch('/api/usuarios/999/reactivar')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(404)
    })

    it('debe responder 409 si ya está activo', async () => {
        vi.mocked(usuarioModel.findByPk).mockResolvedValue({
            id: 1,
            activo: true,
            save: vi.fn(),
        } as never)

        const respuesta = await request(app)
            .patch('/api/usuarios/1/reactivar')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(409)
    })
})
