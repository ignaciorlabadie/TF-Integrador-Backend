import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../src/models/index.js', async () => {
    const mocks = await import('../helpers/mocksModelos.js')

    return mocks.modelosMock()
})

import {
    pagoProfesionalModel,
    profesionalModel,
} from '../helpers/mocksModelos.js'
import { calculoPagoProfesionalService } from '../../src/services/calculoPagoProfesionalService.js'
import { pagoProfesionalService } from '../../src/services/pagoProfesionalService.js'

const profesional = {
    id: 5,
    nombre: 'Ana',
    apellido: 'López',
    matricula: 'MP-12345',
    especialidad: 'Kinesiología',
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
        email: 'admin@tfi.local.com',
    },
}

const datosCreacion = {
    profesionalId: 5,
    periodo: '2026-03',
    tipoEspacio: 'GIMNASIO',
    horasCalculadas: 20,
    montoCalculado: 2000,
    montoConfirmado: 2100.5,
    comentario: '  Ajuste  ',
    fechaPago: '2026-03-31',
    confirmadoPorUsuarioId: 1,
}

beforeEach(() => {
    vi.resetAllMocks()
})

afterEach(() => {
    vi.restoreAllMocks()
})

describe('pagoProfesionalService.listar', () => {
    it('debe aplicar filtros, relaciones y orden', async () => {
        vi.mocked(pagoProfesionalModel.findAll).mockResolvedValue([
            pago,
        ] as never)

        const resultado = await pagoProfesionalService.listar({
            profesionalId: 5,
            periodo: '2026-03',
            tipoEspacio: 'GIMNASIO',
        })

        expect(pagoProfesionalModel.findAll).toHaveBeenCalledWith({
            where: {
                profesionalId: 5,
                periodo: '2026-03',
                tipoEspacio: 'GIMNASIO',
            },
            include: [
                {
                    model: profesionalModel,
                    as: 'profesional',
                    attributes: [
                        'id',
                        'nombre',
                        'apellido',
                        'especialidad',
                        'matricula',
                    ],
                },
                {
                    model: expect.anything(),
                    as: 'confirmadoPor',
                    attributes: ['id', 'email'],
                },
            ],
            order: [
                ['periodo', 'DESC'],
                ['tipoEspacio', 'ASC'],
                ['id', 'DESC'],
            ],
        })
        expect(resultado).toEqual([pago])
    })

    it('debe rechazar filtros inválidos con 400', async () => {
        await expect(
            pagoProfesionalService.listar({ profesionalId: 0 }),
        ).rejects.toMatchObject({ statusCode: 400 })
        await expect(
            pagoProfesionalService.listar({ periodo: '2026-13' }),
        ).rejects.toMatchObject({ statusCode: 400 })
        await expect(
            pagoProfesionalService.listar({
                tipoEspacio: 'OTRO' as never,
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
        expect(pagoProfesionalModel.findAll).not.toHaveBeenCalled()
    })
})

describe('pagoProfesionalService.buscarPorId', () => {
    it('debe rechazar un ID inválido con 400', async () => {
        await expect(
            pagoProfesionalService.buscarPorId(0),
        ).rejects.toMatchObject({ statusCode: 400 })
        expect(pagoProfesionalModel.findByPk).not.toHaveBeenCalled()
    })

    it('debe retornar el pago con relaciones', async () => {
        vi.mocked(pagoProfesionalModel.findByPk).mockResolvedValue(
            pago as never,
        )

        const resultado = await pagoProfesionalService.buscarPorId(1)

        expect(resultado).toEqual(pago)
        expect(pagoProfesionalModel.findByPk).toHaveBeenCalledWith(1, {
            include: expect.any(Array),
        })
    })
})

describe('pagoProfesionalService.crear', () => {
    it('debe rechazar datos nulos con 400', async () => {
        await expect(
            pagoProfesionalService.crear(null as never),
        ).rejects.toMatchObject({ statusCode: 400 })
        expect(pagoProfesionalModel.create).not.toHaveBeenCalled()
    })

    it('debe rechazar periodo inválido con 400', async () => {
        await expect(
            pagoProfesionalService.crear({
                ...datosCreacion,
                periodo: '2026-00',
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('debe rechazar tipo de espacio inválido con 400', async () => {
        await expect(
            pagoProfesionalService.crear({
                ...datosCreacion,
                tipoEspacio: 'OTRO' as never,
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('debe rechazar horas negativas con 400', async () => {
        await expect(
            pagoProfesionalService.crear({
                ...datosCreacion,
                horasCalculadas: -1,
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('debe rechazar monto confirmado 0 con 400', async () => {
        await expect(
            pagoProfesionalService.crear({
                ...datosCreacion,
                montoConfirmado: 0,
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('debe rechazar fecha inválida con 400', async () => {
        await expect(
            pagoProfesionalService.crear({
                ...datosCreacion,
                fechaPago: '2026-02-30',
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('debe responder 404 si el profesional no existe', async () => {
        vi.mocked(profesionalModel.findByPk).mockResolvedValue(null)

        await expect(
            pagoProfesionalService.crear(datosCreacion),
        ).rejects.toMatchObject({ statusCode: 404 })
        expect(pagoProfesionalModel.create).not.toHaveBeenCalled()
    })

    it('debe responder 409 si ya existe pago para la triple clave', async () => {
        vi.mocked(profesionalModel.findByPk).mockResolvedValue(
            profesional as never,
        )
        vi.mocked(pagoProfesionalModel.findOne).mockResolvedValue(pago as never)

        await expect(
            pagoProfesionalService.crear(datosCreacion),
        ).rejects.toMatchObject({ statusCode: 409 })
        expect(pagoProfesionalModel.findOne).toHaveBeenCalledWith({
            where: {
                profesionalId: 5,
                periodo: '2026-03',
                tipoEspacio: 'GIMNASIO',
            },
        })
        expect(pagoProfesionalModel.create).not.toHaveBeenCalled()
    })

    it('debe crear el pago normalizado con estado PAGADO', async () => {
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

        const resultado = await pagoProfesionalService.crear(datosCreacion)

        expect(pagoProfesionalModel.create).toHaveBeenCalledWith({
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
        })
        expect(resultado).toEqual(pago)
    })

    it('debe permitir montoCalculado nulo', async () => {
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

        await pagoProfesionalService.crear({
            ...datosCreacion,
            montoCalculado: null,
        })

        expect(pagoProfesionalModel.create).toHaveBeenCalledWith(
            expect.objectContaining({ montoCalculado: null }),
        )
    })
})

describe('pagoProfesionalService.actualizar', () => {
    it('debe responder 404 si el pago no existe', async () => {
        vi.mocked(pagoProfesionalModel.findByPk).mockResolvedValue(null)

        await expect(
            pagoProfesionalService.actualizar(999, {
                montoConfirmado: 100,
            }),
        ).rejects.toMatchObject({ statusCode: 404 })
        expect(pagoProfesionalModel.update).not.toHaveBeenCalled()
    })

    it('debe rechazar un update vacío con 400', async () => {
        vi.mocked(pagoProfesionalModel.findByPk).mockResolvedValue(
            pago as never,
        )

        await expect(
            pagoProfesionalService.actualizar(1, {}),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('debe actualizar solo monto, comentario y fecha', async () => {
        vi.mocked(pagoProfesionalModel.findByPk)
            .mockResolvedValueOnce(pago as never)
            .mockResolvedValueOnce(pago as never)
        vi.mocked(pagoProfesionalModel.update).mockResolvedValue([1] as never)

        await pagoProfesionalService.actualizar(1, {
            montoConfirmado: 2200.5,
            comentario: '  Corregido  ',
            fechaPago: '2026-04-01',
        })

        expect(pagoProfesionalModel.update).toHaveBeenCalledWith(
            {
                montoConfirmado: '2200.50',
                comentario: 'Corregido',
                fechaPago: '2026-04-01',
            },
            { where: { id: 1 } },
        )
    })
})

describe('pagoProfesionalService.recalcular', () => {
    it('debe responder 404 si el pago no existe', async () => {
        vi.mocked(pagoProfesionalModel.findByPk).mockResolvedValue(null)

        await expect(
            pagoProfesionalService.recalcular(999),
        ).rejects.toMatchObject({ statusCode: 404 })
    })

    it('debe actualizar solo horasCalculadas y montoCalculado', async () => {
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

        await pagoProfesionalService.recalcular(1)

        expect(calculoPagoProfesionalService.calcular).toHaveBeenCalledWith({
            profesionalId: 5,
            periodo: '2026-03',
            tipoEspacio: 'GIMNASIO',
        })
        expect(pagoProfesionalModel.update).toHaveBeenCalledWith(
            {
                horasCalculadas: '25.00',
                montoCalculado: '2500.00',
            },
            { where: { id: 1 } },
        )
    })
})
