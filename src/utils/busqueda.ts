import { AppError } from '../errors/AppError.js'
import { MENSAJES } from '../errors/mensajes.js'

export const LONGITUD_MAXIMA_BUSQUEDA = 100

/**
 * Normaliza el query param `busqueda`.
 * Devuelve undefined si no hay término (ausente o solo espacios),
 * y lanza 400 si no es un string o supera la longitud máxima.
 */
export function normalizarBusqueda(valor: unknown): string | undefined {
    if (valor === undefined) {
        return undefined
    }

    if (typeof valor !== 'string') {
        throw new AppError(400, MENSAJES.BUSQUEDA_INVALIDA)
    }

    const termino = valor.trim()

    if (termino.length > LONGITUD_MAXIMA_BUSQUEDA) {
        throw new AppError(400, MENSAJES.BUSQUEDA_INVALIDA)
    }

    return termino === '' ? undefined : termino
}

/**
 * Arma un patrón ILIKE de "contiene", escapando los comodines
 * para que un % o _ tipeado por el usuario se busque literalmente.
 */
export function patronContiene(termino: string): string {
    const escapado = termino.replace(/[\\%_]/g, (caracter) => `\\${caracter}`)

    return `%${escapado}%`
}

export function esNumeroEntero(termino: string): boolean {
    return /^\d{1,9}$/.test(termino)
}
