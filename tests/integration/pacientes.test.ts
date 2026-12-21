import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import { Op } from 'sequelize'

vi.mock('../../src/models/index.js', async () => {
    const mocks = await import('../helpers/mocksModelos.js')

    return mocks.modelosMock()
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
import jwt from 'jsonwebtoken'
import {
    estudioModel,
    pacienteModel,
    transactionMock,
    turnoModel,
    usuarioModel,
    simularCuentaActiva,
} from '../helpers/mocksModelos.js'
import { enviarEmailBienvenida } from '../../src/services/emailService.js'
import app from '../../src/app.js'

const JWT_SECRET = 'secreto-de-prueba'

function tokenPara(id: number, rol: 'PACIENTE' | 'PROFESIONAL' | 'ADMIN') {
    return jwt.sign(
        { id, email: `${rol.toLowerCase()}@test.com`, rol },
        JWT_SECRET,
    )
}

const pacienteConUsuario = {
    id: 3,
    usuarioId: 10,
    nombre: 'Ana',
    apellido: 'Gomez',
    dni: '12345678',
    telefono: '+5491112345678',
    fechaNacimiento: '1990-05-14',
    direccion: 'Calle Falsa 123',
    usuario: {
        id: 10,
        email: 'paciente@test.com',
        rol: 'PACIENTE',
        activo: true,
    },
}

const datosPaciente = {
    email: 'paciente@test.com',
    password: 'Password123',
    nombre: 'Ana',
    apellido: 'Gomez',
    dni: '12345678',
    telefono: '+5491112345678',
    fechaNacimiento: '1990-05-14',
    direccion: 'Calle Falsa 123',
}

beforeEach(() => {
    vi.resetAllMocks()
    simularCuentaActiva()
    vi.stubEnv('JWT_SECRET', 'secreto-de-prueba')
    vi.mocked(bcrypt.hash).mockResolvedValue('hash-de-prueba' as never)
    vi.mocked(enviarEmailBienvenida).mockResolvedValue(undefined)
    vi.mocked(transactionMock).mockImplementation(
        async (callback: (transaction: unknown) => unknown) =>
            callback({ id: 'transaccion-mock' }),
    )
})

afterEach(() => {
    vi.unstubAllEnvs()
})

describe('POST /api/pacientes', () => {
    it('debe registrar un paciente creando usuario y perfil en una transacción', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue(null)
        vi.mocked(usuarioModel.findOne).mockResolvedValue(null)
        vi.mocked(usuarioModel.create).mockResolvedValue({
            id: 10,
            email: 'paciente@test.com',
            rol: 'PACIENTE',
            activo: true,
        } as never)
        vi.mocked(pacienteModel.create).mockResolvedValue({
            id: 3,
            usuarioId: 10,
            ...datosPaciente,
        } as never)
        vi.mocked(pacienteModel.findByPk).mockResolvedValue({
            id: 3,
            usuarioId: 10,
            ...datosPaciente,
            usuario: {
                id: 10,
                email: 'paciente@test.com',
                rol: 'PACIENTE',
                activo: true,
            },
        } as never)

        const respuesta = await request(app)
            .post('/api/pacientes')
            .send(datosPaciente)

        expect(respuesta.status).toBe(201)
        expect(respuesta.body.id).toBe(3)
        expect(respuesta.body.usuario.email).toBe('paciente@test.com')

        expect(enviarEmailBienvenida).toHaveBeenCalledWith(
            'paciente@test.com',
            expect.stringMatching(/^[a-f0-9]{64}$/),
            'Ana',
        )

        expect(usuarioModel.create).toHaveBeenCalledWith(
            {
                email: 'paciente@test.com',
                password: 'hash-de-prueba',
                rol: 'PACIENTE',
                emailVerificado: false,
                verificacionEmailTokenHash:
                    expect.stringMatching(/^[a-f0-9]{64}$/),
                verificacionEmailExpiresAt: expect.any(Date),
            },
            { transaction: { id: 'transaccion-mock' } },
        )

        expect(pacienteModel.create).toHaveBeenCalledWith(
            {
                usuarioId: 10,
                nombre: 'Ana',
                apellido: 'Gomez',
                dni: '12345678',
                telefono: '+5491112345678',
                fechaNacimiento: '1990-05-14',
                direccion: 'Calle Falsa 123',
            },
            { transaction: { id: 'transaccion-mock' } },
        )
    })

    it('debe normalizar el email al registrar', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue(null)
        vi.mocked(usuarioModel.findOne).mockResolvedValue(null)
        vi.mocked(usuarioModel.create).mockResolvedValue({ id: 10 } as never)
        vi.mocked(pacienteModel.create).mockResolvedValue({ id: 3 } as never)
        vi.mocked(pacienteModel.findByPk).mockResolvedValue({
            id: 3,
        } as never)

        await request(app)
            .post('/api/pacientes')
            .send({ ...datosPaciente, email: '  Paciente@Test.com  ' })

        expect(usuarioModel.create).toHaveBeenCalledWith(
            expect.objectContaining({ email: 'paciente@test.com' }),
            expect.anything(),
        )
    })

    it('debe rechazar un email inválido', async () => {
        const respuesta = await request(app)
            .post('/api/pacientes')
            .send({ ...datosPaciente, email: 'no-es-un-email' })

        expect(respuesta.status).toBe(400)
        expect(usuarioModel.create).not.toHaveBeenCalled()
        expect(pacienteModel.create).not.toHaveBeenCalled()
    })

    it('debe rechazar un DNI inválido', async () => {
        const respuesta = await request(app)
            .post('/api/pacientes')
            .send({ ...datosPaciente, dni: '123' })

        expect(respuesta.status).toBe(400)
        expect(pacienteModel.create).not.toHaveBeenCalled()
    })

    it('debe rechazar una fecha de nacimiento futura', async () => {
        const respuesta = await request(app)
            .post('/api/pacientes')
            .send({ ...datosPaciente, fechaNacimiento: '2099-01-01' })

        expect(respuesta.status).toBe(400)
        expect(pacienteModel.create).not.toHaveBeenCalled()
    })

    it('debe rechazar un email ya registrado', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue(null)
        vi.mocked(usuarioModel.findOne).mockResolvedValue({
            id: 1,
            email: 'paciente@test.com',
        } as never)

        const respuesta = await request(app)
            .post('/api/pacientes')
            .send(datosPaciente)

        expect(respuesta.status).toBe(409)
        expect(usuarioModel.create).not.toHaveBeenCalled()
        expect(pacienteModel.create).not.toHaveBeenCalled()
    })

    it('debe rechazar un DNI ya registrado', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue({
            id: 3,
            dni: '12345678',
        } as never)

        const respuesta = await request(app)
            .post('/api/pacientes')
            .send(datosPaciente)

        expect(respuesta.status).toBe(409)
        expect(usuarioModel.create).not.toHaveBeenCalled()
        expect(pacienteModel.create).not.toHaveBeenCalled()
    })
})

