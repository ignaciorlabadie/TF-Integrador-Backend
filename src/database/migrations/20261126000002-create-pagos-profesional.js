'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.createTable('pagos_profesional', {
            id: {
                type: Sequelize.INTEGER,
                autoIncrement: true,
                primaryKey: true,
                allowNull: false,
            },
            profesionalId: {
                type: Sequelize.INTEGER,
                allowNull: false,
                references: {
                    model: 'profesionales',
                    key: 'id',
                },
                onUpdate: 'CASCADE',
                onDelete: 'RESTRICT',
            },
            periodo: {
                type: Sequelize.STRING(7),
                allowNull: false,
            },
            tipoEspacio: {
                type: Sequelize.ENUM('GIMNASIO', 'CONSULTORIO'),
                allowNull: false,
            },
            horasCalculadas: {
                type: Sequelize.DECIMAL(10, 2),
                allowNull: false,
            },
            montoCalculado: {
                type: Sequelize.DECIMAL(12, 2),
                allowNull: true,
            },
            montoConfirmado: {
                type: Sequelize.DECIMAL(12, 2),
                allowNull: false,
            },
            comentario: {
                type: Sequelize.TEXT,
                allowNull: true,
            },
            estado: {
                type: Sequelize.ENUM('PAGADO'),
                allowNull: false,
                defaultValue: 'PAGADO',
            },
            fechaPago: {
                type: Sequelize.DATEONLY,
                allowNull: false,
            },
            confirmadoPorUsuarioId: {
                type: Sequelize.INTEGER,
                allowNull: true,
                references: {
                    model: 'users',
                    key: 'id',
                },
                onUpdate: 'CASCADE',
                onDelete: 'RESTRICT',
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

        await queryInterface.addConstraint('pagos_profesional', {
            fields: ['profesionalId', 'periodo', 'tipoEspacio'],
            type: 'unique',
            name: 'pagos_profesional_prof_periodo_tipo_key',
        })
    },

    async down(queryInterface) {
        await queryInterface.dropTable('pagos_profesional')
        await queryInterface.sequelize.query(
            'DROP TYPE IF EXISTS "enum_pagos_profesional_tipoEspacio";',
        )
        await queryInterface.sequelize.query(
            'DROP TYPE IF EXISTS "enum_pagos_profesional_estado";',
        )
    },
}
