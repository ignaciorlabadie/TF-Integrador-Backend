import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Op } from 'sequelize'

vi.mock('../../src/models/index.js', async () => {
    const mocks = await import('../helpers/mocksModelos.js')

    return mocks.modelosMock()
})

import {
    asignacionEspacioModel,
    espacioModel,
    profesionalModel,
} from '../helpers/mocksModelos.js'
import { calculoPagoProfesionalService } from '../../src/services/calculoPagoProfesionalService.js'
import { tarifaProfesionalService } from '../../src/services/tarifaProfesionalService.js'

const espacioGimnasio = {
    id: 10,
    nombre: 'Sala 1',
    tipo: 'GIMNASIO',
}

const espacioConsultorio = {
    id: 20,
    nombre: 'Consultorio 1',
    tipo: 'CONSULTORIO',
}

const profesional = {
    id: 5,
    nombre: 'Ana',
    apellido: 'López',
    matricula: 'MP-12345',
    especialidad: 'Kinesiología',
}

const tarifa100 = {
    id: 10,
    alcance: 'ESPECIALIDAD',
    especialidad: 'Kinesiología',
    profesionalId: null,
    tipoEspacio: 'GIMNASIO',
    precioPorHora: '100.00',
    fechaDesde: '2026-01-01',
    fechaHasta: null,
}

const tarifa200 = {
    id: 11,
    alcance: 'PROFESIONAL',
    especialidad: null,
    profesionalId: 5,
    tipoEspacio: 'GIMNASIO',
    precioPorHora: '200.00',
    fechaDesde: '2026-03-16',
    fechaHasta: null,
}

const asignacionFija = {
    id: 1,
    espacioId: 10,
    profesionalId: 5,
    tipo: 'FIJA',
    diaSemana: 'DOMINGO',
    fecha: null,
    horaInicio: '08:00:00',
    horaFin: '12:00:00',
    get: (campo: string) => (campo === 'espacio' ? espacioGimnasio : undefined),
}

const asignacionEspecifica = {
    id: 2,
    espacioId: 20,
    profesionalId: 5,
    tipo: 'ESPECIFICA',
    diaSemana: null,
    fecha: '2026-03-10',
    horaInicio: '09:00:00',
    horaFin: '13:00:00',
    get: (campo: string) =>
        campo === 'espacio' ? espacioConsultorio : undefined,
}

beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(profesionalModel.findByPk).mockResolvedValue(profesional as never)
    vi.mocked(asignacionEspacioModel.findAll).mockResolvedValue([] as never)
})

afterEach(() => {
    vi.restoreAllMocks()
})

