import path from 'node:path'
import swaggerJsdoc from 'swagger-jsdoc'

const routesFiles = path
    .join(import.meta.dirname, '..', 'routes', '*.{ts,js}')
    .replaceAll('\\', '/')

const usuarioSchema = {
    type: 'object',
    description: 'Cuenta de usuario del sistema.',
    required: ['id', 'email', 'rol', 'activo', 'createdAt', 'updatedAt'],
    properties: {
        id: { type: 'integer', example: 1 },
        email: {
            type: 'string',
            format: 'email',
            example: 'admin@tfi.local.com',
        },
        rol: {
            type: 'string',
            enum: ['PACIENTE', 'PROFESIONAL', 'ADMIN'],
            example: 'ADMIN',
        },
        activo: { type: 'boolean', example: true },
        emailVerificado: {
            type: 'boolean',
            description:
                'false hasta que el usuario confirma su email con el link de bienvenida.',
            example: true,
        },
        createdAt: {
            type: 'string',
            format: 'date-time',
            example: '2026-10-10T12:00:00.000Z',
        },
        updatedAt: {
            type: 'string',
            format: 'date-time',
            example: '2026-10-10T12:00:00.000Z',
        },
    },
}

const pacienteSchema = {
    type: 'object',
    description: 'Paciente con su cuenta de usuario asociada.',
    required: [
        'id',
        'usuarioId',
        'nombre',
        'apellido',
        'dni',
        'telefono',
        'fechaNacimiento',
        'direccion',
        'createdAt',
        'updatedAt',
        'usuario',
    ],
    properties: {
        id: { type: 'integer', example: 1 },
        usuarioId: { type: 'integer', example: 4 },
        nombre: { type: 'string', example: 'Juan' },
        apellido: { type: 'string', example: 'Perez' },
        dni: { type: 'string', example: '30111222' },
        telefono: { type: 'string', example: '+5491112345678' },
        fechaNacimiento: {
            type: 'string',
            format: 'date',
            example: '1990-05-14',
        },
        direccion: { type: 'string', example: 'Av. Siempreviva 742' },
        createdAt: {
            type: 'string',
            format: 'date-time',
            example: '2026-10-10T12:00:00.000Z',
        },
        updatedAt: {
            type: 'string',
            format: 'date-time',
            example: '2026-10-10T12:00:00.000Z',
        },
        usuario: { $ref: '#/components/schemas/Usuario' },
    },
}

const pacienteResumenSchema = {
    type: 'object',
    description:
        'Vista reducida del paciente incluida en el detalle de un estudio. En el listado de estudios no incluye el DNI.',
    required: ['id', 'nombre', 'apellido'],
    properties: {
        id: { type: 'integer', example: 1 },
        nombre: { type: 'string', example: 'Juan' },
        apellido: { type: 'string', example: 'Perez' },
        dni: { type: 'string', example: '30111222' },
    },
}

const datosPaciente = {
    email: {
        type: 'string',
        format: 'email',
        description: 'Email único de la cuenta.',
        example: 'paciente@example.com',
    },
    password: {
        type: 'string',
        format: 'password',
        minLength: 8,
        maxLength: 72,
        description: 'Contraseña de 8 a 72 caracteres.',
        example: 'Password123',
    },
    nombre: {
        type: 'string',
        minLength: 2,
        maxLength: 100,
        example: 'Ana',
    },
    apellido: {
        type: 'string',
        minLength: 2,
        maxLength: 100,
        example: 'Gomez',
    },
    dni: {
        type: 'string',
        pattern: '^[0-9]{7,8}$',
        description: 'Entre 7 y 8 dígitos. Debe ser único.',
        example: '12345678',
    },
    telefono: {
        type: 'string',
        pattern: '^\\+?[0-9]{6,25}$',
        description: 'Entre 6 y 25 dígitos, con prefijo + opcional.',
        example: '+5491112345678',
    },
    fechaNacimiento: {
        type: 'string',
        format: 'date',
        description: 'Fecha YYYY-MM-DD, no futura.',
        example: '1990-05-14',
    },
    direccion: {
        type: 'string',
        minLength: 3,
        maxLength: 150,
        example: 'Calle Falsa 123',
    },
}

const actualizarPacienteSchema = {
    type: 'object',
    description:
        'Debe enviarse al menos uno de los campos. Los campos no enviados no se modifican.',
    properties: {
        nombre: datosPaciente.nombre,
        apellido: datosPaciente.apellido,
        dni: datosPaciente.dni,
        telefono: datosPaciente.telefono,
        fechaNacimiento: datosPaciente.fechaNacimiento,
        direccion: datosPaciente.direccion,
    },
}

const idEntero = { type: 'integer', minimum: 1, example: 1 }

const timestamps = {
    createdAt: {
        type: 'string',
        format: 'date-time',
        example: '2026-10-10T12:00:00.000Z',
    },
    updatedAt: {
        type: 'string',
        format: 'date-time',
        example: '2026-10-10T12:00:00.000Z',
    },
}

const diaSemana = {
    type: 'string',
    enum: [
        'LUNES',
        'MARTES',
        'MIERCOLES',
        'JUEVES',
        'VIERNES',
        'SABADO',
        'DOMINGO',
    ],
    example: 'LUNES',
}

const hora = {
    type: 'string',
    pattern: '^([01][0-9]|2[0-3]):[0-5][0-9]$',
    description: 'Hora en formato HH:mm.',
    example: '09:00',
}

