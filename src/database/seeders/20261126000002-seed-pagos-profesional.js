'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.query(
            'TRUNCATE TABLE "pagos_profesional" RESTART IDENTITY CASCADE;',
        )

        const now = new Date()

        await queryInterface.bulkInsert('pagos_profesional', [
            {
                id: 1,
                profesionalId: 1,
                periodo: '2026-03',
                tipoEspacio: 'GIMNASIO',
                horasCalculadas: '20.00',
                montoCalculado: '40000.00',
                montoConfirmado: '36000.00',
                comentario: 'Desconté 2h por enfermedad 12/03',
                estado: 'PAGADO',
                fechaPago: '2026-03-31',
                confirmadoPorUsuarioId: 1,
                createdAt: now,
                updatedAt: now,
            },
            {
                id: 2,
                profesionalId: 1,
                periodo: '2026-03',
                tipoEspacio: 'CONSULTORIO',
                horasCalculadas: '10.00',
                montoCalculado: '30000.00',
                montoConfirmado: '30000.00',
                comentario: null,
                estado: 'PAGADO',
                fechaPago: '2026-03-31',
                confirmadoPorUsuarioId: 1,
                createdAt: now,
                updatedAt: now,
            },
        ])
    },

    async down(queryInterface) {
        await queryInterface.sequelize.query(
            'TRUNCATE TABLE "pagos_profesional" RESTART IDENTITY CASCADE;',
        )
    },
}