describe('calculoPagoProfesionalService.calcular - validaciones', () => {
    it('debe rechazar datos nulos con 400', async () => {
        await expect(
            calculoPagoProfesionalService.calcular(null as never),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('debe rechazar un profesionalId inválido con 400', async () => {
        await expect(
            calculoPagoProfesionalService.calcular({
                profesionalId: 0,
                periodo: '2026-03',
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('debe rechazar un periodo inválido con 400', async () => {
        await expect(
            calculoPagoProfesionalService.calcular({
                profesionalId: 5,
                periodo: '2026-13',
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
        await expect(
            calculoPagoProfesionalService.calcular({
                profesionalId: 5,
                periodo: '03-2026',
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('debe rechazar un tipoEspacio inválido con 400', async () => {
        await expect(
            calculoPagoProfesionalService.calcular({
                profesionalId: 5,
                periodo: '2026-03',
                tipoEspacio: 'OTRO' as never,
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('debe responder 404 si el profesional no existe', async () => {
        vi.mocked(profesionalModel.findByPk).mockResolvedValue(null)

        await expect(
            calculoPagoProfesionalService.calcular({
                profesionalId: 5,
                periodo: '2026-03',
            }),
        ).rejects.toMatchObject({ statusCode: 404 })
        expect(asignacionEspacioModel.findAll).not.toHaveBeenCalled()
    })
})

describe('calculoPagoProfesionalService.calcular - FIJA', () => {
    it('debe expandir una asignación fija a todas las fechas del mes', async () => {
        vi.spyOn(
            tarifaProfesionalService,
            'obtenerAplicable',
        ).mockResolvedValue(tarifa100 as never)
        vi.mocked(asignacionEspacioModel.findAll).mockResolvedValue([
            asignacionFija,
        ] as never)

        const resultado = await calculoPagoProfesionalService.calcular({
            profesionalId: 5,
            periodo: '2026-03',
            tipoEspacio: 'GIMNASIO',
        })

        expect(asignacionEspacioModel.findAll).toHaveBeenCalledWith({
            where: {
                profesionalId: 5,
                [Op.or]: [
                    { tipo: 'FIJA' },
                    {
                        tipo: 'ESPECIFICA',
                        fecha: {
                            [Op.between]: ['2026-03-01', '2026-03-31'],
                        },
                    },
                ],
            },
            include: [
                {
                    model: espacioModel,
                    as: 'espacio',
                    attributes: ['id', 'nombre', 'tipo'],
                },
            ],
            order: [
                ['fecha', 'ASC'],
                ['diaSemana', 'ASC'],
                ['id', 'ASC'],
            ],
        })

        expect(resultado.items).toHaveLength(1)
        expect(resultado.items[0]).toMatchObject({
            tipoEspacio: 'GIMNASIO',
            horasCalculadas: '20.00',
            montoCalculado: '2000.00',
        })
        expect(resultado.items[0]?.detalle).toHaveLength(5)
        expect(resultado.items[0]?.detalle.map((item) => item.fecha)).toEqual([
            '2026-03-01',
            '2026-03-08',
            '2026-03-15',
            '2026-03-22',
            '2026-03-29',
        ])
        expect(resultado.items[0]?.detalle[0]).toMatchObject({
            asignacionId: 1,
            tipo: 'FIJA',
            diaSemana: 'DOMINGO',
            fecha: '2026-03-01',
            horaInicio: '08:00',
            horaFin: '12:00',
            horas: '4.00',
            monto: '400.00',
            tarifaId: 10,
        })
        expect(resultado.items[0]?.tarifaAplicada).toMatchObject({
            id: 10,
            precioPorHora: '100.00',
        })
        expect(resultado.items[0]?.observaciones).toEqual([])
    })
})

describe('calculoPagoProfesionalService.calcular - ESPECIFICA', () => {
    it('debe contar solo asignaciones específicas del periodo', async () => {
        vi.spyOn(
            tarifaProfesionalService,
            'obtenerAplicable',
        ).mockResolvedValue(tarifa100 as never)
        vi.mocked(asignacionEspacioModel.findAll).mockResolvedValue([
            asignacionEspecifica,
        ] as never)

        const resultado = await calculoPagoProfesionalService.calcular({
            profesionalId: 5,
            periodo: '2026-03',
        })

        const item = resultado.items.find(
            (item) => item.tipoEspacio === 'CONSULTORIO',
        )

        expect(item?.horasCalculadas).toBe('4.00')
        expect(item?.montoCalculado).toBe('400.00')
        expect(item?.detalle).toHaveLength(1)
        expect(item?.detalle[0]?.fecha).toBe('2026-03-10')
        expect(item?.detalle[0]?.asignacionId).toBe(2)
    })
})

describe('calculoPagoProfesionalService.calcular - prorrateo', () => {
    it('debe usar la tarifa vigente en cada fecha', async () => {
        vi.spyOn(
            tarifaProfesionalService,
            'obtenerAplicable',
        ).mockImplementation(async (_profesionalId, _tipoEspacio, fecha) =>
            fecha <= '2026-03-15' ? (tarifa100 as never) : (tarifa200 as never),
        )
        vi.mocked(asignacionEspacioModel.findAll).mockResolvedValue([
            asignacionFija,
        ] as never)

        const resultado = await calculoPagoProfesionalService.calcular({
            profesionalId: 5,
            periodo: '2026-03',
            tipoEspacio: 'GIMNASIO',
        })

        const item = resultado.items[0]

        expect(item?.horasCalculadas).toBe('20.00')
        expect(item?.montoCalculado).toBe('2800.00')
        expect(item?.detalle.map((detalle) => detalle.tarifaId)).toEqual([
            10, 10, 10, 11, 11,
        ])
        expect(item?.detalle.map((detalle) => detalle.monto)).toEqual([
            '400.00',
            '400.00',
            '400.00',
            '800.00',
            '800.00',
        ])
        expect(item?.tarifasAplicadas.map((tarifa) => tarifa.id)).toEqual([
            10, 11,
        ])
        expect(item?.tarifaAplicada?.id).toBe(11)
        expect(item?.observaciones).toEqual([])
    })
})

describe('calculoPagoProfesionalService.calcular - SIN_TARIFA', () => {
    it('debe devolver monto null y observación SIN_TARIFA', async () => {
        vi.spyOn(
            tarifaProfesionalService,
            'obtenerAplicable',
        ).mockImplementation(async (_profesionalId, _tipoEspacio, fecha) =>
            fecha === '2026-03-01' ? (tarifa100 as never) : null,
        )
        vi.mocked(asignacionEspacioModel.findAll).mockResolvedValue([
            asignacionFija,
        ] as never)

        const resultado = await calculoPagoProfesionalService.calcular({
            profesionalId: 5,
            periodo: '2026-03',
            tipoEspacio: 'GIMNASIO',
        })

        const item = resultado.items[0]

        expect(item?.horasCalculadas).toBe('20.00')
        expect(item?.montoCalculado).toBeNull()
        expect(item?.observaciones).toEqual(['SIN_TARIFA'])
        expect(item?.detalle[0]?.monto).toBe('400.00')
        expect(item?.detalle[1]?.monto).toBeNull()
        expect(item?.detalle[1]?.tarifaId).toBeNull()
        expect(item?.tarifasAplicadas.map((tarifa) => tarifa.id)).toEqual([10])
        expect(item?.tarifaAplicada).toBeNull()
    })
})

describe('calculoPagoProfesionalService.calcular - sin asignaciones', () => {
    it('debe devolver ambos tipos en 0.00', async () => {
        vi.spyOn(
            tarifaProfesionalService,
            'obtenerAplicable',
        ).mockResolvedValue(null)

        const resultado = await calculoPagoProfesionalService.calcular({
            profesionalId: 5,
            periodo: '2026-03',
        })

        expect(resultado.items).toHaveLength(2)
        expect(resultado.items.map((item) => item.tipoEspacio)).toEqual([
            'GIMNASIO',
            'CONSULTORIO',
        ])
        for (const item of resultado.items) {
            expect(item.horasCalculadas).toBe('0.00')
            expect(item.montoCalculado).toBe('0.00')
            expect(item.detalle).toEqual([])
            expect(item.observaciones).toEqual([])
        }
    })

    it('debe devolver solo el tipo filtrado', async () => {
        vi.spyOn(
            tarifaProfesionalService,
            'obtenerAplicable',
        ).mockResolvedValue(null)

        const resultado = await calculoPagoProfesionalService.calcular({
            profesionalId: 5,
            periodo: '2026-03',
            tipoEspacio: 'CONSULTORIO',
        })

        expect(resultado.items).toHaveLength(1)
        expect(resultado.items[0]?.tipoEspacio).toBe('CONSULTORIO')
    })
})
