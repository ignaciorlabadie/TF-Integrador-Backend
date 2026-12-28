export interface ActualizarUsuario {
    email?: string
    activo?: boolean
    password?: string
    /** Requerida cuando el usuario cambia su propio email o contraseña. */
    passwordActual?: string
}