describe('POST /api/pacientes/admin', () => {
    function simularAltaExitosa() {
        vi.mocked(pacienteModel.findOne).mockResolvedValue(null)
        vi.mocked(usuarioModel.findOne).mockResolvedValue(null)
        vi.mocked(usuarioModel.create).mockResolvedValue({
            id: 10,
            email: 'paciente@test.com',
            rol: 'PACIENTE',
            activo: true,
        } as never)
        vi.mocked(pacienteModel.create).mockResolvedValue({
            id: 3,
            usuarioId: 10,
            ...datosPaciente,
        } as never)
        vi.mocked(pacienteModel.findByPk).mockResolvedValue(
            pacienteConUsuario as never,
        )
    }

    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app)
            .post('/api/pacientes/admin')
            .send(datosPaciente)

        expect(respuesta.status).toBe(401)
        expect(usuarioModel.create).not.toHaveBeenCalled()
    })

    it.each(['PACIENTE', 'PROFESIONAL'] as const)(
        'debe responder 403 a un %s',
        async (rol) => {
            const respuesta = await request(app)
                .post('/api/pacientes/admin')
                .set('Authorization', `Bearer ${tokenPara(10, rol)}`)
                .send(datosPaciente)

            expect(respuesta.status).toBe(403)
            expect(usuarioModel.create).not.toHaveBeenCalled()
            expect(pacienteModel.create).not.toHaveBeenCalled()
        },
    )

    it('debe crear cuenta PACIENTE sin verificar y perfil, y enviar el email de bienvenida', async () => {
        simularAltaExitosa()

        const respuesta = await request(app)
            .post('/api/pacientes/admin')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send(datosPaciente)

        expect(respuesta.status).toBe(201)
        expect(respuesta.body.id).toBe(3)
        expect(respuesta.body.usuario.email).toBe('paciente@test.com')
        expect(usuarioModel.create).toHaveBeenCalledWith(
            expect.objectContaining({
                email: 'paciente@test.com',
                rol: 'PACIENTE',
                emailVerificado: false,
            }),
            expect.anything(),
        )
        expect(pacienteModel.create).toHaveBeenCalledWith(
            expect.objectContaining({ usuarioId: 10, dni: '12345678' }),
            expect.anything(),
        )
        expect(enviarEmailBienvenida).toHaveBeenCalledWith(
            'paciente@test.com',
            expect.stringMatching(/^[a-f0-9]{64}$/),
            'Ana',
        )
    })

    it('no debe exigir reCAPTCHA aunque esté habilitado', async () => {
        vi.stubEnv('RECAPTCHA_HABILITADO', 'true')
        simularAltaExitosa()

        const respuesta = await request(app)
            .post('/api/pacientes/admin')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send(datosPaciente)

        expect(respuesta.status).toBe(201)
    })

    it('debe rechazar datos inválidos', async () => {
        const respuesta = await request(app)
            .post('/api/pacientes/admin')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send({ ...datosPaciente, dni: '12' })

        expect(respuesta.status).toBe(400)
        expect(usuarioModel.create).not.toHaveBeenCalled()
    })

    it('debe rechazar un DNI ya registrado', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue({
            id: 3,
            dni: '12345678',
        } as never)

        const respuesta = await request(app)
            .post('/api/pacientes/admin')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send(datosPaciente)

        expect(respuesta.status).toBe(409)
        expect(usuarioModel.create).not.toHaveBeenCalled()
    })
})

