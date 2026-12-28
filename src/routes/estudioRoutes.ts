import { Router } from 'express'
import {
    obtenerEstudios,
    obtenerEstudioPorId,
    obtenerEstudiosPaciente,
    registrarEstudio,
    modificarArchivo,
    obtenerArchivo,
    actualizarEstudio,
    eliminarEstudio,
} from '../controllers/estudioController.js'
import { verificarToken } from '../middlewares/authMiddleware.js'
import { verificarRol } from '../middlewares/rolMiddleware.js'
import uploadEstudio from '../config/multer.js'

const router = Router()

/**
 * @openapi
 * /estudios:
 *   get:
 *     tags:
 *       - Estudios
 *     summary: Lista todos los estudios
 *     description: >
 *       Solo ADMIN o PROFESIONAL. Ordenados por fecha descendente. Cada estudio
 *       incluye su paciente (id, nombre y apellido).
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: busqueda
 *         in: query
 *         required: false
 *         description: >-
 *           Texto a buscar (sin distinguir mayúsculas) en tipo, descripción,
 *           fecha (AAAA-MM-DD) o nombre y apellido del paciente. Si es un
 *           número, también busca por id del estudio o del paciente.
 *         schema:
 *           type: string
 *           maxLength: 100
 *           example: radiografia
 *     responses:
 *       '200':
 *         description: Listado de estudios.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Estudio'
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
    obtenerEstudios,
)

/**
 * @openapi
 * /estudios/{id}:
 *   get:
 *     tags:
 *       - Estudios
 *     summary: Obtiene un estudio por ID
 *     description: >
 *       ADMIN, PROFESIONAL o PACIENTE. Los pacientes solo pueden acceder a sus
 *       propios estudios. Incluye el paciente y las autorizaciones vigentes con
 *       su profesional.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID numérico del estudio.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       '200':
 *         description: Estudio solicitado.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/EstudioConAutorizaciones'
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
    verificarRol('ADMIN', 'PROFESIONAL', 'PACIENTE'),
    obtenerEstudioPorId,
)

/**
 * @openapi
 * /estudios/paciente/{pacienteId}:
 *   get:
 *     tags:
 *       - Estudios
 *     summary: Lista los estudios de un paciente
 *     description: >
 *       ADMIN o PACIENTE. Los pacientes ven siempre sus propios estudios; el
 *       ID de la ruta se ignora para ese rol. Incluye solo las autorizaciones
 *       disponibles y no vencidas.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: pacienteId
 *         in: path
 *         required: true
 *         description: ID numérico del paciente.
 *         schema:
 *           type: integer
 *           minimum: 1
 *       - name: busqueda
 *         in: query
 *         required: false
 *         description: >-
 *           Texto a buscar (sin distinguir mayúsculas) en tipo, descripción o
 *           fecha (AAAA-MM-DD) de los estudios del paciente. Si es un número,
 *           también busca por id del estudio.
 *         schema:
 *           type: string
 *           maxLength: 100
 *           example: hemograma
 *     responses:
 *       '200':
 *         description: Estudios del paciente.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/EstudioConAutorizaciones'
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
    '/paciente/:pacienteId',
    verificarToken,
    verificarRol('ADMIN', 'PACIENTE'),
    obtenerEstudiosPaciente,
)

/**
 * @openapi
 * /estudios:
 *   post:
 *     tags:
 *       - Estudios
 *     summary: Registra un estudio
 *     description: >
 *       ADMIN o PACIENTE. Para PACIENTE, el pacienteId se deriva del token y
 *       se ignora el valor enviado en el body. Los campos se envían como
 *       multipart/form-data. El archivo es opcional y debe ser PDF, JPEG o PNG
 *       de hasta 10 MB.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             $ref: '#/components/schemas/CrearEstudioRequest'
 *     responses:
 *       '201':
 *         description: Estudio registrado.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Estudio'
 *       '400':
 *         $ref: '#/components/responses/DatosInvalidos'
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '403':
 *         $ref: '#/components/responses/SinPermisos'
 *       '404':
 *         $ref: '#/components/responses/NoEncontrado'
 */
router.post(
    '/',
    verificarToken,
    verificarRol('ADMIN', 'PACIENTE'),
    uploadEstudio.single('archivo'),
    registrarEstudio,
)

/**
 * @openapi
 * /estudios/{id}/archivo:
 *   put:
 *     tags:
 *       - Estudios
 *     summary: Reemplaza el archivo de un estudio
 *     description: >
 *       ADMIN, PROFESIONAL o PACIENTE (solo su propio estudio). El archivo es
 *       obligatorio, debe ser PDF, JPEG o PNG de hasta 10 MB y reemplaza al
 *       archivo anterior.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID numérico del estudio.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - archivo
 *             properties:
 *               archivo:
 *                 type: string
 *                 format: binary
 *                 description: PDF, JPEG o PNG de hasta 10 MB.
 *     responses:
 *       '200':
 *         description: Estudio con la ruta del nuevo archivo.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Estudio'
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
    '/:id/archivo',
    verificarToken,
    verificarRol('ADMIN', 'PROFESIONAL', 'PACIENTE'),
    uploadEstudio.single('archivo'),
    modificarArchivo,
)

/**
 * @openapi
 * /estudios/{id}/archivo:
 *   get:
 *     tags:
 *       - Estudios
 *     summary: Obtiene una URL firmada del archivo de un estudio
 *     description: >
 *       ADMIN, PROFESIONAL o PACIENTE (solo su propio estudio). No devuelve el
 *       binario: responde con una URL temporal de Supabase y su tiempo de
 *       validez en segundos.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID numérico del estudio.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       '200':
 *         description: URL firmada para descargar el archivo.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/UrlFirmadaResponse'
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
    '/:id/archivo',
    verificarToken,
    verificarRol('ADMIN', 'PROFESIONAL', 'PACIENTE'),
    obtenerArchivo,
)

/**
 * @openapi
 * /estudios/{id}:
 *   put:
 *     tags:
 *       - Estudios
 *     summary: Actualiza un estudio
 *     description: >
 *       ADMIN o PACIENTE (solo su propio estudio). Se pueden editar tipo,
 *       fecha y descripción.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID numérico del estudio.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               tipo:
 *                 type: string
 *                 maxLength: 100
 *               fecha:
 *                 type: string
 *                 format: date
 *               descripcion:
 *                 type: string
 *     responses:
 *       '200':
 *         description: Estudio actualizado.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Estudio'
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
    verificarRol('ADMIN', 'PACIENTE'),
    actualizarEstudio,
)

/**
 * @openapi
 * /estudios/{id}:
 *   delete:
 *     tags:
 *       - Estudios
 *     summary: Elimina un estudio
 *     description: >
 *       ADMIN o PACIENTE (solo su propio estudio). También se eliminan sus
 *       autorizaciones y, si tiene, su archivo del storage.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID numérico del estudio.
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       '200':
 *         description: Estudio eliminado.
 *       '400':
 *         $ref: '#/components/responses/DatosInvalidos'
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '403':
 *         $ref: '#/components/responses/SinPermisos'
 *       '404':
 *         $ref: '#/components/responses/NoEncontrado'
 */
router.delete(
    '/:id',
    verificarToken,
    verificarRol('ADMIN', 'PACIENTE'),
    eliminarEstudio,
)

export default router
