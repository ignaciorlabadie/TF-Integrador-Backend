import { Router } from 'express'

import { pagoProfesionalController } from '../controllers/pagoProfesionalController.js'
import { verificarToken } from '../middlewares/authMiddleware.js'
import { verificarRol } from '../middlewares/rolMiddleware.js'

const router = Router()

/**
 * @openapi
 * /pagos-profesional/calculo:
 *   get:
 *     tags:
 *       - Pagos por profesional
 *     summary: Calcula horas y montos desde asignaciones del periodo
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: profesionalId
 *         in: query
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *       - name: periodo
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *           example: '2026-03'
 *       - name: tipoEspacio
 *         in: query
 *         required: false
 *         schema:
 *           type: string
 *           enum: [GIMNASIO, CONSULTORIO]
 *     responses:
 *       '200':
 *         description: Resultado del cálculo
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
    '/calculo',
    verificarToken,
    verificarRol('ADMIN', 'PROFESIONAL'),
    pagoProfesionalController.calcular,
)

/**
 * @openapi
 * /pagos-profesional:
 *   get:
 *     tags:
 *       - Pagos por profesional
 *     summary: Lista el historial de pagos
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: profesionalId
 *         in: query
 *         required: false
 *         schema:
 *           type: integer
 *       - name: periodo
 *         in: query
 *         required: false
 *         schema:
 *           type: string
 *       - name: tipoEspacio
 *         in: query
 *         required: false
 *         schema:
 *           type: string
 *           enum: [GIMNASIO, CONSULTORIO]
 *     responses:
 *       '200':
 *         description: Listado de pagos
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '403':
 *         $ref: '#/components/responses/SinPermisos'
 */
router.get(
    '/',
    verificarToken,
    verificarRol('ADMIN', 'PROFESIONAL'),
    pagoProfesionalController.listar,
)

/**
 * @openapi
 * /pagos-profesional:
 *   post:
 *     tags:
 *       - Pagos por profesional
 *     summary: Confirma y guarda un pago como PAGADO
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - profesionalId
 *               - periodo
 *               - tipoEspacio
 *               - horasCalculadas
 *               - montoConfirmado
 *               - fechaPago
 *             properties:
 *               profesionalId:
 *                 type: integer
 *               periodo:
 *                 type: string
 *                 example: '2026-03'
 *               tipoEspacio:
 *                 type: string
 *                 enum: [GIMNASIO, CONSULTORIO]
 *               horasCalculadas:
 *                 oneOf:
 *                   - type: number
 *                   - type: string
 *               montoCalculado:
 *                 oneOf:
 *                   - type: number
 *                   - type: string
 *                   - type: 'null'
 *               montoConfirmado:
 *                 oneOf:
 *                   - type: number
 *                   - type: string
 *               comentario:
 *                 type: string
 *                 nullable: true
 *               fechaPago:
 *                 type: string
 *                 format: date
 *     responses:
 *       '201':
 *         description: Pago confirmado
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
router.post(
    '/',
    verificarToken,
    verificarRol('ADMIN'),
    pagoProfesionalController.crear,
)

/**
 * @openapi
 * /pagos-profesional/{id}/recalcular:
 *   post:
 *     tags:
 *       - Pagos por profesional
 *     summary: Recalcula horas y monto calculado sin tocar el monto confirmado
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       '200':
 *         description: Pago con calculado actualizado
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '403':
 *         $ref: '#/components/responses/SinPermisos'
 *       '404':
 *         $ref: '#/components/responses/NoEncontrado'
 */
router.post(
    '/:id/recalcular',
    verificarToken,
    verificarRol('ADMIN'),
    pagoProfesionalController.recalcular,
)

/**
 * @openapi
 * /pagos-profesional/{id}:
 *   get:
 *     tags:
 *       - Pagos por profesional
 *     summary: Obtiene un pago por ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       '200':
 *         description: Pago solicitado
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
    verificarRol('ADMIN', 'PROFESIONAL'),
    pagoProfesionalController.buscarPorId,
)

/**
 * @openapi
 * /pagos-profesional/{id}:
 *   put:
 *     tags:
 *       - Pagos por profesional
 *     summary: Corrige monto confirmado, comentario o fecha de pago
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             minProperties: 1
 *             properties:
 *               montoConfirmado:
 *                 oneOf:
 *                   - type: number
 *                   - type: string
 *               comentario:
 *                 type: string
 *                 nullable: true
 *               fechaPago:
 *                 type: string
 *                 format: date
 *     responses:
 *       '200':
 *         description: Pago corregido
 *       '400':
 *         $ref: '#/components/responses/DatosInvalidos'
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '403':
 *         $ref: '#/components/responses/SinPermisos'
 *       '404':
 *         $ref: '#/components/responses/NoEncontrado'
 */
router.put(
    '/:id',
    verificarToken,
    verificarRol('ADMIN'),
    pagoProfesionalController.actualizar,
)

export default router
