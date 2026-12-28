import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Op, UniqueConstraintError } from 'sequelize'
import type { Transaction } from 'sequelize'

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
}))

import { Usuario } from '../../src/models/index.js'
import bcrypt from 'bcryptjs'

import {
    enviarEmailBienvenida,
    enviarEmailVerificacion,
} from '../../src/services/emailService.js'
import { usuarioService } from '../../src/services/usuarioService.js'
import { hashearToken } from '../../src/utils/tokens.js'
import { MENSAJES } from '../../src/errors/mensajes.js'

const CAMPOS_VERIFICACION = {
    emailVerificado: false,
    verificacionEmailTokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    verificacionEmailExpiresAt: expect.any(Date),
}

beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(enviarEmailVerificacion).mockResolvedValue(undefined)
    vi.mocked(enviarEmailBienvenida).mockResolvedValue(undefined)
})

describe('usuarioService', () => {
    it('debe listar usuarios', async () => {
        vi.mocked(Usuario.findAll).mockResolvedValue([])

        const resultado = await usuarioService.listar()

        expect(resultado).toEqual([])
        expect(Usuario.findAll).toHaveBeenCalledWith({
            attributes: {
                exclude: [
                    'password',
                    'resetPasswordTokenHash',
                    'resetPasswordExpiresAt',
                    'verificacionEmailTokenHash',
                    'verificacionEmailExpiresAt',
                ],
            },
            order: [['id', 'ASC']],
        })
    })

    it('debe filtrar por email y rol con ILIKE cuando hay búsqueda', async () => {
        vi.mocked(Usuario.findAll).mockResolvedValue([])

        await usuarioService.listar('admin')

        const opciones = vi.mocked(Usuario.findAll).mock.calls[0]?.[0]
        const condiciones = (
            opciones?.where as Record<symbol, unknown[]> | undefined
        )?.[Op.or]
        const patron = { [Op.iLike]: '%admin%' }

        expect(condiciones).toHaveLength(2)
        expect(condiciones?.[0]).toEqual({ email: patron })
        // rol se castea a TEXT porque es un ENUM
        expect(condiciones?.[1]).toMatchObject({
            attribute: { val: { col: 'rol' }, type: 'TEXT' },
            logic: patron,
        })
        expect(opciones?.attributes).toEqual({
            exclude: expect.arrayContaining(['password']),
        })
    })

    it('debe filtrar por estado y por id según el término', async () => {
        vi.mocked(Usuario.findAll).mockResolvedValue([])

        await usuarioService.listar('INACTIVO')
        await usuarioService.listar('12')

        const [primera, segunda] = vi
            .mocked(Usuario.findAll)
            .mock.calls.map(
                ([opciones]) =>
                    (opciones?.where as Record<symbol, unknown[]>)[Op.or],
            )

        expect(primera).toContainEqual({ activo: false })
        expect(segunda).toContainEqual({ id: 12 })
        expect(segunda).not.toContainEqual({ activo: expect.anything() })
    })

    it('debe buscar un usuario por ID', async () => {
        vi.mocked(Usuario.findByPk).mockResolvedValue(null)

        const resultado = await usuarioService.buscarPorId(1)

        expect(resultado).toBeNull()
    })

    it('debe buscar un usuario por email normalizado', async () => {
        vi.mocked(Usuario.findOne).mockResolvedValue(null)

        const resultado = await usuarioService.buscarPorEmail(
            ' Usuario@Example.com ',
        )

        expect(resultado).toBeNull()
        expect(Usuario.findOne).toHaveBeenCalledWith({
            where: { email: 'usuario@example.com' },
            attributes: {
                exclude: [
                    'password',
                    'resetPasswordTokenHash',
                    'resetPasswordExpiresAt',
                    'verificacionEmailTokenHash',
                    'verificacionEmailExpiresAt',
                ],
            },
        })
    })

    it('debe crear un usuario sin devolver la contraseña', async () => {
        vi.mocked(Usuario.findOne).mockResolvedValue(null)
        vi.mocked(bcrypt.hash).mockResolvedValue('hash' as never)
        vi.mocked(Usuario.create).mockResolvedValue({
            id: 1,
            email: 'usuario@example.com',
            password: 'hash',
            rol: 'PACIENTE',
            activo: true,
        } as never)

        const resultado = await usuarioService.crear({
            email: 'usuario@example.com',
            password: '12345678',
            rol: 'PACIENTE',
        })

        expect(resultado).toEqual({
            id: 1,
            email: 'usuario@example.com',
            rol: 'PACIENTE',
            activo: true,
        })

        expect(Usuario.create).toHaveBeenCalledWith(
            {
                email: 'usuario@example.com',
                password: 'hash',
                rol: 'PACIENTE',
                ...CAMPOS_VERIFICACION,
            },
            {},
        )

        expect(bcrypt.hash).toHaveBeenCalledWith('12345678', 10)

        expect(enviarEmailBienvenida).toHaveBeenCalledWith(
            'usuario@example.com',
            expect.stringMatching(/^[a-f0-9]{64}$/),
        )
    })

    it('debe enviar la verificación aunque la cuenta se cree inactiva', async () => {
        vi.mocked(Usuario.findOne).mockResolvedValue(null)
        vi.mocked(bcrypt.hash).mockResolvedValue('hash' as never)
        vi.mocked(Usuario.create).mockResolvedValue({
            id: 2,
            email: 'inactivo@example.com',
            password: 'hash',
            rol: 'PROFESIONAL',
            activo: false,
        } as never)

        await usuarioService.crear({
            email: 'inactivo@example.com',
            password: '12345678',
            rol: 'PROFESIONAL',
            activo: false,
        })

        expect(enviarEmailBienvenida).toHaveBeenCalledWith(
            'inactivo@example.com',
            expect.stringMatching(/^[a-f0-9]{64}$/),
        )
    })

    it('debe rechazar un email ya registrado al crear', async () => {
        vi.mocked(Usuario.findOne).mockResolvedValue({
            id: 1,
            email: 'usuario@example.com',
        } as never)

        await expect(
            usuarioService.crear({
                email: 'usuario@example.com',
                password: '12345678',
                rol: 'PACIENTE',
            }),
        ).rejects.toMatchObject({
            statusCode: 409,
            message: 'El email ya está registrado',
        })

        expect(Usuario.create).not.toHaveBeenCalled()
    })

    it('debe normalizar el email al crear un usuario', async () => {
        vi.mocked(Usuario.findOne).mockResolvedValue(null)
        vi.mocked(bcrypt.hash).mockResolvedValue('hash' as never)
        vi.mocked(Usuario.create).mockResolvedValue({
            id: 1,
            email: 'usuario@example.com',
            rol: 'PACIENTE',
            activo: true,
        } as never)

        await usuarioService.crear({
            email: '  Usuario@Example.com  ',
            password: '12345678',
            rol: 'PACIENTE',
        })

        expect(Usuario.findOne).toHaveBeenCalledWith({
            where: { email: 'usuario@example.com' },
        })
    })

    it('debe crear una cuenta dentro de la transacción recibida', async () => {
        vi.mocked(Usuario.findOne).mockResolvedValue(null)
        vi.mocked(bcrypt.hash).mockResolvedValue('hash' as never)
        vi.mocked(Usuario.create).mockResolvedValue({
            id: 7,
            email: 'usuario@example.com',
            password: 'hash',
            rol: 'PROFESIONAL',
            activo: true,
        } as never)

        const transaction = { id: 'tx-1' } as unknown as Transaction

        const cuenta = await usuarioService.crearCuenta(
            {
                email: '  Usuario@Example.com  ',
                password: 'Password123',
                rol: 'PROFESIONAL',
            },
            { transaction },
        )

        expect(cuenta.usuario.id).toBe(7)

        expect(Usuario.findOne).toHaveBeenCalledWith({
            where: { email: 'usuario@example.com' },
            transaction,
        })

        expect(Usuario.create).toHaveBeenCalledWith(
            {
                email: 'usuario@example.com',
                password: 'hash',
                rol: 'PROFESIONAL',
                ...CAMPOS_VERIFICACION,
            },
            { transaction },
        )

        const datosCreados = vi.mocked(Usuario.create).mock.calls[0]![0] as {
            verificacionEmailTokenHash: string
        }

        expect(hashearToken(cuenta.tokenVerificacion)).toBe(
            datosCreados.verificacionEmailTokenHash,
        )
    })

    it('debe crear la cuenta desactivada cuando se solicita', async () => {
        vi.mocked(Usuario.findOne).mockResolvedValue(null)
        vi.mocked(bcrypt.hash).mockResolvedValue('hash' as never)
        vi.mocked(Usuario.create).mockResolvedValue({
            id: 7,
            email: 'usuario@example.com',
            password: 'hash',
            rol: 'PROFESIONAL',
            activo: false,
        } as never)

        await usuarioService.crearCuenta({
            email: 'usuario@example.com',
            password: 'Password123',
            rol: 'PROFESIONAL',
            activo: false,
        })

        expect(Usuario.create).toHaveBeenCalledWith(
            {
                email: 'usuario@example.com',
                password: 'hash',
                rol: 'PROFESIONAL',
                activo: false,
                ...CAMPOS_VERIFICACION,
            },
            {},
        )
    })

    it('debe devolver 409 si la base rechaza el email duplicado', async () => {
        vi.mocked(Usuario.findOne).mockResolvedValue(null)
        vi.mocked(bcrypt.hash).mockResolvedValue('hash' as never)
        vi.mocked(Usuario.create).mockRejectedValue(
            new UniqueConstraintError({
                fields: { email: 'usuario@example.com' },
            }),
        )

        await expect(
            usuarioService.crearCuenta({
                email: 'usuario@example.com',
                password: 'Password123',
                rol: 'PROFESIONAL',
            }),
        ).rejects.toMatchObject({
            statusCode: 409,
            message: 'El email ya está registrado',
        })
    })

    it('no informa como email duplicado una colisión de id', async () => {
        const error = new UniqueConstraintError({ fields: { id: '1' } })

        vi.mocked(Usuario.findOne).mockResolvedValue(null)
        vi.mocked(bcrypt.hash).mockResolvedValue('hash' as never)
        vi.mocked(Usuario.create).mockRejectedValue(error)

        await expect(
            usuarioService.crearCuenta({
                email: 'usuario@example.com',
                password: 'Password123',
                rol: 'PROFESIONAL',
            }),
        ).rejects.toBe(error)
    })

    it('debe actualizar un usuario', async () => {
        const usuario = {
            id: 1,
            email: 'usuario@example.com',
            activo: true,
            save: vi.fn(),
        }

        vi.mocked(Usuario.findByPk)
            .mockResolvedValueOnce(usuario as never)
            .mockResolvedValueOnce(usuario as never)

        const resultado = await usuarioService.actualizar(1, {
            activo: false,
        })

        expect(usuario.activo).toBe(false)
        expect(usuario.save).toHaveBeenCalled()
        expect(resultado).toBeDefined()
    })

    it('debe hashear la contraseña al actualizarla', async () => {
        const usuario = {
            id: 1,
            email: 'usuario@example.com',
            password: 'hash-viejo',
            activo: true,
            save: vi.fn(),
        }

        vi.mocked(Usuario.findByPk)
            .mockResolvedValueOnce(usuario as never)
            .mockResolvedValueOnce(usuario as never)

        vi.mocked(bcrypt.hash).mockResolvedValue('hash-nuevo' as never)

        await usuarioService.actualizar(1, { password: '12345678' })

        expect(bcrypt.hash).toHaveBeenCalledWith('12345678', 10)
        expect(usuario.password).toBe('hash-nuevo')
        expect(usuario.save).toHaveBeenCalled()
    })

    it('debe actualizar si la contraseña actual es correcta', async () => {
        const usuario = {
            id: 1,
            email: 'usuario@example.com',
            password: 'hash-viejo',
            activo: true,
            save: vi.fn(),
        }

        vi.mocked(Usuario.findByPk)
            .mockResolvedValueOnce(usuario as never)
            .mockResolvedValueOnce(usuario as never)
        vi.mocked(bcrypt.compare).mockResolvedValue(true as never)
        vi.mocked(bcrypt.hash).mockResolvedValue('hash-nuevo' as never)

        await usuarioService.actualizar(1, {
            password: '12345678',
            passwordActual: 'clave-actual',
        })

        expect(bcrypt.compare).toHaveBeenCalledWith(
            'clave-actual',
            'hash-viejo',
        )
        expect(usuario.password).toBe('hash-nuevo')
        expect(usuario.save).toHaveBeenCalled()
    })

    it('debe rechazar con 400 si la contraseña actual es incorrecta', async () => {
        const usuario = {
            id: 1,
            email: 'usuario@example.com',
            password: 'hash-viejo',
            activo: true,
            save: vi.fn(),
        }

        vi.mocked(Usuario.findByPk).mockResolvedValueOnce(usuario as never)
        vi.mocked(bcrypt.compare).mockResolvedValue(false as never)

        await expect(
            usuarioService.actualizar(1, {
                email: 'nuevo@example.com',
                passwordActual: 'equivocada',
            }),
        ).rejects.toMatchObject({
            statusCode: 400,
            message: MENSAJES.PASSWORD_ACTUAL_INCORRECTA,
        })
        expect(usuario.save).not.toHaveBeenCalled()
        expect(usuario.email).toBe('usuario@example.com')
    })

    it('debe impedir que un usuario se desactive a sí mismo', async () => {
        await expect(usuarioService.desactivar(5, 5)).rejects.toMatchObject({
            statusCode: 409,
            message: MENSAJES.NO_PUEDE_DESACTIVARSE,
        })
        await expect(
            usuarioService.actualizar(5, { activo: false }, 5),
        ).rejects.toMatchObject({
            statusCode: 409,
            message: MENSAJES.NO_PUEDE_DESACTIVARSE,
        })
        expect(Usuario.findByPk).not.toHaveBeenCalled()
    })

    it('debe permitir que un usuario se mantenga activo al editarse', async () => {
        const usuario = {
            id: 5,
            email: 'admin@example.com',
            activo: true,
            save: vi.fn(),
        }

        vi.mocked(Usuario.findByPk)
            .mockResolvedValueOnce(usuario as never)
            .mockResolvedValueOnce(usuario as never)

        await usuarioService.actualizar(5, { activo: true }, 5)

        expect(usuario.save).toHaveBeenCalled()
    })

    it('debe rechazar la actualización si el usuario no existe', async () => {
        vi.mocked(Usuario.findByPk).mockResolvedValue(null)

        await expect(
            usuarioService.actualizar(999, { activo: false }),
        ).rejects.toMatchObject({
            statusCode: 404,
            message: 'Usuario no encontrado',
        })
    })

    it('debe rechazar un email perteneciente a otro usuario', async () => {
        const usuario = {
            id: 1,
            email: 'actual@example.com',
            activo: true,
            save: vi.fn(),
        }

        vi.mocked(Usuario.findByPk).mockResolvedValueOnce(usuario as never)

        vi.mocked(Usuario.findOne).mockResolvedValue({
            id: 2,
            email: 'otro@example.com',
        } as never)

        await expect(
            usuarioService.actualizar(1, {
                email: 'otro@example.com',
            }),
        ).rejects.toMatchObject({
            statusCode: 409,
            message: 'El email ya está registrado',
        })

        expect(usuario.save).not.toHaveBeenCalled()
    })

    it('debe desactivar un usuario', async () => {
        const usuario = {
            id: 1,
            activo: true,
            save: vi.fn(),
        }

        vi.mocked(Usuario.findByPk)
            .mockResolvedValueOnce(usuario as never)
            .mockResolvedValueOnce(usuario as never)

        const resultado = await usuarioService.desactivar(1)

        expect(usuario.activo).toBe(false)
        expect(usuario.save).toHaveBeenCalled()
        expect(resultado).toBeDefined()
    })

    it('debe rechazar la desactivación si el usuario no existe', async () => {
        vi.mocked(Usuario.findByPk).mockResolvedValue(null)

        await expect(usuarioService.desactivar(999)).rejects.toMatchObject({
            statusCode: 404,
            message: 'Usuario no encontrado',
        })
    })

    it('debe rechazar la desactivación de un usuario ya desactivado', async () => {
        const usuario = {
            id: 1,
            activo: false,
            save: vi.fn(),
        }

        vi.mocked(Usuario.findByPk).mockResolvedValue(usuario as never)

        await expect(usuarioService.desactivar(1)).rejects.toMatchObject({
            statusCode: 409,
            message: 'El usuario ya está desactivado',
        })

        expect(usuario.save).not.toHaveBeenCalled()
    })

    it('debe reactivar un usuario', async () => {
        const usuario = {
            id: 1,
            activo: false,
            save: vi.fn(),
        }

        vi.mocked(Usuario.findByPk)
            .mockResolvedValueOnce(usuario as never)
            .mockResolvedValueOnce(usuario as never)

        const resultado = await usuarioService.reactivar(1)

        expect(usuario.activo).toBe(true)
        expect(usuario.save).toHaveBeenCalled()
        expect(resultado).toBeDefined()
    })

    it('debe rechazar la reactivación si el usuario no existe', async () => {
        vi.mocked(Usuario.findByPk).mockResolvedValue(null)

        await expect(usuarioService.reactivar(999)).rejects.toMatchObject({
            statusCode: 404,
            message: 'Usuario no encontrado',
        })
    })

    it('debe rechazar la reactivación de un usuario ya activo', async () => {
        const usuario = {
            id: 1,
            activo: true,
            save: vi.fn(),
        }

        vi.mocked(Usuario.findByPk).mockResolvedValue(usuario as never)

        await expect(usuarioService.reactivar(1)).rejects.toMatchObject({
            statusCode: 409,
            message: 'El usuario ya está activo',
        })

        expect(usuario.save).not.toHaveBeenCalled()
    })

    it('debe propagar un error inesperado al crear la cuenta', async () => {
        const error = new Error('Error inesperado')

        vi.mocked(Usuario.findOne).mockResolvedValue(null)
        vi.mocked(bcrypt.hash).mockResolvedValue('hash' as never)
        vi.mocked(Usuario.create).mockRejectedValue(error)

        await expect(
            usuarioService.crearCuenta({
                email: 'usuario@example.com',
                password: 'Password123',
                rol: 'PROFESIONAL',
            }),
        ).rejects.toBe(error)
    })

    it('debe actualizar el email normalizado', async () => {
        const usuario = {
            id: 1,
            email: 'viejo@example.com',
            activo: true,
            save: vi.fn(),
        }

        vi.mocked(Usuario.findByPk)
            .mockResolvedValueOnce(usuario as never)
            .mockResolvedValueOnce(usuario as never)
        vi.mocked(Usuario.findOne).mockResolvedValue({ id: 1 } as never)

        await usuarioService.actualizar(1, { email: ' Nuevo@Example.com ' })

        expect(Usuario.findOne).toHaveBeenCalledWith({
            where: { email: 'nuevo@example.com' },
        })
        expect(usuario.email).toBe('nuevo@example.com')
        expect(usuario.save).toHaveBeenCalled()
    })

    it('debe pedir verificar de nuevo el email cuando cambia', async () => {
        const usuario = {
            id: 1,
            email: 'viejo@example.com',
            activo: true,
            emailVerificado: true,
            verificacionEmailTokenHash: null as string | null,
            verificacionEmailExpiresAt: null as Date | null,
            save: vi.fn(),
        }

        vi.mocked(Usuario.findByPk)
            .mockResolvedValueOnce(usuario as never)
            .mockResolvedValueOnce(usuario as never)
        vi.mocked(Usuario.findOne).mockResolvedValue(null)

        await usuarioService.actualizar(1, { email: 'nuevo@example.com' })

        expect(usuario.emailVerificado).toBe(false)
        expect(usuario.verificacionEmailExpiresAt).toBeInstanceOf(Date)

        const token = vi.mocked(enviarEmailVerificacion).mock.calls[0]?.[1]

        expect(enviarEmailVerificacion).toHaveBeenCalledWith(
            'nuevo@example.com',
            expect.any(String),
        )
        // Se guarda el hash, nunca el token en claro
        expect(usuario.verificacionEmailTokenHash).toBe(
            hashearToken(token as string),
        )
    })

    it('no debe pedir verificar el email si no cambió', async () => {
        const usuario = {
            id: 1,
            email: 'usuario@example.com',
            activo: true,
            emailVerificado: true,
            save: vi.fn(),
        }

        vi.mocked(Usuario.findByPk)
            .mockResolvedValueOnce(usuario as never)
            .mockResolvedValueOnce(usuario as never)
        vi.mocked(Usuario.findOne).mockResolvedValue({ id: 1 } as never)

        await usuarioService.actualizar(1, { email: ' Usuario@Example.com ' })

        expect(usuario.emailVerificado).toBe(true)
        expect(enviarEmailVerificacion).not.toHaveBeenCalled()
    })

    it('no debe fallar la actualización si no se puede enviar el email de verificación', async () => {
        const usuario = {
            id: 1,
            email: 'viejo@example.com',
            activo: true,
            emailVerificado: true,
            save: vi.fn(),
        }
        const consola = vi.spyOn(console, 'error').mockImplementation(() => {})

        vi.mocked(Usuario.findByPk)
            .mockResolvedValueOnce(usuario as never)
            .mockResolvedValueOnce(usuario as never)
        vi.mocked(Usuario.findOne).mockResolvedValue(null)
        vi.mocked(enviarEmailVerificacion).mockRejectedValue(new Error('Brevo'))

        await expect(
            usuarioService.actualizar(1, { email: 'nuevo@example.com' }),
        ).resolves.toBeDefined()

        await vi.waitFor(() => expect(consola).toHaveBeenCalled())
        consola.mockRestore()
    })

    it('debe devolver 409 si la base rechaza el email al actualizar', async () => {
        const usuario = {
            id: 1,
            email: 'viejo@example.com',
            activo: true,
            save: vi.fn().mockRejectedValue(
                new UniqueConstraintError({
                    fields: { email: 'nuevo@example.com' },
                }),
            ),
        }

        vi.mocked(Usuario.findByPk).mockResolvedValueOnce(usuario as never)
        vi.mocked(Usuario.findOne).mockResolvedValue(null)

        await expect(
            usuarioService.actualizar(1, { email: 'nuevo@example.com' }),
        ).rejects.toMatchObject({
            statusCode: 409,
            message: 'El email ya está registrado',
        })
    })

    it('debe propagar un error inesperado al guardar la actualización', async () => {
        const error = new Error('Error inesperado')
        const usuario = {
            id: 1,
            email: 'viejo@example.com',
            activo: true,
            save: vi.fn().mockRejectedValue(error),
        }

        vi.mocked(Usuario.findByPk).mockResolvedValueOnce(usuario as never)

        await expect(
            usuarioService.actualizar(1, { activo: false }),
        ).rejects.toBe(error)
    })

    it('debe crear un usuario desactivado cuando se solicita', async () => {
        vi.mocked(Usuario.findOne).mockResolvedValue(null)
        vi.mocked(bcrypt.hash).mockResolvedValue('hash' as never)
        vi.mocked(Usuario.create).mockResolvedValue({
            id: 1,
            email: 'usuario@example.com',
            rol: 'PROFESIONAL',
            activo: false,
        } as never)

        const resultado = await usuarioService.crear({
            email: 'usuario@example.com',
            password: 'Password123',
            rol: 'PROFESIONAL',
            activo: false,
        })

        expect(Usuario.create).toHaveBeenCalledWith(
            {
                email: 'usuario@example.com',
                password: 'hash',
                rol: 'PROFESIONAL',
                ...CAMPOS_VERIFICACION,
                activo: false,
            },
            {},
        )
        expect(resultado.activo).toBe(false)
    })
})
