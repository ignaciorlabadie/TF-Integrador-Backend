import { describe, expect, it } from 'vitest'

import {
    esNumeroEntero,
    normalizarBusqueda,
    patronContiene,
} from '../../src/utils/busqueda.js'
import { MENSAJES } from '../../src/errors/mensajes.js'

describe('normalizarBusqueda', () => {
    it('devuelve undefined si no hay término', () => {
        expect(normalizarBusqueda(undefined)).toBeUndefined()
        expect(normalizarBusqueda('')).toBeUndefined()
        expect(normalizarBusqueda('   ')).toBeUndefined()
    })

    it('recorta los espacios del término', () => {
        expect(normalizarBusqueda('  perez ')).toBe('perez')
    })

    it('rechaza con 400 un valor que no es texto', () => {
        expect(() => normalizarBusqueda(['a', 'b'])).toThrow(
            expect.objectContaining({
                statusCode: 400,
                message: MENSAJES.BUSQUEDA_INVALIDA,
            }),
        )
    })

    it('rechaza con 400 un término de más de 100 caracteres', () => {
        expect(normalizarBusqueda('a'.repeat(100))).toHaveLength(100)
        expect(() => normalizarBusqueda('a'.repeat(101))).toThrow(
            expect.objectContaining({ statusCode: 400 }),
        )
    })
})

describe('patronContiene', () => {
    it('envuelve el término con comodines', () => {
        expect(patronContiene('perez')).toBe('%perez%')
    })

    it('escapa los comodines tipeados por el usuario', () => {
        expect(patronContiene('50%_a\\b')).toBe('%50\\%\\_a\\\\b%')
    })
})

describe('esNumeroEntero', () => {
    it('acepta solo dígitos que entren en un INTEGER', () => {
        expect(esNumeroEntero('12')).toBe(true)
        expect(esNumeroEntero('123456789')).toBe(true)
        expect(esNumeroEntero('1234567890')).toBe(false)
        expect(esNumeroEntero('12a')).toBe(false)
        expect(esNumeroEntero('-1')).toBe(false)
    })
})
