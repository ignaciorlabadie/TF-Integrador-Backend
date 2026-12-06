'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface, Sequelize) {
        // Default true: las cuentas que ya existen quedan verificadas.
        // Las cuentas nuevas se crean con false desde la aplicación.
        await queryInterface.addColumn('users', 'emailVerificado', {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
        })

        await queryInterface.addColumn('users', 'verificacionEmailTokenHash', {
            type: Sequelize.STRING(64),
            allowNull: true,
        })

        await queryInterface.addColumn('users', 'verificacionEmailExpiresAt', {
            type: Sequelize.DATE,
            allowNull: true,
        })
    },

    async down(queryInterface) {
        await queryInterface.removeColumn('users', 'emailVerificado')
        await queryInterface.removeColumn('users', 'verificacionEmailTokenHash')
        await queryInterface.removeColumn('users', 'verificacionEmailExpiresAt')
    },
}
