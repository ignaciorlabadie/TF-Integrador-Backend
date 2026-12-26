export const ESTADOS_AUTORIZACION_ESTUDIO = ['DISPONIBLE', 'VENCIDO'] as const

export type EstadoAutorizacionEstudio =
    (typeof ESTADOS_AUTORIZACION_ESTUDIO)[number]