const fechaISO = {
    type: 'string',
    format: 'date',
    description: 'Fecha en formato YYYY-MM-DD.',
    example: '2026-11-20',
}

const decimalConDos = {
    type: 'string',
    pattern: '^[0-9]+\\.[0-9]{2}$',
    example: '1500.00',
}

const profesionalSchema = {
    type: 'object',
    description: 'Perfil profesional con su cuenta de usuario asociada.',
    required: [
        'id',
        'usuarioId',
        'nombre',
        'apellido',
        'dni',
        'telefono',
        'matricula',
        'especialidad',
        'createdAt',
        'updatedAt',
    ],
    properties: {
        id: idEntero,
        usuarioId: { type: 'integer', example: 6 },
        nombre: { type: 'string', example: 'Maria' },
        apellido: { type: 'string', example: 'Lopez' },
        dni: { type: 'string', example: '23456789' },
        telefono: { type: 'string', example: '+5491112345678' },
        matricula: { type: 'string', example: 'MP-12345' },
        especialidad: { type: 'string', example: 'Clínica médica' },
        ...timestamps,
        usuario: { $ref: '#/components/schemas/Usuario' },
    },
}

const profesionalEstadistica = {
    type: 'object',
    required: ['id', 'nombre', 'apellido'],
    properties: {
        id: { type: 'integer', example: 2 },
        nombre: { type: 'string', example: 'Maria' },
        apellido: { type: 'string', example: 'Lopez' },
    },
}

// Respuesta común de /estadisticas: el rango consultado y un dato por
// día, mes o profesional.
function estadisticaConRango(propiedadesDato: Record<string, unknown>) {
    return {
        type: 'object',
        required: ['desde', 'hasta', 'datos'],
        properties: {
            desde: { type: 'string', format: 'date', example: '2026-12-14' },
            hasta: { type: 'string', format: 'date', example: '2026-12-20' },
            datos: {
                type: 'array',
                items: {
                    type: 'object',
                    required: Object.keys(propiedadesDato),
                    properties: propiedadesDato,
                },
            },
        },
    }
}

const profesionalPublicoSchema = {
    type: 'object',
    description:
        'Vista reducida del profesional que reciben PACIENTE y PROFESIONAL (salvo su propio perfil). No incluye DNI, teléfono, matrícula ni cuenta asociada.',
    required: ['id', 'nombre', 'apellido', 'especialidad'],
    properties: {
        id: idEntero,
        nombre: { type: 'string', example: 'Maria' },
        apellido: { type: 'string', example: 'Lopez' },
        especialidad: { type: 'string', example: 'Clínica médica' },
    },
}

const crearProfesionalSchema = {
    type: 'object',
    required: [
        'usuarioId',
        'nombre',
        'apellido',
        'dni',
        'telefono',
        'matricula',
        'especialidad',
    ],
    properties: {
        usuarioId: {
            type: 'integer',
            minimum: 1,
            description: 'ID de una cuenta existente con rol PROFESIONAL.',
            example: 6,
        },
        nombre: {
            type: 'string',
            minLength: 2,
            maxLength: 100,
            example: 'Maria',
        },
        apellido: {
            type: 'string',
            minLength: 2,
            maxLength: 100,
            example: 'Lopez',
        },
        dni: {
            type: 'string',
            pattern: '^[0-9]{7,8}$',
            example: '23456789',
        },
        telefono: {
            type: 'string',
            pattern: '^\\+?[0-9]{6,25}$',
            example: '+5491112345678',
        },
        matricula: {
            type: 'string',
            minLength: 1,
            maxLength: 30,
            description: 'Matrícula única del profesional.',
            example: 'MP-12345',
        },
        especialidad: {
            type: 'string',
            minLength: 2,
            maxLength: 100,
            example: 'Clínica médica',
        },
    },
}

const actualizarProfesionalSchema = {
    type: 'object',
    description:
        'Debe enviarse al menos uno de los campos. usuarioId no es modificable.',
    properties: {
        nombre: crearProfesionalSchema.properties.nombre,
        apellido: crearProfesionalSchema.properties.apellido,
        dni: crearProfesionalSchema.properties.dni,
        telefono: crearProfesionalSchema.properties.telefono,
        matricula: crearProfesionalSchema.properties.matricula,
        especialidad: crearProfesionalSchema.properties.especialidad,
    },
}

const espacioSchema = {
    type: 'object',
    description: 'Espacio físico del consultorio.',
    required: [
        'id',
        'nombre',
        'tipo',
        'ubicacion',
        'activo',
        'createdAt',
        'updatedAt',
    ],
    properties: {
        id: idEntero,
        nombre: { type: 'string', example: 'Consultorio 1' },
        tipo: {
            type: 'string',
            enum: ['GIMNASIO', 'CONSULTORIO'],
            example: 'CONSULTORIO',
        },
        ubicacion: {
            type: 'string',
            enum: ['ADELANTE', 'ATRAS'],
            example: 'ADELANTE',
        },
        activo: { type: 'boolean', default: true, example: true },
        ...timestamps,
    },
}

const crearEspacioSchema = {
    type: 'object',
    required: ['nombre', 'tipo', 'ubicacion'],
    properties: {
        nombre: {
            type: 'string',
            minLength: 1,
            maxLength: 100,
            example: 'Consultorio 1',
        },
        tipo: {
            type: 'string',
            enum: ['GIMNASIO', 'CONSULTORIO'],
            example: 'CONSULTORIO',
        },
        ubicacion: {
            type: 'string',
            enum: ['ADELANTE', 'ATRAS'],
            example: 'ADELANTE',
        },
    },
}

