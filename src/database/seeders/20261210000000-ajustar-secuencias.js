'use strict'

/**
 * Los seeders anteriores insertan filas con `id` explícito, lo que no avanza
 * las secuencias de Postgres. Sin este ajuste, el primer INSERT nuevo de cada
 * tabla intenta usar `id = 1` y falla por clave primaria duplicada.
 *
 * Debe ejecutarse último: deja cada secuencia en el MAX(id) de su tabla.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.query(`
            DO $$
            DECLARE
                r record;
                maximo bigint;
            BEGIN
                FOR r IN
                    SELECT
                        c.table_name,
                        pg_get_serial_sequence(format('%I', c.table_name), 'id') AS secuencia
                    FROM information_schema.columns c
                    WHERE c.table_schema = 'public' AND c.column_name = 'id'
                LOOP
                    CONTINUE WHEN r.secuencia IS NULL;

                    EXECUTE format('SELECT MAX(id) FROM %I', r.table_name) INTO maximo;

                    IF maximo IS NULL THEN
                        PERFORM setval(r.secuencia, 1, false);
                    ELSE
                        PERFORM setval(r.secuencia, maximo, true);
                    END IF;
                END LOOP;
            END $$;
        `)
    },

    async down() {
        // No hay nada que revertir: solo ajusta secuencias.
    },
}
