'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.query(
            'TRUNCATE TABLE "tarifas_profesional" RESTART IDENTITY CASCADE;',
        )

        const now = new Date()

        await queryInterface.bulkInsert('tarifas_profesional', [
            {
                id: 1,
                alcance: 'ESPECIALIDAD',
                especialidad: 'Kinesiologia',
                profesionalId: null,
                tipoEspacio: 'GIMNASIO',
                precioPorHora: '2000.00',
                fechaDesde: '2026-01-01',
                fechaHasta: null,
                createdAt: now,
                updatedAt: now,
            },
            {
                id: 2,
                alcance: 'ESPECIALIDAD',
                especialidad: 'Kinesiologia',
                profesionalId: null,
                tipoEspacio: 'CONSULTORIO',
                precioPorHora: '3000.00',
                fechaDesde: '2026-01-01',
                fechaHasta: null,
                createdAt: now,
                updatedAt: now,
            },
            {
                id: 3,
                alcance: 'ESPECIALIDAD',
                especialidad: 'Traumatologia',
                profesionalId: null,
                tipoEspacio: 'GIMNASIO',
                precioPorHora: '2500.00',
                fechaDesde: '2026-01-01',
                fechaHasta: null,
                createdAt: now,
                updatedAt: now,
            },
            {
                id: 4,
                alcance: 'PROFESIONAL',
                especialidad: null,
                profesionalId: 2,
                tipoEspacio: 'CONSULTORIO',
                precioPorHora: '3500.00',
                fechaDesde: '2026-02-01',
                fechaHasta: null,
                createdAt: now,
                updatedAt: now,
            },
        ])
    },

    async down(queryInterface) {
        await queryInterface.sequelize.query(
            'TRUNCATE TABLE "tarifas_profesional" RESTART IDENTITY CASCADE;',
        )
    },
}