const actualizarEspacioSchema = {
    type: 'object',
    description: 'Debe enviarse al menos uno de los campos.',
    properties: crearEspacioSchema.properties,
}

const asignacionEspacioSchema = {
    type: 'object',
    description:
        'Asignación recurrente (FIJA) o puntual (ESPECIFICA) de un espacio a un profesional.',
    required: [
        'id',
        'espacioId',
        'profesionalId',
        'tipo',
        'horaInicio',
        'horaFin',
        'createdAt',
        'updatedAt',
    ],
    properties: {
        id: idEntero,
        espacioId: { type: 'integer', example: 3 },
        profesionalId: { type: 'integer', example: 2 },
        tipo: {
            type: 'string',
            enum: ['FIJA', 'ESPECIFICA'],
            example: 'FIJA',
        },
        diaSemana: { ...diaSemana, nullable: true },
        fecha: { ...fechaISO, nullable: true },
        horaInicio: hora,
        horaFin: { ...hora, example: '12:00' },
        ...timestamps,
        espacio: { $ref: '#/components/schemas/Espacio' },
        profesional: { $ref: '#/components/schemas/Profesional' },
    },
}

const crearAsignacionEspacioSchema = {
    type: 'object',
    description:
        'FIJA requiere diaSemana y no admite fecha; ESPECIFICA requiere fecha y no admite diaSemana. horaFin debe ser posterior a horaInicio.',
    required: ['espacioId', 'profesionalId', 'tipo', 'horaInicio', 'horaFin'],
    properties: {
        espacioId: { type: 'integer', minimum: 1, example: 3 },
        profesionalId: { type: 'integer', minimum: 1, example: 2 },
        tipo: {
            type: 'string',
            enum: ['FIJA', 'ESPECIFICA'],
            example: 'FIJA',
        },
        diaSemana: { ...diaSemana, nullable: true },
        fecha: { ...fechaISO, nullable: true },
        horaInicio: hora,
        horaFin: { ...hora, example: '12:00' },
    },
}

const actualizarAsignacionEspacioSchema = {
    type: 'object',
    description: 'Debe enviarse al menos uno de los campos.',
    properties: crearAsignacionEspacioSchema.properties,
}

const tarifaProfesionalSchema = {
    type: 'object',
    description:
        'Tarifa vigente por especialidad o profesional y tipo de espacio.',
    required: [
        'id',
        'alcance',
        'tipoEspacio',
        'precioPorHora',
        'fechaDesde',
        'createdAt',
        'updatedAt',
    ],
    properties: {
        id: idEntero,
        alcance: {
            type: 'string',
            enum: ['ESPECIALIDAD', 'PROFESIONAL'],
            example: 'PROFESIONAL',
        },
        especialidad: {
            type: 'string',
            nullable: true,
            example: 'Clínica médica',
        },
        profesionalId: { type: 'integer', nullable: true, example: 2 },
        tipoEspacio: {
            type: 'string',
            enum: ['GIMNASIO', 'CONSULTORIO'],
            example: 'CONSULTORIO',
        },
        precioPorHora: decimalConDos,
        fechaDesde: fechaISO,
        fechaHasta: { ...fechaISO, nullable: true },
        ...timestamps,
        profesional: {
            $ref: '#/components/schemas/Profesional',
            nullable: true,
        },
    },
}

const crearTarifaProfesionalSchema = {
    type: 'object',
    description:
        'Para ESPECIALIDAD enviar especialidad y no profesionalId; para PROFESIONAL, al revés.',
    required: ['alcance', 'tipoEspacio', 'precioPorHora', 'fechaDesde'],
    properties: {
        alcance: {
            type: 'string',
            enum: ['ESPECIALIDAD', 'PROFESIONAL'],
            example: 'ESPECIALIDAD',
        },
        especialidad: { type: 'string', example: 'Clínica médica' },
        profesionalId: { type: 'integer', minimum: 1, example: 2 },
        tipoEspacio: {
            type: 'string',
            enum: ['GIMNASIO', 'CONSULTORIO'],
            example: 'CONSULTORIO',
        },
        precioPorHora: {
            oneOf: [
                {
                    type: 'number',
                    format: 'double',
                    minimum: 0.01,
                    multipleOf: 0.01,
                },
                { type: 'string', pattern: '^\\d+(\\.\\d{1,2})?$' },
            ],
            example: 1500,
        },
        fechaDesde: fechaISO,
        fechaHasta: { ...fechaISO, nullable: true },
    },
}

const actualizarTarifaProfesionalSchema = {
    type: 'object',
    description:
        'Debe enviarse al menos un campo. Enviar fechaHasta para cerrar la vigencia.',
    minProperties: 1,
    properties: crearTarifaProfesionalSchema.properties,
}

const resumenTarifaCalculoSchema = {
    type: 'object',
    required: ['id', 'alcance', 'precioPorHora', 'fechaDesde'],
    properties: {
        id: idEntero,
        alcance: {
            type: 'string',
            enum: ['ESPECIALIDAD', 'PROFESIONAL'],
        },
        precioPorHora: decimalConDos,
        fechaDesde: fechaISO,
        fechaHasta: { ...fechaISO, nullable: true },
    },
}

