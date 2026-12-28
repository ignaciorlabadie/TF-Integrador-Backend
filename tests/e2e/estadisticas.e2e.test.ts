import request from 'supertest'
import { describe, expect, it } from 'vitest'

import app from '../../src/app.js'
import { Turno } from '../../src/models/index.js'
import {
    rangoMes,
    rangoSemana,
    sumarDias,
} from '../../src/services/estadisticaService.js'
import { ahoraLocal } from '../../src/utils/horarios.js'
import { usarBase } from './helpers/db.js'
import {
    authorization,
    crearAgenda,
    crearPaciente,
    crearProfesional,
    login,
} from './helpers/fixtures.js'

const { admin } = usarBase()

/**
 * Los turnos se insertan directo en la base: el POST /turnos no deja crear
 * turnos en fechas pasadas y acá hacen falta fechas de toda la semana.
 */
async function prepararDatos() {
    const ana = await crearProfesional(admin().token, {
        nombre: 'Ana',
        apellido: 'Gomez',
    })
    const juan = await crearProfesional(admin().token, {
        email: 'juan-e2e@tfi.local.com',
        nombre: 'Juan',
        apellido: 'Perez',
        dni: '27111224',
        matricula: 'MP-E2E-2',
    })
    const agendaAna = await crearAgenda(admin().token, ana.body.id)
    const agendaJuan = await crearAgenda(admin().token, juan.body.id)
    const paciente = await crearPaciente()

    const semana = rangoSemana(ahoraLocal().fecha)
    const lunes = semana.desde
    const martes = sumarDias(lunes, 1)
    let hora = 9

    async function turno(
        profesional: 'ana' | 'juan',
        fecha: string,
        estado = 'CONFIRMADO',
    ) {
        const esAna = profesional === 'ana'

        await Turno.create({
            pacienteId: paciente.body.id,
            profesionalId: esAna ? ana.body.id : juan.body.id,
            agendaId: esAna ? agendaAna.body.id : agendaJuan.body.id,
            fecha,
            hora: `${String(hora++).padStart(2, '0')}:00`,
            motivo: 'Turno de prueba',
            estado,
        })
    }

    // Lunes: Juan 2, Ana 1. Martes: Ana 1 y un cancelado de Juan.
    await turno('juan', lunes)
    await turno('juan', lunes)
    await turno('ana', lunes)
    await turno('ana', martes)
    await turno('juan', martes, 'CANCELADO')

    return {
        lunes,
        martes,
        pacienteEmail: paciente.body.usuario.email as string,
        anaId: ana.body.id as number,
        juanId: juan.body.id as number,
    }
}

function get(ruta: string, token = admin().token) {
    return request(app)
        .get(`/api/estadisticas/${ruta}`)
        .set('Authorization', authorization(token))
}

describe('GET /api/estadisticas', () => {
    it('cuenta los turnos por día de la semana sin los cancelados', async () => {
        const { lunes, martes } = await prepararDatos()

        const respuesta = await get('turnos-por-dia')

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.datos).toHaveLength(7)
        expect(respuesta.body.datos[0]).toEqual({ fecha: lunes, cantidad: 3 })
        expect(respuesta.body.datos[1]).toEqual({ fecha: martes, cantidad: 1 })
    })

    it('con periodo=mes devuelve cada día del mes actual', async () => {
        const respuesta = await get('turnos-por-dia?periodo=mes')
        const mes = rangoMes(ahoraLocal().fecha)

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.desde).toBe(mes.desde)
        expect(respuesta.body.datos.at(-1).fecha).toBe(mes.hasta)
    })

    it('elige el profesional con más turnos de cada día', async () => {
        const { lunes, juanId } = await prepararDatos()

        const respuesta = await get('profesional-top-por-dia')

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.datos[0]).toEqual({
            fecha: lunes,
            cantidad: 2,
            profesional: { id: juanId, nombre: 'Juan', apellido: 'Perez' },
        })
        expect(respuesta.body.datos[6].profesional).toBeNull()
    })

    it('cuenta los cancelados del mes de su fecha', async () => {
        const { martes } = await prepararDatos()

        const respuesta = await get('cancelados-por-mes')

        expect(respuesta.status).toBe(200)
        expect(respuesta.body.datos).toHaveLength(12)

        const mesDelMartes = respuesta.body.datos.find(
            (dato: { mes: string }) => dato.mes === martes.slice(0, 7),
        )

        expect(mesDelMartes.cantidad).toBe(1)
    })

    it('reparte los turnos del mes por profesional', async () => {
        const { lunes, anaId, juanId } = await prepararDatos()
        const respuesta = await get('turnos-por-profesional')
        const mesActual = ahoraLocal().fecha.slice(0, 7)

        expect(respuesta.status).toBe(200)

        // El lunes de la semana puede caer en el mes anterior.
        if (lunes.startsWith(mesActual)) {
            const cantidades = Object.fromEntries(
                respuesta.body.datos.map(
                    (dato: {
                        profesional: { id: number }
                        cantidad: number
                    }) => [dato.profesional.id, dato.cantidad],
                ),
            )

            expect(cantidades[juanId]).toBe(2)
            expect(cantidades[anaId]).toBeGreaterThanOrEqual(1)
        }
    })

    it('rechaza a un usuario que no es ADMIN', async () => {
        const { pacienteEmail } = await prepararDatos()
        const sesion = await login(pacienteEmail)

        const respuesta = await get('turnos-por-dia', sesion.body.token)

        expect(respuesta.status).toBe(403)
    })
})