describe('GET /api/pacientes', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).get('/api/pacientes')

        expect(respuesta.status).toBe(401)
    })

    it('debe responder 403 a un paciente', async () => {
        const respuesta = await request(app)
            .get('/api/pacientes')
            .set('Authorization', `Bearer ${tokenPara(10, 'PACIENTE')}`)

        expect(respuesta.status).toBe(403)
        expect(pacienteModel.findAll).not.toHaveBeenCalled()
    })

    it('debe listar pacientes a un administrador', async () => {
        vi.mocked(pacienteModel.findAll).mockResolvedValue([
            pacienteConUsuario,
        ] as never)

        const respuesta = await request(app)
            .get('/api/pacientes')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(200)
        expect(respuesta.body).toEqual([pacienteConUsuario])
    })

    it('debe filtrar en la base cuando llega busqueda', async () => {
        vi.mocked(pacienteModel.findAll).mockResolvedValue([
            pacienteConUsuario,
        ] as never)

        const respuesta = await request(app)
            .get('/api/pacientes?busqueda=gom')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(200)
        expect(pacienteModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.or]: expect.arrayContaining([
                        { apellido: { [Op.iLike]: '%gom%' } },
                        { '$usuario.email$': { [Op.iLike]: '%gom%' } },
                    ]),
                },
            }),
        )
    })

    it('debe responder 400 si la búsqueda es demasiado larga', async () => {
        const respuesta = await request(app)
            .get(`/api/pacientes?busqueda=${'a'.repeat(101)}`)
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(400)
        expect(respuesta.body).toEqual({
            mensaje: 'La búsqueda debe ser un texto de hasta 100 caracteres',
        })
        expect(pacienteModel.findAll).not.toHaveBeenCalled()
    })
})

describe('GET /api/pacientes/me', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app).get('/api/pacientes/me')

        expect(respuesta.status).toBe(401)
    })

    it('debe responder 404 si no tiene perfil de paciente', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue(null)

        const respuesta = await request(app)
            .get('/api/pacientes/me')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(404)
        expect(pacienteModel.findOne).toHaveBeenCalledWith(
            expect.objectContaining({ where: { usuarioId: 99 } }),
        )
    })

    it('debe devolver el perfil del paciente autenticado', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue(
            pacienteConUsuario as never,
        )

        const respuesta = await request(app)
            .get('/api/pacientes/me')
            .set('Authorization', `Bearer ${tokenPara(10, 'PACIENTE')}`)

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.id).toBe(3)
    })
})

