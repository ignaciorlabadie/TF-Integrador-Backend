import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextFunction, Request, Response } from 'express'
import { AppError } from '../../src/errors/AppError.js'

vi.mock('../../src/services/agendaService.js', () => ({
    agendaService: {
        listar: vi.fn(),
        buscarPorId: vi.fn(),
        listarPorProfesional: vi.fn(),
        crear: vi.fn(),
        actualizar: vi.fn(),
        desactivar: vi.fn(),
        activar: vi.fn(),
    },
}))

import { agendaService } from '../../src/services/agendaService.js'
import { agendaController } from '../../src/controllers/agendaController.js'

type UsuarioToken = {
    id: number
    email: string
    rol: 'PACIENTE' | 'PROFESIONAL' | 'ADMIN'
}

function crearMocks(
    body: object = {},
    params: Record<string, string> = {},
    query: Record<string, string> = {},
    usuario?: UsuarioToken,
) {
    const req = {
        body,
        params,
        query,
        usuario,
    } as unknown as Request

    const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn().mockReturnThis(),
        send: vi.fn().mockReturnThis(),
    } as unknown as Response

    const next = vi.fn() as unknown as NextFunction

    return { req, res, next }
}

const agenda = {
    id: 10,
    profesionalId: 1,
    diaSemana: 'LUNES',
    horaInicio: '08:00',
    horaFin: '12:00',
    duracionTurno: 60,
    activo: true,
}

const datosCreacion = {
    profesionalId: 1,
    diaSemana: 'LUNES',
    horaInicio: '08:00',
    horaFin: '12:00',
    duracionTurno: 60,
}

beforeEach(() => {
    vi.clearAllMocks()
})

describe('agendaController.listar', () => {
    it('debe responder 200 con la lista de agendas', async () => {
        vi.mocked(agendaService.listar).mockResolvedValue([agenda] as never)

        const { req, res, next } = crearMocks()

        await agendaController.listar(req, res, next)

        expect(agendaService.listar).toHaveBeenCalledWith({})
        expect(res.status).toHaveBeenCalledWith(200)
        expect(res.json).toHaveBeenCalledWith([agenda])
        expect(next).not.toHaveBeenCalled()
    })

    it('debe parsear los filtros profesionalId y activo desde el query', async () => {
        vi.mocked(agendaService.listar).mockResolvedValue([agenda] as never)

        const { req, res, next } = crearMocks(
            {},
            {},
            { profesionalId: '1', activo: 'false' },
        )

        await agendaController.listar(req, res, next)

        expect(agendaService.listar).toHaveBeenCalledWith({
            profesionalId: 1,
            activo: false,
        })
        expect(res.status).toHaveBeenCalledWith(200)
    })

    it('debe responder 400 si profesionalId no es un entero positivo', async () => {
        const { req, res, next } = crearMocks({}, {}, { profesionalId: 'abc' })

        await agendaController.listar(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 400 }),
        )
        expect(agendaService.listar).not.toHaveBeenCalled()
    })

    it('debe responder 400 si activo no es true/false', async () => {
        const { req, res, next } = crearMocks({}, {}, { activo: 'si' })

        await agendaController.listar(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 400 }),
        )
        expect(agendaService.listar).not.toHaveBeenCalled()
    })

    it('debe delegar el error inesperado al middleware con next', async () => {
        const error = new Error('Error de DB')
        vi.mocked(agendaService.listar).mockRejectedValue(error)

        const { req, res, next } = crearMocks()

        await agendaController.listar(req, res, next)

        expect(next).toHaveBeenCalledWith(error)
        expect(res.status).not.toHaveBeenCalled()
    })

    it('debe parsear el filtro busqueda desde el query', async () => {
        vi.mocked(agendaService.listar).mockResolvedValue([agenda] as never)

        const { req, res, next } = crearMocks({}, {}, { busqueda: '  gomez ' })

        await agendaController.listar(req, res, next)

        expect(agendaService.listar).toHaveBeenCalledWith({ busqueda: 'gomez' })
        expect(res.status).toHaveBeenCalledWith(200)
    })

    it('debe responder 400 si busqueda supera los 100 caracteres', async () => {
        const { req, res, next } = crearMocks(
            {},
            {},
            { busqueda: 'a'.repeat(101) },
        )

        await agendaController.listar(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 400 }),
        )
        expect(agendaService.listar).not.toHaveBeenCalled()
    })
})