const detalleCalculoSchema = {
    type: 'object',
    required: [
        'asignacionId',
        'tipo',
        'fecha',
        'horaInicio',
        'horaFin',
        'horas',
        'monto',
        'tarifaId',
    ],
    properties: {
        asignacionId: idEntero,
        tipo: { type: 'string', enum: ['FIJA', 'ESPECIFICA'] },
        diaSemana: { ...diaSemana, nullable: true },
        fecha: fechaISO,
        horaInicio: hora,
        horaFin: { ...hora, example: '12:00' },
        horas: { ...decimalConDos, example: '3.00' },
        monto: { ...decimalConDos, example: '4500.00', nullable: true },
        tarifaId: { type: 'integer', nullable: true, example: 4 },
    },
}

const itemCalculoSchema = {
    type: 'object',
    required: [
        'tipoEspacio',
        'horasCalculadas',
        'montoCalculado',
        'tarifaAplicada',
        'tarifasAplicadas',
        'detalle',
        'observaciones',
    ],
    properties: {
        tipoEspacio: {
            type: 'string',
            enum: ['GIMNASIO', 'CONSULTORIO'],
        },
        horasCalculadas: { ...decimalConDos, example: '20.00' },
        montoCalculado: {
            ...decimalConDos,
            example: '30000.00',
            nullable: true,
        },
        tarifaAplicada: {
            ...resumenTarifaCalculoSchema,
            nullable: true,
        },
        tarifasAplicadas: {
            type: 'array',
            items: resumenTarifaCalculoSchema,
        },
        detalle: { type: 'array', items: detalleCalculoSchema },
        observaciones: {
            type: 'array',
            items: { type: 'string', example: 'SIN_TARIFA' },
        },
    },
}

const resultadoCalculoSchema = {
    type: 'object',
    required: ['profesionalId', 'periodo', 'items'],
    properties: {
        profesionalId: { type: 'integer', example: 2 },
        periodo: {
            type: 'string',
            pattern: '^\\d{4}-(0[1-9]|1[0-2])$',
            example: '2026-03',
        },
        items: { type: 'array', items: itemCalculoSchema },
    },
}

const pagoProfesionalSchema = {
    type: 'object',
    description: 'Liquidación mensual confirmada de un profesional.',
    required: [
        'id',
        'profesionalId',
        'periodo',
        'tipoEspacio',
        'horasCalculadas',
        'montoConfirmado',
        'estado',
        'fechaPago',
        'createdAt',
        'updatedAt',
    ],
    properties: {
        id: idEntero,
        profesionalId: { type: 'integer', example: 2 },
        periodo: {
            type: 'string',
            pattern: '^\\d{4}-(0[1-9]|1[0-2])$',
            example: '2026-03',
        },
        tipoEspacio: {
            type: 'string',
            enum: ['GIMNASIO', 'CONSULTORIO'],
            example: 'CONSULTORIO',
        },
        horasCalculadas: { ...decimalConDos, example: '20.00' },
        montoCalculado: {
            ...decimalConDos,
            example: '30000.00',
            nullable: true,
        },
        montoConfirmado: { ...decimalConDos, example: '30000.00' },
        comentario: {
            type: 'string',
            nullable: true,
            example: 'Pago de marzo',
        },
        estado: { type: 'string', enum: ['PAGADO'], example: 'PAGADO' },
        fechaPago: fechaISO,
        confirmadoPorUsuarioId: {
            type: 'integer',
            nullable: true,
            example: 1,
        },
        ...timestamps,
        profesional: { $ref: '#/components/schemas/Profesional' },
        confirmadoPor: {
            $ref: '#/components/schemas/Usuario',
            nullable: true,
        },
    },
}

const crearPagoProfesionalSchema = {
    type: 'object',
    required: [
        'profesionalId',
        'periodo',
        'tipoEspacio',
        'horasCalculadas',
        'montoConfirmado',
        'fechaPago',
    ],
    properties: {
        profesionalId: { type: 'integer', minimum: 1, example: 2 },
        periodo: {
            type: 'string',
            pattern: '^\\d{4}-(0[1-9]|1[0-2])$',
            example: '2026-03',
        },
        tipoEspacio: {
            type: 'string',
            enum: ['GIMNASIO', 'CONSULTORIO'],
            example: 'CONSULTORIO',
        },
        horasCalculadas: {
            oneOf: [{ type: 'number' }, { type: 'string' }],
            example: 20,
        },
        montoCalculado: {
            oneOf: [{ type: 'number' }, { type: 'string' }],
            nullable: true,
            example: 30000,
        },
        montoConfirmado: {
            oneOf: [{ type: 'number' }, { type: 'string' }],
            example: 30000,
        },
        comentario: {
            type: 'string',
            nullable: true,
            example: 'Pago de marzo',
        },
        fechaPago: fechaISO,
    },
}

const actualizarPagoProfesionalSchema = {
    type: 'object',
    description:
        'Debe enviarse al menos un campo. No cambia horasCalculadas ni montoCalculado.',
    minProperties: 1,
    properties: {
        montoConfirmado: {
            oneOf: [{ type: 'number' }, { type: 'string' }],
            example: 31000,
        },
        comentario: { type: 'string', nullable: true },
        fechaPago: fechaISO,
    },
}

const agendaSchema = {
    type: 'object',
    description: 'Disponibilidad semanal de un profesional.',
    required: [
        'id',
        'profesionalId',
        'diaSemana',
        'horaInicio',
        'horaFin',
        'duracionTurno',
        'activo',
        'createdAt',
        'updatedAt',
    ],
    properties: {
        id: idEntero,
        profesionalId: { type: 'integer', example: 2 },
        diaSemana,
        horaInicio: hora,
        horaFin: { ...hora, example: '12:00' },
        duracionTurno: {
            type: 'integer',
            minimum: 1,
            description: 'Duración de cada turno en minutos.',
            example: 30,
        },
        activo: { type: 'boolean', default: true, example: true },
        ...timestamps,
        profesional: { $ref: '#/components/schemas/Profesional' },
    },
}

