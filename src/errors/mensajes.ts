export const MENSAJES = {
    // Autenticación y Usuarios
    AUTENTICACION_REQUERIDA: 'Autenticación requerida',
    SIN_PERMISOS: 'No tenés permisos para realizar esta acción',
    EMAIL_YA_REGISTRADO: 'El email ya está registrado',
    DNI_YA_REGISTRADO: 'El DNI ya está registrado',
    ALTA_PACIENTE_EN_PACIENTES:
        'El alta de pacientes se realiza en POST /pacientes/admin (crea el usuario y su perfil)',
    USUARIO_NO_ENCONTRADO: 'Usuario no encontrado',
    RECUPERACION_SOLICITADA:
        'Si el email está registrado, vas a recibir un enlace de recuperación',
    TOKEN_RECUPERACION_INVALIDO: 'El enlace es inválido o expiró',
    PASSWORD_ACTUALIZADA: 'Contraseña actualizada correctamente',
    EMAIL_NO_VERIFICADO:
        'Tenés que confirmar tu email antes de iniciar sesión. Revisá tu casilla de correo.',
    TOKEN_VERIFICACION_INVALIDO:
        'El enlace de verificación es inválido o expiró',
    EMAIL_VERIFICADO:
        'Email verificado correctamente. Ya podés iniciar sesión.',
    CUENTA_INACTIVA: 'La cuenta está desactivada o ya no existe',
    PASSWORD_ACTUAL_REQUERIDA:
        'Para cambiar tu email o tu contraseña tenés que ingresar tu contraseña actual',
    PASSWORD_ACTUAL_INCORRECTA: 'La contraseña actual es incorrecta',
    NO_PUEDE_DESACTIVARSE: 'No podés desactivar tu propia cuenta',

    // Profesionales
    PROFESIONAL_NO_ENCONTRADO: 'Profesional no encontrado',
    ROL_PROFESIONAL_REQUERIDO: 'La cuenta debe tener el rol PROFESIONAL',
    MATRICULA_YA_REGISTRADA: 'La matrícula ya está registrada',
    PERFIL_YA_ASIGNADO: 'La cuenta ya tiene un perfil profesional asignado',

    // Turnos
    TURNO_YA_EXISTE_EN_ESA_FECHA_HORA:
        'Ya existe un turno para ese profesional en la fecha y hora seleccionada',
    TURNO_NO_ENCONTRADO: 'Turno no encontrado',
    TURNO_EN_EL_PASADO:
        'No se puede reservar un turno en una fecha u hora pasada',
    TURNO_AGENDA_DE_OTRO_PROFESIONAL:
        'La agenda no pertenece al profesional indicado',
    TURNO_AGENDA_INACTIVA: 'La agenda no está activa',
    TURNO_DIA_NO_COINCIDE:
        'La fecha no corresponde al día de atención de la agenda',
    TURNO_FUERA_DE_HORARIO:
        'El horario no corresponde a un turno disponible de la agenda',
    TURNO_NO_CANCELABLE:
        'Solo se pueden cancelar turnos pendientes o confirmados',
    TURNO_ESTADO_INVALIDO: 'El estado del turno no es válido',
    PACIENTE_NO_ENCONTRADO: 'Paciente no encontrado',
    PACIENTE_CON_HISTORIAL:
        'No se puede eliminar el paciente porque tiene turnos o estudios asociados. Podés desactivarlo en su lugar',
    PERFIL_PACIENTE_REQUERIDO:
        'La cuenta no tiene un perfil de paciente asociado',

    // Estadísticas
    PERIODO_ESTADISTICA_INVALIDO: 'El período debe ser semana o mes',

    // Validaciones de dominio compartidas
    DIA_SEMANA_INVALIDO: 'El día de la semana no es válido',
    HORA_INVALIDA: 'Las horas deben tener un formato válido HH:mm',
    HORARIO_INVALIDO:
        'La hora de inicio debe ser anterior a la hora de finalización',
    FECHA_INVALIDA: 'La fecha debe tener formato YYYY-MM-DD',
    FECHA_PASADA: 'La fecha de la asignación no puede ser pasada',
    FILTRO_ACTIVO_INVALIDO: 'El filtro activo debe ser true o false',
    BUSQUEDA_INVALIDA: 'La búsqueda debe ser un texto de hasta 100 caracteres',
    SIN_DATOS_ACTUALIZAR: 'No hay datos para actualizar',
    DATOS_INVALIDOS: 'Datos inválidos',

    // Agendas
    AGENDA_NO_ENCONTRADA: 'Agenda no encontrada',
    DURACION_TURNO_INVALIDA:
        'La duración del turno debe ser un número entero positivo',
    DURACION_TURNO_INCOMPATIBLE:
        'La duración del turno debe ser menor o igual al intervalo horario',
    AGENDA_SUPERPUESTA:
        'Ya existe una agenda activa para el profesional en ese día y horario',
    TURNOS_FUTUROS_AFECTADOS:
        'La agenda tiene turnos futuros que quedarían fuera de la nueva disponibilidad',
    TURNOS_FUTUROS_PENDIENTES:
        'No se puede desactivar la agenda porque tiene turnos futuros registrados',

    // Asignaciones de espacio
    TIPO_ASIGNACION_INVALIDO: 'El tipo de asignación no es válido',
    ASIGNACION_NO_ENCONTRADA: 'Asignación no encontrada',
    ASIGNACION_DATOS_INVALIDOS: 'Datos de la asignación inválidos',
    ASIGNACION_FIJA_CON_FECHA: 'Una asignación FIJA no puede tener fecha',
    ASIGNACION_ESPECIFICA_CON_DIA:
        'Una asignación ESPECIFICA no puede tener día de semana',
    ASIGNACION_SUPERPUESTA:
        'La asignación se superpone con otra existente para el espacio y/o profesional',
    ESPACIO_NO_ENCONTRADO: 'Espacio no encontrado',
    ESPACIO_INACTIVO: 'No se puede asignar un espacio inactivo',

    // Espacios
    NOMBRE_ESPACIO_INVALIDO:
        'El nombre del espacio debe tener entre 1 y 100 caracteres',
    TIPO_ESPACIO_INVALIDO: 'El tipo de espacio no es válido',
    UBICACION_ESPACIO_INVALIDA: 'La ubicación del espacio no es válida',
    ESPACIO_DATOS_INVALIDOS: 'Datos del espacio inválidos',
    ESPACIO_FECHAS_INVALIDAS: 'Las fechas deben tener el formato YYYY-MM-DD',
    RANGO_FECHAS_INVALIDO:
        'La fecha de inicio no puede ser posterior a la fecha de fin',
    ESPACIO_CON_DEPENDENCIAS:
        'No se puede eliminar el espacio porque tiene asignaciones asociadas. Podés desactivarlo en su lugar',

    // Tarifas
    FILTRO_VIGENTE_INVALIDO: 'El filtro vigente debe ser true o false',
    TARIFA_DATOS_INVALIDOS: 'Datos de la tarifa inválidos',
    TARIFA_PRECIO_INVALIDO:
        'El precio por hora debe ser un número mayor a 0 con hasta 2 decimales',

    // Tarifas por profesional
    TARIFA_ALCANCE_INVALIDO:
        'El alcance de la tarifa debe ser ESPECIALIDAD o PROFESIONAL',
    TARIFA_ESPECIALIDAD_REQUERIDA:
        'Una tarifa por ESPECIALIDAD debe tener especialidad y no profesional',
    TARIFA_PROFESIONAL_REQUERIDO:
        'Una tarifa por PROFESIONAL debe tener profesional y no especialidad',
    TARIFA_SOLAPADA_PROFESIONAL:
        'La tarifa se superpone con otra vigente para la misma clave y rango de fechas',
    TARIFA_PROFESIONAL_NO_ENCONTRADA: 'Tarifa de profesional no encontrada',
    ESPECIALIDAD_NO_ENCONTRADA: 'Especialidad no encontrada',

    // Pagos por profesional
    PERIODO_INVALIDO: 'El periodo debe tener formato YYYY-MM',
    PAGO_DATOS_INVALIDOS: 'Datos del pago inválidos',
    PAGO_NO_ENCONTRADO: 'Pago no encontrado',
    PAGO_YA_REGISTRADO:
        'Ya existe un pago registrado para el profesional, periodo y tipo de espacio',
    PAGO_MONTO_INVALIDO: 'El monto confirmado debe ser mayor a 0',
    PAGO_HORAS_INVALIDAS:
        'Las horas calculadas deben ser mayores o iguales a 0',
    SIN_TARIFA_CONFIGURADA:
        'No hay tarifa configurada para el profesional y el tipo de espacio',
} as const