describe('agendaController.buscarPorId', () => {
    it('debe responder 400 ante un ID inválido', async () => {
        const { req, res, next } = crearMocks({}, { id: 'abc' })

        await agendaController.buscarPorId(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 400 }),
        )
        expect(agendaService.buscarPorId).not.toHaveBeenCalled()
    })

    it('debe responder 404 si la agenda no existe', async () => {
        vi.mocked(agendaService.buscarPorId).mockResolvedValue(null)

        const { req, res, next } = crearMocks({}, { id: '999' })

        await agendaController.buscarPorId(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 404 }),
        )
        expect(res.status).not.toHaveBeenCalled()
    })

    it('debe responder 200 con la agenda', async () => {
        vi.mocked(agendaService.buscarPorId).mockResolvedValue(agenda as never)

        const { req, res, next } = crearMocks({}, { id: '10' })

        await agendaController.buscarPorId(req, res, next)

        expect(agendaService.buscarPorId).toHaveBeenCalledWith(10)
        expect(res.status).toHaveBeenCalledWith(200)
        expect(res.json).toHaveBeenCalledWith(agenda)
    })

    it('debe delegar el error inesperado al middleware con next', async () => {
        const error = new Error('Error de DB')
        vi.mocked(agendaService.buscarPorId).mockRejectedValue(error)

        const { req, res, next } = crearMocks({}, { id: '10' })

        await agendaController.buscarPorId(req, res, next)

        expect(next).toHaveBeenCalledWith(error)
        expect(res.status).not.toHaveBeenCalled()
    })
})

describe('agendaController.listarPorProfesional', () => {
    it('debe responder 400 ante un ID inválido', async () => {
        const { req, res, next } = crearMocks({}, { profesionalId: 'abc' })

        await agendaController.listarPorProfesional(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 400 }),
        )
        expect(agendaService.listarPorProfesional).not.toHaveBeenCalled()
    })

    it('debe responder 404 si el profesional no existe', async () => {
        vi.mocked(agendaService.listarPorProfesional).mockRejectedValue(
            new AppError(404, 'Profesional no encontrado'),
        )

        const { req, res, next } = crearMocks({}, { profesionalId: '999' })

        await agendaController.listarPorProfesional(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 404 }),
        )
        expect(res.status).not.toHaveBeenCalled()
    })

    it('debe responder 200 con las agendas del profesional', async () => {
        vi.mocked(agendaService.listarPorProfesional).mockResolvedValue([
            agenda,
        ] as never)

        const { req, res, next } = crearMocks({}, { profesionalId: '1' })

        await agendaController.listarPorProfesional(req, res, next)

        expect(agendaService.listarPorProfesional).toHaveBeenCalledWith(1)
        expect(res.status).toHaveBeenCalledWith(200)
        expect(res.json).toHaveBeenCalledWith([agenda])
    })

    it('debe delegar el error inesperado al middleware con next', async () => {
        const error = new Error('Error de DB')
        vi.mocked(agendaService.listarPorProfesional).mockRejectedValue(error)

        const { req, res, next } = crearMocks({}, { profesionalId: '1' })

        await agendaController.listarPorProfesional(req, res, next)

        expect(next).toHaveBeenCalledWith(error)
        expect(res.status).not.toHaveBeenCalled()
    })
})

describe('agendaController.crear', () => {
    it('debe responder 400 si faltan campos obligatorios', async () => {
        const { req, res, next } = crearMocks({ profesionalId: 1 })

        await agendaController.crear(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 400 }),
        )
        expect(agendaService.crear).not.toHaveBeenCalled()
    })

    it('debe responder 400 si profesionalId no es válido', async () => {
        const { req, res, next } = crearMocks({
            ...datosCreacion,
            profesionalId: 'abc',
        })

        await agendaController.crear(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 400 }),
        )
        expect(agendaService.crear).not.toHaveBeenCalled()
    })

    it('debe responder 201 enviando solo los campos permitidos', async () => {
        vi.mocked(agendaService.crear).mockResolvedValue(agenda as never)

        const { req, res, next } = crearMocks({
            ...datosCreacion,
            activo: false,
            id: 99,
        })

        await agendaController.crear(req, res, next)

        expect(agendaService.crear).toHaveBeenCalledWith(datosCreacion)
        expect(res.status).toHaveBeenCalledWith(201)
        expect(res.json).toHaveBeenCalledWith(agenda)
    })

    it('debe delegar 404 cuando el profesional no existe', async () => {
        vi.mocked(agendaService.crear).mockRejectedValue(
            new AppError(404, 'Profesional no encontrado'),
        )

        const { req, res, next } = crearMocks(datosCreacion)

        await agendaController.crear(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 404 }),
        )
        expect(res.status).not.toHaveBeenCalled()
    })

    it('debe delegar 409 cuando hay superposición u horario incompatible', async () => {
        vi.mocked(agendaService.crear).mockRejectedValue(
            new AppError(409, 'Agenda superpuesta'),
        )

        const { req, res, next } = crearMocks(datosCreacion)

        await agendaController.crear(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 409 }),
        )
        expect(res.status).not.toHaveBeenCalled()
    })

    it('debe delegar el error inesperado al middleware con next', async () => {
        const error = new Error('Error de DB')
        vi.mocked(agendaService.crear).mockRejectedValue(error)

        const { req, res, next } = crearMocks(datosCreacion)

        await agendaController.crear(req, res, next)

        expect(next).toHaveBeenCalledWith(error)
        expect(res.status).not.toHaveBeenCalled()
    })
})