describe('PUT /api/pacientes/me', () => {
    it('debe responder 401 sin token', async () => {
        const respuesta = await request(app)
            .put('/api/pacientes/me')
            .send({ nombre: 'Ana Maria' })

        expect(respuesta.status).toBe(401)
    })

    it('debe responder 404 si no tiene perfil de paciente', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue(null)

        const respuesta = await request(app)
            .put('/api/pacientes/me')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send({ nombre: 'Ana Maria' })

        expect(respuesta.status).toBe(404)
        expect(pacienteModel.findByPk).not.toHaveBeenCalled()
    })

    it('debe rechazar datos inválidos', async () => {
        vi.mocked(pacienteModel.findOne).mockResolvedValue(
            pacienteConUsuario as never,
        )

        const respuesta = await request(app)
            .put('/api/pacientes/me')
            .set('Authorization', `Bearer ${tokenPara(10, 'PACIENTE')}`)
            .send({ dni: '123' })

        expect(respuesta.status).toBe(400)
        expect(pacienteModel.findByPk).not.toHaveBeenCalled()
    })

    it('debe actualizar el perfil del paciente autenticado', async () => {
        const paciente = {
            ...pacienteConUsuario,
            save: vi.fn(),
        }

        vi.mocked(pacienteModel.findOne).mockResolvedValue(
            pacienteConUsuario as never,
        )
        vi.mocked(pacienteModel.findByPk)
            .mockResolvedValueOnce(paciente as never)
            .mockResolvedValueOnce({
                ...pacienteConUsuario,
                nombre: 'Ana Maria',
            } as never)

        const respuesta = await request(app)
            .put('/api/pacientes/me')
            .set('Authorization', `Bearer ${tokenPara(10, 'PACIENTE')}`)
            .send({ nombre: 'Ana Maria' })

        expect(respuesta.status).toBe(200)
        expect(paciente.save).toHaveBeenCalled()
        expect(respuesta.body.nombre).toBe('Ana Maria')
    })
})

describe('GET /api/pacientes/:id', () => {
    it('debe responder 400 ante un ID inválido', async () => {
        const respuesta = await request(app)
            .get('/api/pacientes/abc')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(400)
        expect(pacienteModel.findByPk).not.toHaveBeenCalled()
    })

    it('debe responder 403 a un paciente', async () => {
        const respuesta = await request(app)
            .get('/api/pacientes/3')
            .set('Authorization', `Bearer ${tokenPara(10, 'PACIENTE')}`)

        expect(respuesta.status).toBe(403)
    })

    it('debe responder 404 si no existe', async () => {
        vi.mocked(pacienteModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .get('/api/pacientes/999')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(404)
    })

    it('debe devolver el paciente', async () => {
        vi.mocked(pacienteModel.findByPk).mockResolvedValue(
            pacienteConUsuario as never,
        )

        const respuesta = await request(app)
            .get('/api/pacientes/3')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.id).toBe(3)
    })
})

describe('PUT /api/pacientes/:id', () => {
    it('debe responder 403 a un paciente', async () => {
        const respuesta = await request(app)
            .put('/api/pacientes/3')
            .set('Authorization', `Bearer ${tokenPara(10, 'PACIENTE')}`)
            .send({ nombre: 'Ana Maria' })

        expect(respuesta.status).toBe(403)
    })

    it('debe rechazar una actualización sin datos', async () => {
        const respuesta = await request(app)
            .put('/api/pacientes/3')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send({})

        expect(respuesta.status).toBe(400)
        expect(pacienteModel.findByPk).not.toHaveBeenCalled()
    })

    it('debe responder 404 si no existe', async () => {
        vi.mocked(pacienteModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .put('/api/pacientes/999')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send({ nombre: 'Ana Maria' })

        expect(respuesta.status).toBe(404)
    })

    it('debe responder 409 si el DNI pertenece a otro paciente', async () => {
        const paciente = {
            ...pacienteConUsuario,
            save: vi.fn(),
        }

        vi.mocked(pacienteModel.findByPk).mockResolvedValueOnce(
            paciente as never,
        )
        vi.mocked(pacienteModel.findOne).mockResolvedValue({
            id: 4,
            dni: '87654321',
        } as never)

        const respuesta = await request(app)
            .put('/api/pacientes/3')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send({ dni: '87654321' })

        expect(respuesta.status).toBe(409)
        expect(paciente.save).not.toHaveBeenCalled()
    })

    it('debe actualizar el paciente', async () => {
        const paciente = {
            ...pacienteConUsuario,
            save: vi.fn(),
        }

        vi.mocked(pacienteModel.findByPk)
            .mockResolvedValueOnce(paciente as never)
            .mockResolvedValueOnce({
                ...pacienteConUsuario,
                telefono: '+5491198765432',
            } as never)

        const respuesta = await request(app)
            .put('/api/pacientes/3')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)
            .send({ telefono: '+5491198765432' })

        expect(respuesta.status).toBe(200)
        expect(paciente.save).toHaveBeenCalled()
        expect(respuesta.body.telefono).toBe('+5491198765432')
    })
})