const crearAgendaSchema = {
    type: 'object',
    required: [
        'profesionalId',
        'diaSemana',
        'horaInicio',
        'horaFin',
        'duracionTurno',
    ],
    properties: {
        profesionalId: { type: 'integer', minimum: 1, example: 2 },
        diaSemana,
        horaInicio: hora,
        horaFin: { ...hora, example: '12:00' },
        duracionTurno: {
            type: 'integer',
            minimum: 1,
            example: 30,
        },
    },
}

const actualizarAgendaSchema = {
    type: 'object',
    description:
        'Debe enviarse al menos uno de los campos. profesionalId y activo no son modificables.',
    properties: {
        diaSemana,
        horaInicio: hora,
        horaFin: { ...hora, example: '12:00' },
        duracionTurno: { type: 'integer', minimum: 1, example: 30 },
        cancelarTurnosAfectados: {
            type: 'boolean',
            default: false,
            description:
                'Permite cancelar turnos futuros que queden fuera de la nueva disponibilidad.',
        },
    },
}

const turnoSchema = {
    type: 'object',
    description: 'Turno médico asignado a un paciente en una agenda.',
    required: [
        'id',
        'pacienteId',
        'profesionalId',
        'agendaId',
        'fecha',
        'hora',
        'estado',
        'motivo',
        'createdAt',
        'updatedAt',
    ],
    properties: {
        id: idEntero,
        pacienteId: { type: 'integer', example: 4 },
        profesionalId: { type: 'integer', example: 2 },
        agendaId: { type: 'integer', example: 1 },
        fecha: fechaISO,
        hora,
        estado: {
            type: 'string',
            enum: ['PENDIENTE', 'CONFIRMADO', 'CANCELADO', 'COMPLETADO'],
            default: 'PENDIENTE',
            example: 'CONFIRMADO',
        },
        motivo: { type: 'string', example: 'Control de rutina' },
        observaciones: {
            type: 'string',
            nullable: true,
            example: 'Traer análisis previos',
        },
        recordatorioEnviadoAt: {
            type: 'string',
            format: 'date-time',
            nullable: true,
            example: null,
        },
        ...timestamps,
        paciente: { $ref: '#/components/schemas/Paciente' },
        profesional: { $ref: '#/components/schemas/Profesional' },
        agenda: { $ref: '#/components/schemas/Agenda' },
    },
}

const crearTurnoSchema = {
    type: 'object',
    description:
        'El estado del turno se define automáticamente como CONFIRMADO. pacienteId es obligatorio solo para ADMIN; para PACIENTE se toma de su perfil.',
    required: ['profesionalId', 'agendaId', 'fecha', 'hora', 'motivo'],
    properties: {
        pacienteId: { type: 'integer', minimum: 1, example: 4 },
        profesionalId: { type: 'integer', minimum: 1, example: 2 },
        agendaId: { type: 'integer', minimum: 1, example: 1 },
        fecha: fechaISO,
        hora,
        motivo: {
            type: 'string',
            minLength: 1,
            maxLength: 255,
            example: 'Control de rutina',
        },
        observaciones: {
            type: 'string',
            nullable: true,
            example: 'Traer análisis previos',
        },
    },
}

const actualizarTurnoSchema = {
    type: 'object',
    description: 'Debe enviarse al menos uno de los campos.',
    properties: {
        fecha: fechaISO,
        hora,
        motivo: {
            type: 'string',
            minLength: 1,
            maxLength: 255,
            example: 'Control',
        },
        observaciones: { type: 'string', nullable: true, example: null },
        estado: {
            type: 'string',
            enum: ['PENDIENTE', 'CONFIRMADO', 'CANCELADO', 'COMPLETADO'],
            example: 'COMPLETADO',
        },
    },
}

const estudioSchema = {
    type: 'object',
    description: 'Estudio médico de un paciente.',
    required: [
        'id',
        'pacienteId',
        'tipo',
        'fecha',
        'descripcion',
        'createdAt',
        'updatedAt',
    ],
    properties: {
        id: idEntero,
        pacienteId: { type: 'integer', example: 4 },
        tipo: { type: 'string', example: 'Radiografía de tórax' },
        fecha: fechaISO,
        descripcion: { type: 'string', example: 'Control postoperatorio' },
        archivoURL: {
            type: 'string',
            nullable: true,
            description:
                'Ruta del archivo en el storage. No es una URL pública.',
            example: 'estudios/4/archivo.pdf',
        },
        ...timestamps,
        paciente: { $ref: '#/components/schemas/PacienteResumen' },
    },
}

const estudioConAutorizacionesSchema = {
    allOf: [
        { $ref: '#/components/schemas/Estudio' },
        {
            type: 'object',
            description:
                'Estudio con sus autorizaciones y el profesional de cada una.',
            required: ['autorizaciones'],
            properties: {
                autorizaciones: {
                    type: 'array',
                    description:
                        'El detalle incluye todas; el listado por paciente incluye solo las disponibles y no vencidas.',
                    items: {
                        $ref: '#/components/schemas/AutorizacionEstudio',
                    },
                },
            },
        },
    ],
}