describe('agendaController.actualizar', () => {
    it('debe responder 400 ante un ID inválido', async () => {
        const { req, res, next } = crearMocks(
            { horaFin: '11:00' },
            { id: 'abc' },
        )

        await agendaController.actualizar(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 400 }),
        )
        expect(agendaService.actualizar).not.toHaveBeenCalled()
    })

    it('debe responder 400 si el body está vacío', async () => {
        const { req, res, next } = crearMocks({}, { id: '10' })

        await agendaController.actualizar(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 400 }),
        )
        expect(agendaService.actualizar).not.toHaveBeenCalled()
    })

    it('debe responder 200 con los datos actualizados', async () => {
        vi.mocked(agendaService.actualizar).mockResolvedValue({
            ...agenda,
            horaFin: '11:00',
        } as never)

        const { req, res, next } = crearMocks(
            { horaFin: '11:00' },
            { id: '10' },
        )

        await agendaController.actualizar(req, res, next)

        expect(agendaService.actualizar).toHaveBeenCalledWith(10, {
            horaFin: '11:00',
        })
        expect(res.status).toHaveBeenCalledWith(200)
    })

    it('debe ignorar campos no permitidos como profesionalId', async () => {
        vi.mocked(agendaService.actualizar).mockResolvedValue(agenda as never)

        const { req, res, next } = crearMocks(
            { horaFin: '11:00', profesionalId: 999, activo: false },
            { id: '10' },
        )

        await agendaController.actualizar(req, res, next)

        expect(agendaService.actualizar).toHaveBeenCalledWith(10, {
            horaFin: '11:00',
        })
        expect(res.status).toHaveBeenCalledWith(200)
    })

    it('debe reenviar cancelarTurnosAfectados como opciones', async () => {
        vi.mocked(agendaService.actualizar).mockResolvedValue(agenda as never)

        const { req, res, next } = crearMocks(
            { horaFin: '11:00', cancelarTurnosAfectados: true },
            { id: '10' },
        )

        await agendaController.actualizar(req, res, next)

        expect(agendaService.actualizar).toHaveBeenCalledWith(
            10,
            { horaFin: '11:00' },
            { cancelarTurnosAfectados: true },
        )
        expect(res.status).toHaveBeenCalledWith(200)
    })

    it('debe responder 400 si cancelarTurnosAfectados no es booleano', async () => {
        const { req, res, next } = crearMocks(
            { horaFin: '11:00', cancelarTurnosAfectados: 'si' },
            { id: '10' },
        )

        await agendaController.actualizar(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 400 }),
        )
        expect(agendaService.actualizar).not.toHaveBeenCalled()
    })

    it('debe delegar 404 si la agenda no existe', async () => {
        vi.mocked(agendaService.actualizar).mockRejectedValue(
            new AppError(404, 'Agenda no encontrada'),
        )

        const { req, res, next } = crearMocks(
            { horaFin: '11:00' },
            { id: '999' },
        )

        await agendaController.actualizar(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 404 }),
        )
        expect(res.status).not.toHaveBeenCalled()
    })

    it('debe delegar 409 si hay superposición o turnos afectados', async () => {
        vi.mocked(agendaService.actualizar).mockRejectedValue(
            new AppError(409, 'Turnos futuros afectados'),
        )

        const { req, res, next } = crearMocks(
            { horaFin: '11:00' },
            { id: '10' },
        )

        await agendaController.actualizar(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 409 }),
        )
        expect(res.status).not.toHaveBeenCalled()
    })

    it('debe delegar el error inesperado al middleware con next', async () => {
        const error = new Error('Error de DB')
        vi.mocked(agendaService.actualizar).mockRejectedValue(error)

        const { req, res, next } = crearMocks(
            { horaFin: '11:00' },
            { id: '10' },
        )

        await agendaController.actualizar(req, res, next)

        expect(next).toHaveBeenCalledWith(error)
        expect(res.status).not.toHaveBeenCalled()
    })
})

