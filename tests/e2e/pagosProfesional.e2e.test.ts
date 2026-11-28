import request from 'supertest'
import { describe, expect, it } from 'vitest'

import app from '../../src/app.js'
import { usarBase } from './helpers/db.js'
import {
    authorization,
    crearProfesional,
    login,
    proximoDia,
} from './helpers/fixtures.js'

const { admin } = usarBase()

describe('pagos-profesional: calcular, confirmar e historial', () => {
    it('calcula desde asignaciones, confirma el pago y lo consulta en el historial', async () => {
        const profesional = await crearProfesional(admin().token, {
            especialidad: 'Kinesiologia',
        })
        expect(profesional.status).toBe(201)

        const espacio = await request(app)
            .post('/api/espacios')
            .set('Authorization', authorization(admin().token))
            .send({
                nombre: 'Gimnasio E2E',
                tipo: 'GIMNASIO',
                ubicacion: 'ADELANTE',
            })
        expect(espacio.status).toBe(201)

        const tarifa = await request(app)
            .post('/api/tarifas-profesional')
            .set('Authorization', authorization(admin().token))
            .send({
                alcance: 'ESPECIALIDAD',
                especialidad: 'Kinesiologia',
                tipoEspacio: 'GIMNASIO',
                precioPorHora: '100.00',
                fechaDesde: '2026-01-01',
            })
        expect(tarifa.status).toBe(201)

        const fecha = proximoDia('LUNES')
        const periodo = fecha.slice(0, 7)

        const asignacion = await request(app)
            .post('/api/asignaciones-espacio')
            .set('Authorization', authorization(admin().token))
            .send({
                espacioId: espacio.body.id,
                profesionalId: profesional.body.id,
                tipo: 'ESPECIFICA',
                fecha,
                horaInicio: '08:00',
                horaFin: '12:00',
            })
        expect(asignacion.status).toBe(201)

        const calculo = await request(app)
            .get(
                `/api/pagos-profesional/calculo?profesionalId=${profesional.body.id}&periodo=${periodo}&tipoEspacio=GIMNASIO`,
            )
            .set('Authorization', authorization(admin().token))
        expect(calculo.status).toBe(200)
        expect(calculo.body.items).toHaveLength(1)
        expect(calculo.body.items[0]).toMatchObject({
            tipoEspacio: 'GIMNASIO',
            horasCalculadas: '4.00',
            montoCalculado: '400.00',
            observaciones: [],
        })

        const item = calculo.body.items[0]
        const pago = await request(app)
            .post('/api/pagos-profesional')
            .set('Authorization', authorization(admin().token))
            .send({
                profesionalId: profesional.body.id,
                periodo,
                tipoEspacio: 'GIMNASIO',
                horasCalculadas: item.horasCalculadas,
                montoCalculado: item.montoCalculado,
                montoConfirmado: '450.00',
                comentario: 'Ajuste e2e',
                fechaPago: fecha,
            })
        expect(pago.status).toBe(201)
        expect(pago.body.estado).toBe('PAGADO')
        expect(pago.body.montoConfirmado).toBe('450.00')
        expect(pago.body.confirmadoPorUsuarioId).toBe(admin().id)

        const historial = await request(app)
            .get(
                `/api/pagos-profesional?profesionalId=${profesional.body.id}&periodo=${periodo}&tipoEspacio=GIMNASIO`,
            )
            .set('Authorization', authorization(admin().token))
        expect(historial.status).toBe(200)
        expect(historial.body).toHaveLength(1)
        expect(historial.body[0].id).toBe(pago.body.id)

        const sesion = await login('profesional-e2e@tfi.local.com')
        expect(sesion.status).toBe(200)
        const tokenProfesional = sesion.body.token as string

        const calculoPropio = await request(app)
            .get(
                `/api/pagos-profesional/calculo?profesionalId=999&periodo=${periodo}&tipoEspacio=GIMNASIO`,
            )
            .set('Authorization', authorization(tokenProfesional))
        expect(calculoPropio.status).toBe(200)
        expect(calculoPropio.body.profesionalId).toBe(profesional.body.id)

        const historialPropio = await request(app)
            .get('/api/pagos-profesional')
            .set('Authorization', authorization(tokenProfesional))
        expect(historialPropio.status).toBe(200)
        expect(historialPropio.body).toHaveLength(1)

        const correccion = await request(app)
            .put(`/api/pagos-profesional/${pago.body.id}`)
            .set('Authorization', authorization(admin().token))
            .send({ montoConfirmado: '500.00' })
        expect(correccion.status).toBe(200)
        expect(correccion.body.montoConfirmado).toBe('500.00')

        const recalculo = await request(app)
            .post(`/api/pagos-profesional/${pago.body.id}/recalcular`)
            .set('Authorization', authorization(admin().token))
        expect(recalculo.status).toBe(200)
        expect(recalculo.body.montoCalculado).toBe('400.00')
        expect(recalculo.body.montoConfirmado).toBe('500.00')

        const duplicado = await request(app)
            .post('/api/pagos-profesional')
            .set('Authorization', authorization(admin().token))
            .send({
                profesionalId: profesional.body.id,
                periodo,
                tipoEspacio: 'GIMNASIO',
                horasCalculadas: '4.00',
                montoConfirmado: '450.00',
                fechaPago: fecha,
            })
        expect(duplicado.status).toBe(409)
    })
})
