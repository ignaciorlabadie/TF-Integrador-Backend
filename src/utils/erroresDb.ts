import { UniqueConstraintError } from 'sequelize'

/**
 * Indica si el error es una violación de unicidad sobre el campo indicado.
 * Evita informar, por ejemplo, un `id` duplicado como "email ya registrado".
 */
export function esDuplicadoDe(error: unknown, campo: string): boolean {
    return (
        error instanceof UniqueConstraintError &&
        Object.prototype.hasOwnProperty.call(error.fields ?? {}, campo)
    )
}
