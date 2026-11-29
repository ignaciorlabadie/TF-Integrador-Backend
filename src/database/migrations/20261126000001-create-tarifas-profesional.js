'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.createTable('tarifas_profesional', {
            id: {
                type: Sequelize.INTEGER,
                autoIncrement: true,
                primaryKey: true,
                allowNull: false,
            },
            alcance: {
                type: Sequelize.ENUM('ESPECIALIDAD', 'PROFESIONAL'),
                allowNull: false,
            },
            especialidad: {
                type: Sequelize.STRING(100),
                allowNull: true,
            },
            profesionalId: {
                type: Sequelize.INTEGER,
                allowNull: true,
                references: {
                    model: 'profesionales',
                    key: 'id',
                },
                onUpdate: 'CASCADE',
                onDelete: 'RESTRICT',
            },
            tipoEspacio: {
                type: Sequelize.ENUM('GIMNASIO', 'CONSULTORIO'),
                allowNull: false,
            },
            precioPorHora: {
                type: Sequelize.DECIMAL(10, 2),
                allowNull: false,
            },
            fechaDesde: {
                type: Sequelize.DATEONLY,
                allowNull: false,
            },
            fechaHasta: {
                type: Sequelize.DATEONLY,
                allowNull: true,
            },
            createdAt: {
                type: Sequelize.DATE,
                allowNull: false,
            },
            updatedAt: {
                type: Sequelize.DATE,
                allowNull: false,
            },
        })

        await queryInterface.addIndex(
            'tarifas_profesional',
            ['alcance', 'especialidad', 'tipoEspacio', 'fechaDesde'],
            { name: 'tarifas_profesional_espacio_esp_idx' },
        )
        await queryInterface.addIndex(
            'tarifas_profesional',
            ['alcance', 'profesionalId', 'tipoEspacio', 'fechaDesde'],
            { name: 'tarifas_profesional_espacio_pro_idx' },
        )
    },

    async down(queryInterface) {
        await queryInterface.dropTable('tarifas_profesional')
        await queryInterface.sequelize.query(
            'DROP TYPE IF EXISTS "enum_tarifas_profesional_alcance";',
        )
        await queryInterface.sequelize.query(
            'DROP TYPE IF EXISTS "enum_tarifas_profesional_tipoEspacio";',
        )
    },
}
