import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Op } from 'sequelize'

vi.mock('../../src/models/index.js', async () => {
    const mocks = await import('../helpers/mocksModelos.js')

    return mocks.modelosMock()
})

import {
    profesionalModel,
    tarifaProfesionalModel,
} from '../helpers/mocksModelos.js'
import { tarifaProfesionalService } from '../../src/services/tarifaProfesionalService.js'

const profesional = {
    id: 5,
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

const datosEspecialidad = {
    alcance: 'ESPECIALIDAD',
    especialidad: 'Kinesiología',
    tipoEspacio: 'GIMNASIO',
    precioPorHora: 100,
    fechaDesde: '2026-01-01',
    fechaHasta: null,
}

const datosProfesional = {
    alcance: 'PROFESIONAL',
    profesionalId: 5,
    tipoEspacio: 'CONSULTORIO',
    precioPorHora: '150.5',
    fechaDesde: '2026-01-01',
}

beforeEach(() => {
    vi.resetAllMocks()
})

describe('tarifaProfesionalService.listar', () => {
    it('debe listar con relaciones y orden por fecha e id', async () => {
        vi.mocked(tarifaProfesionalModel.findAll).mockResolvedValue([
            tarifaEspecialidad,
        ] as never)

        const resultado = await tarifaProfesionalService.listar()

        expect(tarifaProfesionalModel.findAll).toHaveBeenCalledWith({
            where: {},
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
            ],
            order: [
                ['fechaDesde', 'DESC'],
                ['id', 'DESC'],
            ],
        })
        expect(resultado).toEqual([tarifaEspecialidad])
    })

    it('debe aplicar todos los filtros', async () => {
        vi.mocked(tarifaProfesionalModel.findAll).mockResolvedValue([] as never)

        await tarifaProfesionalService.listar({
            alcance: 'PROFESIONAL',
            profesionalId: 5,
            tipoEspacio: 'GIMNASIO',
            vigente: true,
        })

        expect(tarifaProfesionalModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    alcance: 'PROFESIONAL',
                    profesionalId: 5,
                    tipoEspacio: 'GIMNASIO',
                    fechaHasta: { [Op.is]: null },
                },
            }),
        )
    })

    it('debe filtrar no vigentes con fechaHasta no nula', async () => {
        vi.mocked(tarifaProfesionalModel.findAll).mockResolvedValue([] as never)

        await tarifaProfesionalService.listar({ vigente: false })

        expect(tarifaProfesionalModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { fechaHasta: { [Op.not]: null } },
            }),
        )
    })

    it('debe rechazar filtros inválidos con 400', async () => {
        await expect(
            tarifaProfesionalService.listar({ alcance: 'OTRO' as never }),
        ).rejects.toMatchObject({ statusCode: 400 })
        await expect(
            tarifaProfesionalService.listar({ profesionalId: 0 }),
        ).rejects.toMatchObject({ statusCode: 400 })
        await expect(
            tarifaProfesionalService.listar({ tipoEspacio: 'OTRO' as never }),
        ).rejects.toMatchObject({ statusCode: 400 })
        await expect(
            tarifaProfesionalService.listar({ vigente: 'true' as never }),
        ).rejects.toMatchObject({ statusCode: 400 })
        expect(tarifaProfesionalModel.findAll).not.toHaveBeenCalled()
    })

    it('debe buscar por especialidad o datos del profesional', async () => {
        vi.mocked(tarifaProfesionalModel.findAll).mockResolvedValue([] as never)

        await tarifaProfesionalService.listar({ busqueda: 'cardio' })

        expect(tarifaProfesionalModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.and]: [
                        {},
                        {
                            [Op.or]: [
                                { especialidad: { [Op.iLike]: '%cardio%' } },
                                {
                                    '$profesional.nombre$': {
                                        [Op.iLike]: '%cardio%',
                                    },
                                },
                                {
                                    '$profesional.apellido$': {
                                        [Op.iLike]: '%cardio%',
                                    },
                                },
                                {
                                    '$profesional.especialidad$': {
                                        [Op.iLike]: '%cardio%',
                                    },
                                },
                            ],
                        },
                    ],
                },
            }),
        )
    })

    it('debe buscar también por id cuando el término es numérico', async () => {
        vi.mocked(tarifaProfesionalModel.findAll).mockResolvedValue([] as never)

        await tarifaProfesionalService.listar({ busqueda: '5' })

        expect(tarifaProfesionalModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.and]: [
                        {},
                        expect.objectContaining({
                            [Op.or]: expect.arrayContaining([
                                { id: 5 },
                                { profesionalId: 5 },
                            ]),
                        }),
                    ],
                },
            }),
        )
    })

    it('debe combinar la búsqueda con los filtros existentes', async () => {
        vi.mocked(tarifaProfesionalModel.findAll).mockResolvedValue([] as never)

        await tarifaProfesionalService.listar({
            vigente: true,
            busqueda: 'cardio',
        })

        expect(tarifaProfesionalModel.findAll).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.and]: [
                        { fechaHasta: { [Op.is]: null } },
                        expect.objectContaining({
                            [Op.or]: expect.any(Array),
                        }),
                    ],
                },
            }),
        )
    })
})