const crearEstudioSchema = {
    type: 'object',
    required: ['tipo', 'fecha', 'descripcion'],
    properties: {
        pacienteId: {
            type: 'integer',
            minimum: 1,
            example: 4,
            description:
                'Obligatorio solo para ADMIN. PACIENTE: se ignora, se deriva del token.',
        },
        tipo: {
            type: 'string',
            minLength: 1,
            maxLength: 100,
            example: 'Radiografía',
        },
        fecha: fechaISO,
        descripcion: { type: 'string', example: 'Control postoperatorio' },
        archivo: {
            type: 'string',
            format: 'binary',
            description: 'Opcional. PDF, JPEG o PNG de hasta 10 MB.',
        },
    },
}

const autorizacionEstudioSchema = {
    type: 'object',
    description: 'Autorización para que un profesional acceda a un estudio.',
    required: [
        'id',
        'estudioId',
        'profesionalId',
        'fechaAutorizacion',
        'fechaVencimiento',
        'estado',
        'createdAt',
        'updatedAt',
    ],
    properties: {
        id: idEntero,
        estudioId: { type: 'integer', example: 5 },
        profesionalId: { type: 'integer', example: 2 },
        fechaAutorizacion: fechaISO,
        fechaVencimiento: fechaISO,
        estado: {
            type: 'string',
            enum: ['DISPONIBLE', 'VENCIDO'],
            default: 'DISPONIBLE',
            example: 'DISPONIBLE',
        },
        estudio: {
            type: 'object',
            description:
                'Estudio autorizado, incluido en el detalle y en el listado.',
            properties: {
                id: idEntero,
                tipo: { type: 'string', example: 'Radiografía' },
            },
        },
        profesional: {
            type: 'object',
            description:
                'Profesional autorizado, incluido en el detalle y en el listado.',
            properties: {
                id: idEntero,
                nombre: { type: 'string', example: 'Ana' },
                apellido: { type: 'string', example: 'Gómez' },
                especialidad: { type: 'string', example: 'Cardiología' },
            },
        },
        ...timestamps,
    },
}

const crearAutorizacionEstudioSchema = {
    type: 'object',
    required: [
        'estudioId',
        'profesionalId',
        'fechaAutorizacion',
        'fechaVencimiento',
    ],
    properties: {
        estudioId: { type: 'integer', minimum: 1, example: 5 },
        profesionalId: { type: 'integer', minimum: 1, example: 2 },
        fechaAutorizacion: fechaISO,
        fechaVencimiento: fechaISO,
    },
}