describe('agendaController.desactivar', () => {
    it('debe responder 400 ante un ID inválido', async () => {
        const { req, res, next } = crearMocks({}, { id: 'abc' })

        await agendaController.desactivar(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 400 }),
        )
        expect(agendaService.desactivar).not.toHaveBeenCalled()
    })

    it('debe responder 404 si la agenda no existe', async () => {
        vi.mocked(agendaService.desactivar).mockRejectedValue(
            new AppError(404, 'Agenda no encontrada'),
        )

        const { req, res, next } = crearMocks({}, { id: '999' })

        await agendaController.desactivar(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 404 }),
        )
        expect(res.status).not.toHaveBeenCalled()
    })

    it('debe responder 409 si no puede desactivarse por reglas de negocio', async () => {
        vi.mocked(agendaService.desactivar).mockRejectedValue(
            new AppError(409, 'La agenda tiene turnos futuros'),
        )

        const { req, res, next } = crearMocks({}, { id: '10' })

        await agendaController.desactivar(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 409 }),
        )
        expect(res.status).not.toHaveBeenCalled()
    })

    it('debe responder 204 sin contenido si desactiva correctamente', async () => {
        vi.mocked(agendaService.desactivar).mockResolvedValue(agenda as never)

        const { req, res, next } = crearMocks({}, { id: '10' })

        await agendaController.desactivar(req, res, next)

        expect(agendaService.desactivar).toHaveBeenCalledWith(10)
        expect(res.status).toHaveBeenCalledWith(204)
        expect(res.send).toHaveBeenCalled()
        expect(res.json).not.toHaveBeenCalled()
        expect(next).not.toHaveBeenCalled()
    })

    it('debe reenviar cancelarTurnosFuturos como opciones', async () => {
        vi.mocked(agendaService.desactivar).mockResolvedValue(agenda as never)

        const { req, res, next } = crearMocks(
            { cancelarTurnosFuturos: true },
            { id: '10' },
        )

        await agendaController.desactivar(req, res, next)

        expect(agendaService.desactivar).toHaveBeenCalledWith(10, {
            cancelarTurnosFuturos: true,
        })
        expect(res.status).toHaveBeenCalledWith(204)
    })

    it('debe responder 400 si cancelarTurnosFuturos no es booleano', async () => {
        const { req, res, next } = crearMocks(
            { cancelarTurnosFuturos: 'si' },
            { id: '10' },
        )

        await agendaController.desactivar(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 400 }),
        )
        expect(agendaService.desactivar).not.toHaveBeenCalled()
    })

    it('debe delegar el error inesperado al middleware con next', async () => {
        const error = new Error('Error de DB')
        vi.mocked(agendaService.desactivar).mockRejectedValue(error)

        const { req, res, next } = crearMocks({}, { id: '10' })

        await agendaController.desactivar(req, res, next)

        expect(next).toHaveBeenCalledWith(error)
        expect(res.status).not.toHaveBeenCalled()
    })
})

describe('agendaController.activar', () => {
    it('debe responder 400 ante un ID inválido', async () => {
        const { req, res, next } = crearMocks({}, { id: 'abc' })

        await agendaController.activar(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 400 }),
        )
        expect(agendaService.activar).not.toHaveBeenCalled()
    })

    it('debe responder 404 si la agenda no existe', async () => {
        vi.mocked(agendaService.activar).mockRejectedValue(
            new AppError(404, 'Agenda no encontrada'),
        )

        const { req, res, next } = crearMocks({}, { id: '999' })

        await agendaController.activar(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 404 }),
        )
        expect(res.status).not.toHaveBeenCalled()
    })

    it('debe responder 409 si hay superposición con otra agenda activa', async () => {
        vi.mocked(agendaService.activar).mockRejectedValue(
            new AppError(
                409,
                'Ya existe una agenda activa para el profesional en ese día y horario',
            ),
        )

        const { req, res, next } = crearMocks({}, { id: '10' })

        await agendaController.activar(req, res, next)

        expect(next).toHaveBeenCalledWith(
            expect.objectContaining({ statusCode: 409 }),
        )
        expect(res.status).not.toHaveBeenCalled()
    })

    it('debe responder 200 con la agenda activada', async () => {
        vi.mocked(agendaService.activar).mockResolvedValue(agenda as never)

        const { req, res, next } = crearMocks({}, { id: '10' })

        await agendaController.activar(req, res, next)

        expect(agendaService.activar).toHaveBeenCalledWith(10)
        expect(res.status).toHaveBeenCalledWith(200)
        expect(res.json).toHaveBeenCalledWith(agenda)
        expect(next).not.toHaveBeenCalled()
    })

    it('debe delegar el error inesperado al middleware con next', async () => {
        const error = new Error('Error de DB')
        vi.mocked(agendaService.activar).mockRejectedValue(error)

        const { req, res, next } = crearMocks({}, { id: '10' })

        await agendaController.activar(req, res, next)

        expect(next).toHaveBeenCalledWith(error)
        expect(res.status).not.toHaveBeenCalled()
    })
})
