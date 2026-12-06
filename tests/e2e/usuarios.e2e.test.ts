import request from 'supertest'
import { describe, expect, it } from 'vitest'

import app from '../../src/app.js'
import { usarBase } from './helpers/db.js'
import { authorization, crearPaciente } from './helpers/fixtures.js'

const base = usarBase()

describe('GET /api/usuarios?busqueda=', () => {
    async function buscar(termino: string) {
        const respuesta = await request(app)
            .get('/api/usuarios')
            .query({ busqueda: termino })
            .set('Authorization', authorization(base.admin().token))

        expect(respuesta.status).toBe(200)

        return respuesta.body as { email: string; password?: string }[]
    }

    it('filtra en la base por email, rol y estado sin exponer datos sensibles', async () => {
        await crearPaciente({ email: 'paciente.busqueda@tfi.local.com' })

        const porEmail = await buscar('BUSQUEDA@')
        expect(porEmail.map((u) => u.email)).toEqual([
            'paciente.busqueda@tfi.local.com',
        ])
        expect(porEmail[0]?.password).toBeUndefined()

        // rol es un ENUM: valida el cast a texto en Postgres
        const porRol = await buscar('admin')
        expect(porRol.map((u) => u.email)).toEqual([base.admin().email])

        const activos = await buscar('activo')
        expect(activos).toHaveLength(2)

        expect(await buscar('inactivo')).toEqual([])
    })
})