describe('tarifaProfesionalService.buscarPorId', () => {
    it('debe rechazar un ID inválido con 400', async () => {
        await expect(
            tarifaProfesionalService.buscarPorId(0),
        ).rejects.toMatchObject({ statusCode: 400 })
        expect(tarifaProfesionalModel.findByPk).not.toHaveBeenCalled()
    })

    it('debe retornar la tarifa con el profesional', async () => {
        vi.mocked(tarifaProfesionalModel.findByPk).mockResolvedValue(
            tarifaProfesional as never,
        )

        const resultado = await tarifaProfesionalService.buscarPorId(11)

        expect(tarifaProfesionalModel.findByPk).toHaveBeenCalledWith(11, {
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
            ],
        })
        expect(resultado).toEqual(tarifaProfesional)
    })

    it('debe retornar null si no existe', async () => {
        vi.mocked(tarifaProfesionalModel.findByPk).mockResolvedValue(null)

        await expect(
            tarifaProfesionalService.buscarPorId(999),
        ).resolves.toBeNull()
    })
})

describe('tarifaProfesionalService.crear - validaciones', () => {
    it('debe rechazar datos nulos', async () => {
        await expect(
            tarifaProfesionalService.crear(null as never),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('debe rechazar alcance inválido', async () => {
        await expect(
            tarifaProfesionalService.crear({
                ...datosEspecialidad,
                alcance: 'OTRO' as never,
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('debe rechazar tipo de espacio inválido', async () => {
        await expect(
            tarifaProfesionalService.crear({
                ...datosEspecialidad,
                tipoEspacio: 'OTRO' as never,
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('debe rechazar precio inválido', async () => {
        await expect(
            tarifaProfesionalService.crear({
                ...datosEspecialidad,
                precioPorHora: 'abc',
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
        await expect(
            tarifaProfesionalService.crear({
                ...datosEspecialidad,
                precioPorHora: 0,
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
        await expect(
            tarifaProfesionalService.crear({
                ...datosEspecialidad,
                precioPorHora: 100.555,
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('debe rechazar fechas inválidas', async () => {
        await expect(
            tarifaProfesionalService.crear({
                ...datosEspecialidad,
                fechaDesde: '2026-13-01',
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
        await expect(
            tarifaProfesionalService.crear({
                ...datosEspecialidad,
                fechaHasta: '2025-12-31',
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('debe exigir especialidad sin profesional', async () => {
        await expect(
            tarifaProfesionalService.crear({
                ...datosEspecialidad,
                especialidad: undefined,
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
        await expect(
            tarifaProfesionalService.crear({
                ...datosEspecialidad,
                profesionalId: 5,
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('debe exigir profesional sin especialidad', async () => {
        await expect(
            tarifaProfesionalService.crear({
                ...datosProfesional,
                profesionalId: undefined,
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
        await expect(
            tarifaProfesionalService.crear({
                ...datosProfesional,
                especialidad: 'Kinesiología',
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('no debe consultar modelos cuando falla la validación', async () => {
        await expect(
            tarifaProfesionalService.crear({
                ...datosEspecialidad,
                precioPorHora: 'abc',
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
        expect(profesionalModel.findOne).not.toHaveBeenCalled()
        expect(tarifaProfesionalModel.findAll).not.toHaveBeenCalled()
        expect(tarifaProfesionalModel.create).not.toHaveBeenCalled()
    })
})

describe('tarifaProfesionalService.crear - referencias y alta', () => {
    it('debe responder 404 si no existe la especialidad', async () => {
        vi.mocked(profesionalModel.findOne).mockResolvedValue(null)

        await expect(
            tarifaProfesionalService.crear(datosEspecialidad),
        ).rejects.toMatchObject({ statusCode: 404 })
        expect(tarifaProfesionalModel.create).not.toHaveBeenCalled()
    })

    it('debe responder 404 si no existe el profesional', async () => {
        vi.mocked(profesionalModel.findByPk).mockResolvedValue(null)

        await expect(
            tarifaProfesionalService.crear(datosProfesional),
        ).rejects.toMatchObject({ statusCode: 404 })
        expect(tarifaProfesionalModel.create).not.toHaveBeenCalled()
    })

    it('debe crear una tarifa por especialidad normalizando el precio', async () => {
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

        const resultado =
            await tarifaProfesionalService.crear(datosEspecialidad)

        expect(tarifaProfesionalModel.create).toHaveBeenCalledWith({
            alcance: 'ESPECIALIDAD',
            especialidad: 'Kinesiología',
            profesionalId: null,
            tipoEspacio: 'GIMNASIO',
            precioPorHora: '100.00',
            fechaDesde: '2026-01-01',
            fechaHasta: null,
        })
        expect(resultado).toEqual(tarifaEspecialidad)
    })

    it('debe crear una tarifa por profesional normalizando el precio', async () => {
        vi.mocked(profesionalModel.findByPk).mockResolvedValue(
            profesional as never,
        )
        vi.mocked(tarifaProfesionalModel.findAll).mockResolvedValue([] as never)
        vi.mocked(tarifaProfesionalModel.create).mockResolvedValue({
            id: 11,
        } as never)
        vi.mocked(tarifaProfesionalModel.findByPk).mockResolvedValue(
            tarifaProfesional as never,
        )

        await tarifaProfesionalService.crear(datosProfesional)

        expect(tarifaProfesionalModel.create).toHaveBeenCalledWith({
            alcance: 'PROFESIONAL',
            especialidad: null,
            profesionalId: 5,
            tipoEspacio: 'CONSULTORIO',
            precioPorHora: '150.50',
            fechaDesde: '2026-01-01',
            fechaHasta: null,
        })
    })
})

describe('tarifaProfesionalService.crear - solapamiento', () => {
    function prepararAlta(candidatas: object[]) {
        vi.mocked(profesionalModel.findOne).mockResolvedValue(
            profesional as never,
        )
        vi.mocked(tarifaProfesionalModel.findAll).mockResolvedValue(
            candidatas as never,
        )
        vi.mocked(tarifaProfesionalModel.create).mockResolvedValue({
            id: 10,
        } as never)
        vi.mocked(tarifaProfesionalModel.findByPk).mockResolvedValue(
            tarifaEspecialidad as never,
        )
    }

    it('debe responder 409 si ya existe una tarifa vigente para la misma clave', async () => {
        prepararAlta([tarifaEspecialidad])

        await expect(
            tarifaProfesionalService.crear(datosEspecialidad),
        ).rejects.toMatchObject({ statusCode: 409 })
        expect(tarifaProfesionalModel.create).not.toHaveBeenCalled()
    })

    it('debe responder 409 si se superpone con una tarifa cerrada', async () => {
        prepararAlta([
            {
                ...tarifaEspecialidad,
                fechaDesde: '2026-01-01',
                fechaHasta: '2026-12-31',
            },
        ])

        await expect(
            tarifaProfesionalService.crear({
                ...datosEspecialidad,
                fechaDesde: '2026-06-01',
                fechaHasta: '2026-06-30',
            }),
        ).rejects.toMatchObject({ statusCode: 409 })
    })

    it('no debe considerar conflicto si termina un día antes', async () => {
        prepararAlta([
            {
                ...tarifaEspecialidad,
                fechaDesde: '2026-01-01',
                fechaHasta: '2026-12-31',
            },
        ])

        await tarifaProfesionalService.crear({
            ...datosEspecialidad,
            fechaDesde: '2027-01-01',
            fechaHasta: null,
        })

        expect(tarifaProfesionalModel.create).toHaveBeenCalled()
    })

    it('debe considerar conflicto si empieza el día que termina la otra', async () => {
        prepararAlta([
            {
                ...tarifaEspecialidad,
                fechaDesde: '2026-01-01',
                fechaHasta: '2026-12-31',
            },
        ])

        await expect(
            tarifaProfesionalService.crear({
                ...datosEspecialidad,
                fechaDesde: '2026-12-31',
                fechaHasta: null,
            }),
        ).rejects.toMatchObject({ statusCode: 409 })
    })

    it('debe consultar solo la clave correspondiente', async () => {
        prepararAlta([])

        await tarifaProfesionalService.crear(datosEspecialidad)

        expect(tarifaProfesionalModel.findAll).toHaveBeenCalledWith({
            where: {
                alcance: 'ESPECIALIDAD',
                especialidad: 'Kinesiología',
                tipoEspacio: 'GIMNASIO',
            },
        })
    })
})

describe('tarifaProfesionalService.actualizar', () => {
    it('debe responder 404 si la tarifa no existe', async () => {
        vi.mocked(tarifaProfesionalModel.findByPk).mockResolvedValue(null)

        await expect(
            tarifaProfesionalService.actualizar(999, { precioPorHora: 200 }),
        ).rejects.toMatchObject({ statusCode: 404 })
        expect(tarifaProfesionalModel.update).not.toHaveBeenCalled()
    })

    it('debe rechazar un update vacío con 400', async () => {
        vi.mocked(tarifaProfesionalModel.findByPk).mockResolvedValue(
            tarifaEspecialidad as never,
        )

        await expect(
            tarifaProfesionalService.actualizar(10, {}),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('debe cerrar la vigencia sin cambiar el resto', async () => {
        vi.mocked(tarifaProfesionalModel.findByPk)
            .mockResolvedValueOnce(tarifaEspecialidad as never)
            .mockResolvedValueOnce({
                ...tarifaEspecialidad,
                fechaHasta: '2026-03-31',
            } as never)
        vi.mocked(profesionalModel.findOne).mockResolvedValue(
            profesional as never,
        )
        vi.mocked(tarifaProfesionalModel.findAll).mockResolvedValue([] as never)
        vi.mocked(tarifaProfesionalModel.update).mockResolvedValue([1] as never)

        await tarifaProfesionalService.actualizar(10, {
            fechaHasta: '2026-03-31',
        })

        expect(tarifaProfesionalModel.update).toHaveBeenCalledWith(
            {
                alcance: 'ESPECIALIDAD',
                especialidad: 'Kinesiología',
                profesionalId: null,
                tipoEspacio: 'GIMNASIO',
                precioPorHora: '100.00',
                fechaDesde: '2026-01-01',
                fechaHasta: '2026-03-31',
            },
            { where: { id: 10 } },
        )
    })

    it('debe excluirse a sí misma del solapamiento', async () => {
        vi.mocked(tarifaProfesionalModel.findByPk)
            .mockResolvedValueOnce(tarifaEspecialidad as never)
            .mockResolvedValueOnce(tarifaEspecialidad as never)
        vi.mocked(profesionalModel.findOne).mockResolvedValue(
            profesional as never,
        )
        vi.mocked(tarifaProfesionalModel.findAll).mockResolvedValue([
            tarifaEspecialidad,
        ] as never)
        vi.mocked(tarifaProfesionalModel.update).mockResolvedValue([1] as never)

        await tarifaProfesionalService.actualizar(10, {
            precioPorHora: '120.00',
        })

        expect(tarifaProfesionalModel.findAll).toHaveBeenCalledWith({
            where: {
                alcance: 'ESPECIALIDAD',
                especialidad: 'Kinesiología',
                tipoEspacio: 'GIMNASIO',
                id: { [Op.ne]: 10 },
            },
        })
    })
})

describe('tarifaProfesionalService.obtenerAplicable', () => {
    const whereBase = {
        tipoEspacio: 'GIMNASIO',
        fechaDesde: { [Op.lte]: '2026-03-15' },
        [Op.or]: [
            { fechaHasta: { [Op.is]: null } },
            { fechaHasta: { [Op.gte]: '2026-03-15' } },
        ],
    }

    it('debe responder 404 si el profesional no existe', async () => {
        vi.mocked(profesionalModel.findByPk).mockResolvedValue(null)

        await expect(
            tarifaProfesionalService.obtenerAplicable(
                5,
                'GIMNASIO',
                '2026-03-15',
            ),
        ).rejects.toMatchObject({ statusCode: 404 })
        expect(tarifaProfesionalModel.findOne).not.toHaveBeenCalled()
    })

    it('debe preferir la tarifa del profesional sobre la de especialidad', async () => {
        vi.mocked(profesionalModel.findByPk).mockResolvedValue(
            profesional as never,
        )
        vi.mocked(tarifaProfesionalModel.findOne).mockResolvedValueOnce(
            tarifaProfesional as never,
        )

        const resultado = await tarifaProfesionalService.obtenerAplicable(
            5,
            'GIMNASIO',
            '2026-03-15',
        )

        expect(tarifaProfesionalModel.findOne).toHaveBeenCalledTimes(1)
        expect(tarifaProfesionalModel.findOne).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    ...whereBase,
                    alcance: 'PROFESIONAL',
                    profesionalId: 5,
                },
            }),
        )
        expect(resultado).toEqual(tarifaProfesional)
    })

    it('debe caer a la tarifa por especialidad si no hay una propia', async () => {
        vi.mocked(profesionalModel.findByPk).mockResolvedValue(
            profesional as never,
        )
        vi.mocked(tarifaProfesionalModel.findOne)
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce(tarifaEspecialidad as never)

        const resultado = await tarifaProfesionalService.obtenerAplicable(
            5,
            'GIMNASIO',
            '2026-03-15',
        )

        expect(tarifaProfesionalModel.findOne).toHaveBeenCalledTimes(2)
        expect(tarifaProfesionalModel.findOne).toHaveBeenLastCalledWith(
            expect.objectContaining({
                where: {
                    ...whereBase,
                    alcance: 'ESPECIALIDAD',
                    especialidad: 'Kinesiología',
                },
            }),
        )
        expect(resultado).toEqual(tarifaEspecialidad)
    })

    it('debe retornar null si el profesional no tiene especialidad', async () => {
        vi.mocked(profesionalModel.findByPk).mockResolvedValue({
            ...profesional,
            especialidad: null,
        } as never)
        vi.mocked(tarifaProfesionalModel.findOne).mockResolvedValue(null)

        const resultado = await tarifaProfesionalService.obtenerAplicable(
            5,
            'GIMNASIO',
            '2026-03-15',
        )

        expect(resultado).toBeNull()
        expect(tarifaProfesionalModel.findOne).toHaveBeenCalledTimes(1)
    })
})