const options = {
    definition: {
        openapi: '3.0.3',
        info: {
            title: 'API Sistema de Turnos',
            version: '1.0.0',
            description:
                'Sistema web para la gestión de turnos de un consultorio médico y administración interna de profesionales.',
        },
        servers: [
            {
                url: 'http://localhost:3000/api',
                description: 'Desarrollo local',
            },
            {
                url: 'https://tf-integrador-backend.onrender.com/api',
                description: 'Producción (Render)',
            },
        ],
        tags: [
            {
                name: 'Auth',
                description: 'Autenticación y recuperación de contraseña.',
            },
            {
                name: 'Usuarios',
                description:
                    'Gestión de cuentas. El alta de pacientes se realiza en POST /pacientes (registro público) o POST /pacientes/admin (ADMIN).',
            },
            {
                name: 'Pacientes',
                description: 'Registro y gestión de pacientes.',
            },
            {
                name: 'Profesionales',
                description: 'Perfiles profesionales y sus cuentas de usuario.',
            },
            {
                name: 'Roles',
                description: 'Catálogo de roles disponibles en el sistema.',
            },
            {
                name: 'Turnos',
                description:
                    'Creación, consulta, reprogramación y cancelación de turnos.',
            },
            {
                name: 'Agendas',
                description: 'Disponibilidad semanal de los profesionales.',
            },
            {
                name: 'Espacios',
                description: 'Espacios físicos y su ocupación.',
            },
            {
                name: 'Asignaciones de espacio',
                description:
                    'Asignaciones fijas o específicas de espacios a profesionales.',
            },
            {
                name: 'Tarifas por profesional',
                description:
                    'Tarifas vigentes por profesional o especialidad y tipo de espacio.',
            },
            {
                name: 'Pagos por profesional',
                description:
                    'Cálculo, confirmación e historial de liquidaciones mensuales.',
            },
            {
                name: 'Estudios',
                description: 'Estudios médicos y sus archivos.',
            },
            {
                name: 'Autorizaciones de estudio',
                description:
                    'Autorizaciones de acceso a estudios por profesional.',
            },
            {
                name: 'Estadísticas',
                description: 'Indicadores de turnos para el panel del ADMIN.',
            },
        ],
        components: {
            securitySchemes: {
                bearerAuth: {
                    type: 'http',
                    scheme: 'bearer',
                    bearerFormat: 'JWT',
                    description:
                        'Token JWT obtenido en POST /auth/login. Formato: `Bearer <token>`.',
                },
            },
            schemas: {
                ErrorResponse: {
                    type: 'object',
                    required: ['mensaje'],
                    properties: {
                        mensaje: {
                            type: 'string',
                            example: 'Error de ejemplo',
                        },
                    },
                },
                MensajeResponse: {
                    type: 'object',
                    required: ['mensaje'],
                    properties: {
                        mensaje: {
                            type: 'string',
                            example: 'Operación realizada correctamente',
                        },
                    },
                },
                Usuario: usuarioSchema,
                UsuarioResumen: {
                    type: 'object',
                    description: 'Datos públicos de una cuenta sin timestamps.',
                    required: ['id', 'email', 'rol', 'activo'],
                    properties: {
                        id: { type: 'integer', example: 6 },
                        email: {
                            type: 'string',
                            format: 'email',
                            example: 'profesional@example.com',
                        },
                        rol: {
                            type: 'string',
                            enum: ['PACIENTE', 'PROFESIONAL', 'ADMIN'],
                            example: 'PROFESIONAL',
                        },
                        activo: { type: 'boolean', example: true },
                    },
                },
                CrearUsuarioRequest: {
                    type: 'object',
                    required: ['email', 'password', 'rol'],
                    properties: {
                        email: {
                            type: 'string',
                            format: 'email',
                            description: 'Email único de la cuenta.',
                            example: 'profesional@example.com',
                        },
                        password: {
                            type: 'string',
                            format: 'password',
                            minLength: 8,
                            maxLength: 72,
                            description: 'Contraseña de 8 a 72 caracteres.',
                            example: 'Password123',
                        },
                        rol: {
                            type: 'string',
                            enum: ['PROFESIONAL', 'ADMIN'],
                            description:
                                'Solo PROFESIONAL o ADMIN. El alta de PACIENTE se realiza en POST /pacientes.',
                            example: 'PROFESIONAL',
                        },
                        activo: {
                            type: 'boolean',
                            default: true,
                            description: 'Estado inicial de la cuenta.',
                        },
                    },
                },
                ActualizarUsuarioRequest: {
                    type: 'object',
                    description:
                        'Debe enviarse al menos uno de los campos. Solo un ADMIN puede modificar activo.',
                    properties: {
                        email: {
                            type: 'string',
                            format: 'email',
                            description: 'Nuevo email único.',
                            example: 'nuevo@example.com',
                        },
                        password: {
                            type: 'string',
                            format: 'password',
                            minLength: 8,
                            maxLength: 72,
                            description:
                                'Nueva contraseña de 8 a 72 caracteres.',
                            example: 'NuevaPassword123',
                        },
                        passwordActual: {
                            type: 'string',
                            format: 'password',
                            description:
                                'Contraseña actual. Obligatoria cuando el usuario cambia su propio email o contraseña; un ADMIN que edita otra cuenta no la envía.',
                            example: 'Password123',
                        },
                        activo: {
                            type: 'boolean',
                            description: 'Solo un ADMIN puede modificarlo.',
                        },
                    },
                },
                LoginRequest: {
                    type: 'object',
                    required: ['email', 'password'],
                    properties: {
                        email: {
                            type: 'string',
                            format: 'email',
                            example: 'admin@tfi.local.com',
                        },
                        password: {
                            type: 'string',
                            format: 'password',
                            example: 'Password123',
                        },
                        recaptchaToken: {
                            type: 'string',
                            description:
                                'Token de Google reCAPTCHA v2. Obligatorio salvo con RECAPTCHA_HABILITADO=false.',
                        },
                    },
                },
                LoginResponse: {
                    type: 'object',
                    required: ['token', 'usuario'],
                    properties: {
                        token: {
                            type: 'string',
                            example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
                        },
                        usuario: {
                            $ref: '#/components/schemas/UsuarioResumen',
                        },
                    },
                },
                ForgotPasswordRequest: {
                    type: 'object',
                    required: ['email'],
                    properties: {
                        email: {
                            type: 'string',
                            format: 'email',
                            example: 'usuario@example.com',
                        },
                    },
                },
                ResetPasswordRequest: {
                    type: 'object',
                    required: ['token', 'password'],
                    properties: {
                        token: {
                            type: 'string',
                            description: 'Token recibido por email.',
                            example: 'token-recibido-por-email',
                        },
                        password: {
                            type: 'string',
                            format: 'password',
                            minLength: 8,
                            maxLength: 72,
                            example: 'NuevaPassword123',
                        },
                    },
                },
                VerificarEmailRequest: {
                    type: 'object',
                    required: ['token'],
                    properties: {
                        token: {
                            type: 'string',
                            description:
                                'Token del link de verificación recibido por email.',
                            example: 'token-recibido-por-email',
                        },
                    },
                },
                CrearPacienteRequest: {
                    type: 'object',
                    required: [
                        'email',
                        'password',
                        'nombre',
                        'apellido',
                        'dni',
                        'telefono',
                        'fechaNacimiento',
                        'direccion',
                    ],
                    properties: {
                        ...datosPaciente,
                        recaptchaToken: {
                            type: 'string',
                            description:
                                'Token de Google reCAPTCHA v2. Obligatorio salvo con RECAPTCHA_HABILITADO=false.',
                        },
                    },
                },
                ActualizarPacienteRequest: actualizarPacienteSchema,
                Paciente: pacienteSchema,
                PacienteResumen: pacienteResumenSchema,
                Rol: {
                    type: 'string',
                    enum: ['PACIENTE', 'PROFESIONAL', 'ADMIN'],
                    example: 'PROFESIONAL',
                },
                Profesional: profesionalSchema,
                ProfesionalPublico: profesionalPublicoSchema,
                CrearProfesionalRequest: crearProfesionalSchema,
                ActualizarProfesionalRequest: actualizarProfesionalSchema,
                Espacio: espacioSchema,
                CrearEspacioRequest: crearEspacioSchema,
                ActualizarEspacioRequest: actualizarEspacioSchema,
                EspacioConAsignaciones: {
                    allOf: [
                        { $ref: '#/components/schemas/Espacio' },
                        {
                            type: 'object',
                            properties: {
                                asignaciones: {
                                    type: 'array',
                                    items: {
                                        $ref: '#/components/schemas/AsignacionEspacio',
                                    },
                                },
                            },
                        },
                    ],
                },
                OcupacionEspacioResponse: {
                    type: 'object',
                    required: ['data'],
                    properties: {
                        data: {
                            type: 'array',
                            items: {
                                $ref: '#/components/schemas/EspacioConAsignaciones',
                            },
                        },
                    },
                },
                AsignacionEspacio: asignacionEspacioSchema,
                CrearAsignacionEspacioRequest: crearAsignacionEspacioSchema,
                ActualizarAsignacionEspacioRequest:
                    actualizarAsignacionEspacioSchema,
                TarifaProfesional: tarifaProfesionalSchema,
                CrearTarifaProfesionalRequest: crearTarifaProfesionalSchema,
                ActualizarTarifaProfesionalRequest:
                    actualizarTarifaProfesionalSchema,
                ResultadoCalculoPagoProfesional: resultadoCalculoSchema,
                PagoProfesional: pagoProfesionalSchema,
                CrearPagoProfesionalRequest: crearPagoProfesionalSchema,
                ActualizarPagoProfesionalRequest:
                    actualizarPagoProfesionalSchema,
                Agenda: agendaSchema,
                CrearAgendaRequest: crearAgendaSchema,
                ActualizarAgendaRequest: actualizarAgendaSchema,
                DesactivarAgendaRequest: {
                    type: 'object',
                    properties: {
                        cancelarTurnosFuturos: {
                            type: 'boolean',
                            default: false,
                            description:
                                'Permite cancelar los turnos futuros de la agenda.',
                        },
                    },
                },
                Turno: turnoSchema,
                CrearTurnoRequest: crearTurnoSchema,
                EstadisticaCanceladosPorMes: estadisticaConRango({
                    mes: { type: 'string', example: '2026-12' },
                    cantidad: { type: 'integer', example: 3 },
                }),
                EstadisticaTurnosPorDia: estadisticaConRango({
                    fecha: {
                        type: 'string',
                        format: 'date',
                        example: '2026-12-14',
                    },
                    cantidad: { type: 'integer', example: 8 },
                }),
                EstadisticaProfesionalTopPorDia: estadisticaConRango({
                    fecha: {
                        type: 'string',
                        format: 'date',
                        example: '2026-12-14',
                    },
                    cantidad: { type: 'integer', example: 5 },
                    profesional: {
                        ...profesionalEstadistica,
                        nullable: true,
                    },
                }),
                EstadisticaTurnosPorProfesional: estadisticaConRango({
                    profesional: profesionalEstadistica,
                    cantidad: { type: 'integer', example: 12 },
                }),
                HorarioLibre: {
                    type: 'object',
                    required: ['agendaId', 'hora'],
                    properties: {
                        agendaId: { type: 'integer', example: 1 },
                        hora: { type: 'string', example: '09:30' },
                    },
                },
                ActualizarTurnoRequest: actualizarTurnoSchema,
                Estudio: estudioSchema,
                EstudioConAutorizaciones: estudioConAutorizacionesSchema,
                CrearEstudioRequest: crearEstudioSchema,
                AutorizacionEstudio: autorizacionEstudioSchema,
                CrearAutorizacionEstudioRequest: crearAutorizacionEstudioSchema,
                VigenciaAutorizacionResponse: {
                    type: 'object',
                    required: ['id', 'estaVigente', 'estaVencida'],
                    properties: {
                        id: idEntero,
                        estaVigente: { type: 'boolean', example: true },
                        estaVencida: { type: 'boolean', example: false },
                    },
                },
                UrlFirmadaResponse: {
                    type: 'object',
                    required: ['url', 'expiresIn'],
                    properties: {
                        url: {
                            type: 'string',
                            format: 'uri',
                            example:
                                'https://storage.example.com/archivo.pdf?token=...',
                        },
                        expiresIn: {
                            type: 'integer',
                            description: 'Segundos de validez de la URL.',
                            example: 3600,
                        },
                    },
                },
            },
            responses: {
                DatosInvalidos: {
                    description: 'Datos de entrada inválidos.',
                    content: {
                        'application/json': {
                            schema: {
                                $ref: '#/components/schemas/ErrorResponse',
                            },
                        },
                    },
                },
                NoAutenticado: {
                    description: 'Falta el token o no es válido.',
                    content: {
                        'application/json': {
                            schema: {
                                $ref: '#/components/schemas/ErrorResponse',
                            },
                        },
                    },
                },
                SinPermisos: {
                    description: 'El usuario no tiene permisos para la acción.',
                    content: {
                        'application/json': {
                            schema: {
                                $ref: '#/components/schemas/ErrorResponse',
                            },
                        },
                    },
                },
                NoEncontrado: {
                    description: 'El recurso solicitado no existe.',
                    content: {
                        'application/json': {
                            schema: {
                                $ref: '#/components/schemas/ErrorResponse',
                            },
                        },
                    },
                },
                Conflicto: {
                    description:
                        'Conflicto con un recurso existente (por ejemplo, datos duplicados).',
                    content: {
                        'application/json': {
                            schema: {
                                $ref: '#/components/schemas/ErrorResponse',
                            },
                        },
                    },
                },
                ErrorInterno: {
                    description: 'Error interno del servidor.',
                    content: {
                        'application/json': {
                            schema: {
                                $ref: '#/components/schemas/ErrorResponse',
                            },
                        },
                    },
                },
            },
        },
    },
    apis: [routesFiles],
}

export const openapiSpec = swaggerJsdoc(options)
