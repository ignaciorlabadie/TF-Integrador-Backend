import { Router } from 'express'

import { pacienteController } from '../controllers/pacienteController.js'
import { verificarToken } from '../middlewares/authMiddleware.js'
import { verificarRol } from '../middlewares/rolMiddleware.js'
import { verificarRecaptcha } from '../middlewares/recaptchaMiddleware.js'

const router = Router()

/**
 * @openapi
 * /pacientes:
 *   post:
 *     tags:
 *       - Pacientes
 *     summary: Registra un paciente (cuenta + perfil)
 *     description: >
 *       Alta pública de pacientes. Crea la cuenta con rol PACIENTE y su perfil
 *       en una sola transacción. Requiere un token válido de Google
 *       reCAPTCHA v2 en `recaptchaToken`.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CrearPacienteRequest'
 *     responses:
 *       '201':
 *         description: Paciente creado.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Paciente'
 *       '400':
 *         $ref: '#/components/responses/DatosInvalidos'
 *       '409':
 *         $ref: '#/components/responses/Conflicto'
 */
router.post('/', verificarRecaptcha, pacienteController.crear)

/**
 * @openapi
 * /pacientes/admin:
 *   post:
 *     tags:
 *       - Pacientes
 *     summary: Da de alta un paciente desde la administración (cuenta + perfil)
 *     description: >
 *       Alta de pacientes hecha por un ADMIN desde el listado. Crea la cuenta
 *       con rol PACIENTE y su perfil en una sola transacción, igual que el
 *       registro público, pero sin reCAPTCHA porque exige un token de ADMIN.
 *       La cuenta queda con el email sin verificar y se envía el email de
 *       bienvenida con el link de verificación.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CrearPacienteRequest'
 *     responses:
 *       '201':
 *         description: Paciente creado.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Paciente'
 *       '400':
 *         $ref: '#/components/responses/DatosInvalidos'
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '403':
 *         $ref: '#/components/responses/SinPermisos'
 *       '409':
 *         $ref: '#/components/responses/Conflicto'
 */
router.post(
    '/admin',
    verificarToken,
    verificarRol('ADMIN'),
    pacienteController.crear,
)

/**
 * @openapi
 * /pacientes:
 *   get:
 *     tags:
 *       - Pacientes
 *     summary: Lista todos los pacientes
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: busqueda
 *         in: query
 *         required: false
 *         description: >-
 *           Texto a buscar (sin distinguir mayúsculas) en nombre, apellido, DNI,
 *           teléfono o email de la cuenta. Si es un número, también busca por id exacto.
 *         schema:
 *           type: string
 *           maxLength: 100
 *           example: perez
 *     responses:
 *       '200':
 *         description: Listado de pacientes ordenado por id ascendente.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Paciente'
 *       '400':
 *         $ref: '#/components/responses/DatosInvalidos'
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '403':
 *         $ref: '#/components/responses/SinPermisos'
 */
router.get(
    '/',
    verificarToken,
    verificarRol('ADMIN'),
    pacienteController.listar,
)

/**
 * @openapi
 * /pacientes/me:
 *   get:
 *     tags:
 *       - Pacientes
 *     summary: Devuelve el perfil del paciente autenticado
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: Perfil del paciente autenticado.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Paciente'
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '404':
 *         $ref: '#/components/responses/NoEncontrado'
 */
router.get('/me', verificarToken, pacienteController.obtenerMiPerfil)

/**
 * @openapi
 * /pacientes/me:
 *   put:
 *     tags:
 *       - Pacientes
 *     summary: Actualiza el perfil del paciente autenticado
 *     description: >
 *       No permite cambiar el email ni la contraseña; para eso se usa
 *       PUT /usuarios/{id}.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ActualizarPacienteRequest'
 *     responses:
 *       '200':
 *         description: Paciente actualizado.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Paciente'
 *       '400':
 *         $ref: '#/components/responses/DatosInvalidos'
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '404':
 *         $ref: '#/components/responses/NoEncontrado'
 *       '409':
 *         $ref: '#/components/responses/Conflicto'
 */
router.put('/me', verificarToken, pacienteController.actualizarMiPerfil)

