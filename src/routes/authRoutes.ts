import { Router } from 'express'

import {
    login,
    obtenerPerfil,
    olvidarPassword,
    resetearPassword,
    verificarEmailCuenta,
} from '../controllers/authController.js'
import { verificarToken } from '../middlewares/authMiddleware.js'
import { verificarRecaptcha } from '../middlewares/recaptchaMiddleware.js'

const router = Router()

/**
 * @openapi
 * /auth/login:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Inicia sesión y devuelve un JWT
 *     description: >
 *       Autentica con email y contraseña. El email se normaliza antes de buscarlo.
 *       Requiere un token válido de Google reCAPTCHA v2 en `recaptchaToken`.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/LoginRequest'
 *     responses:
 *       '200':
 *         description: Inicio de sesión exitoso.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/LoginResponse'
 *       '400':
 *         $ref: '#/components/responses/DatosInvalidos'
 *       '401':
 *         description: Email o contraseña incorrectos.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '403':
 *         description: >
 *           El usuario está desactivado, o todavía no confirmó su email
 *           con el link de verificación.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       '500':
 *         $ref: '#/components/responses/ErrorInterno'
 */
router.post('/login', verificarRecaptcha, login)

/**
 * @openapi
 * /auth/forgot-password:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Solicita el enlace de recuperación de contraseña
 *     description: >
 *       Responde siempre 200 con un mensaje genérico, exista o no el email,
 *       para no revelar qué cuentas están registradas.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ForgotPasswordRequest'
 *     responses:
 *       '200':
 *         description: Solicitud procesada (respuesta genérica).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MensajeResponse'
 *       '400':
 *         $ref: '#/components/responses/DatosInvalidos'
 */
router.post('/forgot-password', olvidarPassword)

/**
 * @openapi
 * /auth/reset-password:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Establece una nueva contraseña con el token recibido
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ResetPasswordRequest'
 *     responses:
 *       '200':
 *         description: Contraseña actualizada correctamente.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MensajeResponse'
 *       '400':
 *         $ref: '#/components/responses/DatosInvalidos'
 */
router.post('/reset-password', resetearPassword)

/**
 * @openapi
 * /auth/verificar-email:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Confirma el email de una cuenta nueva con el token recibido
 *     description: >
 *       Toda cuenta nueva se crea con emailVerificado en false y recibe un
 *       email con el link `${FRONTEND_URL}/verificar-email?token=...`. Hasta
 *       confirmarlo, el login responde 403. El token es de un solo uso y vence
 *       según VERIFICACION_EMAIL_TTL_HORAS (48 por defecto). Si venció,
 *       restablecer la contraseña también marca el email como verificado.
 *       Cambiar el email de una cuenta (PUT /usuarios/{id}) también la deja
 *       sin verificar y envía el link a la nueva dirección.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/VerificarEmailRequest'
 *     responses:
 *       '200':
 *         description: Email verificado correctamente.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/MensajeResponse'
 *       '400':
 *         description: Falta el token, o es inválido, ya se usó o expiró.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/verificar-email', verificarEmailCuenta)

/**
 * @openapi
 * /auth/me:
 *   get:
 *     tags:
 *       - Auth
 *     summary: Devuelve el perfil del usuario autenticado
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: Perfil público del usuario (sin datos sensibles).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Usuario'
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '404':
 *         $ref: '#/components/responses/NoEncontrado'
 */
router.get('/me', verificarToken, obtenerPerfil)

export default router
