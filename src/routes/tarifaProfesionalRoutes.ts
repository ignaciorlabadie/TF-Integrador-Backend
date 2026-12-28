import { Router } from 'express'

import { tarifaProfesionalController } from '../controllers/tarifaProfesionalController.js'
import { verificarToken } from '../middlewares/authMiddleware.js'
import { verificarRol } from '../middlewares/rolMiddleware.js'

const router = Router()

/**
 * @openapi
 * /tarifas-profesional:
 *   get:
 *     tags:
 *       - Tarifas por profesional
 *     summary: Lista tarifas configuradas por profesional o especialidad
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: alcance
 *         in: query
 *         required: false
 *         schema:
 *           type: string
 *           enum: [ESPECIALIDAD, PROFESIONAL]
 *       - name: especialidad
 *         in: query
 *         required: false
 *         schema:
 *           type: string
 *       - name: profesionalId
 *         in: query
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *       - name: tipoEspacio
 *         in: query
 *         required: false
 *         schema:
 *           type: string
 *           enum: [GIMNASIO, CONSULTORIO]
 *       - name: vigente
 *         in: query
 *         required: false
 *         schema:
 *           type: boolean
 *       - name: busqueda
 *         in: query
 *         required: false
 *         description: >-
 *           Texto a buscar (sin distinguir mayúsculas) en la especialidad o en
 *           nombre, apellido y especialidad del profesional. Si es un número,
 *           también busca por id de tarifa o de profesional.
 *         schema:
 *           type: string
 *           maxLength: 100
 *           example: kinesio
 *     responses:
 *       '200':
 *         description: Listado ordenado por fechaDesde descendente
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   id:
 *                     type: integer
 *                   alcance:
 *                     type: string
 *                   especialidad:
 *                     type: string
 *                     nullable: true
 *                   profesionalId:
 *                     type: integer
 *                     nullable: true
 *                   tipoEspacio:
 *                     type: string
 *                   precioPorHora:
 *                     type: string
 *                   fechaDesde:
 *                     type: string
 *                   fechaHasta:
 *                     type: string
 *                     nullable: true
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
    verificarRol('ADMIN', 'PROFESIONAL'),
    tarifaProfesionalController.listar,
)

/**
 * @openapi
 * /tarifas-profesional/{id}:
 *   get:
 *     tags:
 *       - Tarifas por profesional
 *     summary: Obtiene una tarifa por ID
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
 *         description: Tarifa solicitada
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
    tarifaProfesionalController.buscarPorId,
)

/**
 * @openapi
 * /tarifas-profesional:
 *   post:
 *     tags:
 *       - Tarifas por profesional
 *     summary: Crea una tarifa por profesional o especialidad
 *     description: Solo ADMIN. No puede superponerse con otra vigente para la misma clave.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [alcance, tipoEspacio, precioPorHora, fechaDesde]
 *             properties:
 *               alcance:
 *                 type: string
 *                 enum: [ESPECIALIDAD, PROFESIONAL]
 *               especialidad:
 *                 type: string
 *               profesionalId:
 *                 type: integer
 *               tipoEspacio:
 *                 type: string
 *                 enum: [GIMNASIO, CONSULTORIO]
 *               precioPorHora:
 *                 oneOf:
 *                   - type: number
 *                   - type: string
 *               fechaDesde:
 *                 type: string
 *                 format: date
 *               fechaHasta:
 *                 type: string
 *                 format: date
 *                 nullable: true
 *     responses:
 *       '201':
 *         description: Tarifa creada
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
    tarifaProfesionalController.crear,
)

/**
 * @openapi
 * /tarifas-profesional/{id}:
 *   put:
 *     tags:
 *       - Tarifas por profesional
 *     summary: Actualiza parcialmente una tarifa
 *     description: Solo ADMIN. Para bajar una vigencia, enviar fechaHasta.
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
 *               alcance:
 *                 type: string
 *                 enum: [ESPECIALIDAD, PROFESIONAL]
 *               especialidad:
 *                 type: string
 *                 nullable: true
 *               profesionalId:
 *                 type: integer
 *                 nullable: true
 *               tipoEspacio:
 *                 type: string
 *                 enum: [GIMNASIO, CONSULTORIO]
 *               precioPorHora:
 *                 oneOf:
 *                   - type: number
 *                   - type: string
 *               fechaDesde:
 *                 type: string
 *                 format: date
 *               fechaHasta:
 *                 type: string
 *                 format: date
 *                 nullable: true
 *     responses:
 *       '200':
 *         description: Tarifa actualizada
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
    tarifaProfesionalController.actualizar,
)

export default router
