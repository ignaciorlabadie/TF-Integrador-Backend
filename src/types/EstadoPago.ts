export const ESTADOS_PAGO = ['PAGADO'] as const

export type EstadoPago = (typeof ESTADOS_PAGO)[number]
