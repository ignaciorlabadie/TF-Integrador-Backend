export const ALCANCES_TARIFA = ['ESPECIALIDAD', 'PROFESIONAL'] as const

export type AlcanceTarifa = (typeof ALCANCES_TARIFA)[number]