describe('DELETE /api/pacientes/:id', () => {
    it('debe responder 400 ante un ID inválido', async () => {
        const respuesta = await request(app)
            .delete('/api/pacientes/abc')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(400)
        expect(pacienteModel.findByPk).not.toHaveBeenCalled()
    })

    it('debe responder 403 a un paciente', async () => {
        const respuesta = await request(app)
            .delete('/api/pacientes/3')
            .set('Authorization', `Bearer ${tokenPara(10, 'PACIENTE')}`)

        expect(respuesta.status).toBe(403)
    })

    it('debe responder 404 si no existe', async () => {
        vi.mocked(pacienteModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .delete('/api/pacientes/999')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(404)
    })

    it('debe responder 409 si tiene registros asociados', async () => {
        vi.mocked(pacienteModel.findByPk).mockResolvedValue({
            id: 3,
            usuarioId: 10,
            destroy: vi.fn(),
        } as never)
        vi.mocked(turnoModel.count).mockResolvedValue(1 as never)
        vi.mocked(estudioModel.count).mockResolvedValue(0 as never)

        const respuesta = await request(app)
            .delete('/api/pacientes/3')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(409)
        expect(transactionMock).not.toHaveBeenCalled()
    })

    it('debe eliminar el paciente y su cuenta', async () => {
        const paciente = {
            id: 3,
            usuarioId: 10,
            destroy: vi.fn(),
        }

        vi.mocked(pacienteModel.findByPk).mockResolvedValue(paciente as never)
        vi.mocked(turnoModel.count).mockResolvedValue(0 as never)
        vi.mocked(estudioModel.count).mockResolvedValue(0 as never)

        const respuesta = await request(app)
            .delete('/api/pacientes/3')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(204)
        expect(paciente.destroy).toHaveBeenCalled()
        expect(usuarioModel.destroy).toHaveBeenCalledWith(
            expect.objectContaining({ where: { id: 10 } }),
        )
    })
})

describe('PATCH /api/pacientes/:id/desactivar', () => {
    it('debe responder 403 a un paciente', async () => {
        const respuesta = await request(app)
            .patch('/api/pacientes/3/desactivar')
            .set('Authorization', `Bearer ${tokenPara(10, 'PACIENTE')}`)

        expect(respuesta.status).toBe(403)
    })

    it('debe responder 404 si no existe', async () => {
        vi.mocked(pacienteModel.findByPk).mockResolvedValue(null)

        const respuesta = await request(app)
            .patch('/api/pacientes/999/desactivar')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(404)
    })

    it('debe desactivar la cuenta del paciente', async () => {
        const usuario = { id: 10, activo: true, save: vi.fn() }

        vi.mocked(pacienteModel.findByPk)
            .mockResolvedValueOnce({ id: 3, usuarioId: 10 } as never)
            .mockResolvedValueOnce({
                id: 3,
                usuarioId: 10,
                usuario: { id: 10, activo: false },
            } as never)
        vi.mocked(usuarioModel.findByPk).mockResolvedValue(usuario as never)

        const respuesta = await request(app)
            .patch('/api/pacientes/3/desactivar')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.usuario.activo).toBe(false)
        expect(usuario.activo).toBe(false)
        expect(usuarioModel.destroy).not.toHaveBeenCalled()
    })
})

describe('PATCH /api/pacientes/:id/reactivar', () => {
    it('debe responder 409 si ya está activo', async () => {
        vi.mocked(pacienteModel.findByPk).mockResolvedValue({
            id: 3,
            usuarioId: 10,
        } as never)
        vi.mocked(usuarioModel.findByPk).mockResolvedValue({
            id: 10,
            activo: true,
            save: vi.fn(),
        } as never)

        const respuesta = await request(app)
            .patch('/api/pacientes/3/reactivar')
            .set('Authorization', `Bearer ${tokenPara(99, 'ADMIN')}`)

        expect(respuesta.status).toBe(409)
    })
})
