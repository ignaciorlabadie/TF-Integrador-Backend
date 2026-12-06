export const ATRIBUTOS_USUARIO_PUBLICOS: { exclude: string[] } = {
    exclude: [
        'password',
        'resetPasswordTokenHash',
        'resetPasswordExpiresAt',
        'verificacionEmailTokenHash',
        'verificacionEmailExpiresAt',
    ],
}