/**
 * @openapi
 * /pacientes/{id}:
 *   get:
 *     tags:
 *       - Pacientes
 *     summary: Obtiene un paciente por ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID numérico del paciente.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       '200':
 *         description: Paciente encontrado.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Paciente'
 *       '400':
 *         $ref: '#/components/responses/DatosInvalidos'
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '403':
 *         $ref: '#/components/responses/SinPermisos'
 *       '404':
 *         $ref: '#/components/responses/NoEncontrado'
 */
router.get(
    '/:id',
    verificarToken,
    verificarRol('ADMIN'),
    pacienteController.buscarPorId,
)

/**
 * @openapi
 * /pacientes/{id}:
 *   put:
 *     tags:
 *       - Pacientes
 *     summary: Actualiza un paciente
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID numérico del paciente.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ActualizarPacienteRequest'
 *     responses:
 *       '200':
 *         description: Paciente actualizado.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Paciente'
 *       '400':
 *         $ref: '#/components/responses/DatosInvalidos'
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '403':
 *         $ref: '#/components/responses/SinPermisos'
 *       '404':
 *         $ref: '#/components/responses/NoEncontrado'
 *       '409':
 *         $ref: '#/components/responses/Conflicto'
 */
router.put(
    '/:id',
    verificarToken,
    verificarRol('ADMIN'),
    pacienteController.actualizar,
)

/**
 * @openapi
 * /pacientes/{id}/desactivar:
 *   patch:
 *     tags:
 *       - Pacientes
 *     summary: Desactiva un paciente (baja lógica)
 *     description: >
 *       Desactiva la cuenta del paciente: no puede iniciar sesión y sus tokens
 *       dejan de servir, pero se conservan su perfil, turnos y estudios. Es la
 *       baja para pacientes con historial, que no se pueden eliminar. Responde
 *       409 si ya estaba desactivado.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID numérico del paciente.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       '200':
 *         description: Paciente con su cuenta actualizada.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Paciente'
 *       '400':
 *         $ref: '#/components/responses/DatosInvalidos'
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '403':
 *         $ref: '#/components/responses/SinPermisos'
 *       '404':
 *         $ref: '#/components/responses/NoEncontrado'
 *       '409':
 *         $ref: '#/components/responses/Conflicto'
 */
router.patch(
    '/:id/desactivar',
    verificarToken,
    verificarRol('ADMIN'),
    pacienteController.desactivar,
)

/**
 * @openapi
 * /pacientes/{id}/reactivar:
 *   patch:
 *     tags:
 *       - Pacientes
 *     summary: Reactiva un paciente desactivado
 *     description: >
 *       Vuelve a activar la cuenta del paciente. Responde 409 si ya estaba activo.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID numérico del paciente.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       '200':
 *         description: Paciente con su cuenta actualizada.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Paciente'
 *       '400':
 *         $ref: '#/components/responses/DatosInvalidos'
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '403':
 *         $ref: '#/components/responses/SinPermisos'
 *       '404':
 *         $ref: '#/components/responses/NoEncontrado'
 *       '409':
 *         $ref: '#/components/responses/Conflicto'
 */
router.patch(
    '/:id/reactivar',
    verificarToken,
    verificarRol('ADMIN'),
    pacienteController.reactivar,
)

/**
 * @openapi
 * /pacientes/{id}:
 *   delete:
 *     tags:
 *       - Pacientes
 *     summary: Elimina un paciente y su cuenta
 *     description: >
 *       No se permite eliminar un paciente con turnos o estudios asociados;
 *       en ese caso responde 409 y se lo puede desactivar en su lugar
 *       (PATCH /pacientes/{id}/desactivar).
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID numérico del paciente.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       '204':
 *         description: Paciente eliminado (sin body).
 *       '400':
 *         $ref: '#/components/responses/DatosInvalidos'
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '403':
 *         $ref: '#/components/responses/SinPermisos'
 *       '404':
 *         $ref: '#/components/responses/NoEncontrado'
 *       '409':
 *         $ref: '#/components/responses/Conflicto'
 */
router.delete(
    '/:id',
    verificarToken,
    verificarRol('ADMIN'),
    pacienteController.eliminar,
)

export default router
