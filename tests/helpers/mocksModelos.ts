import { vi } from 'vitest'

function crearModeloMock() {
    return {
        findAll: vi.fn(),
        findAllByPk: vi.fn(),
        findByPk: vi.fn(),
        findOne: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        destroy: vi.fn(),
        count: vi.fn(),
        hasOne: vi.fn(),
        belongsTo: vi.fn(),
        hasMany: vi.fn(),
        belongsToMany: vi.fn(),
    }
}

export const usuarioModel = crearModeloMock()
export const pacienteModel = crearModeloMock()
export const profesionalModel = crearModeloMock()
export const turnoModel = crearModeloMock()
export const agendaModel = crearModeloMock()
export const estudioModel = crearModeloMock()
export const autorizacionEstudioModel = crearModeloMock()
export const espacioModel = crearModeloMock()
export const asignacionEspacioModel = crearModeloMock()
export const tarifaProfesionalModel = crearModeloMock()
export const pagoProfesionalModel = crearModeloMock()

export function modelosMock() {
    return {
        Usuario: usuarioModel,
        Paciente: pacienteModel,
        Profesional: profesionalModel,
        Turno: turnoModel,
        Agenda: agendaModel,
        Estudio: estudioModel,
        AutorizacionEstudio: autorizacionEstudioModel,
        Espacio: espacioModel,
        AsignacionEspacio: asignacionEspacioModel,
        TarifaProfesional: tarifaProfesionalModel,
        PagoProfesional: pagoProfesionalModel,
    }
}

export const transactionMock = vi.fn(
    async (callback: (transaction: unknown) => unknown) =>
        callback({ id: 'transaccion-mock' }),
)

export function databaseMock() {
    return {
        authenticate: vi.fn(),
        transaction: transactionMock,
        define: vi.fn(),
        queryInterface: {
            createTable: vi.fn(),
            dropTable: vi.fn(),
            renameTable: vi.fn(),
            addColumn: vi.fn(),
            removeColumn: vi.fn(),
        },
        models: {},
        addModel: vi.fn(),
        addModels: vi.fn(),
    } as Record<string, unknown>
}

/**
 * verificarToken confirma en cada request que la cuenta siga activa
 * (Usuario.count). Los tests que mandan un Bearer lo llaman después de
 * resetear los mocks para simular una cuenta activa.
 */
export function simularCuentaActiva() {
    usuarioModel.count.mockResolvedValue(1)
}
