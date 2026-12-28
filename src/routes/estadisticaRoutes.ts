import { Router } from 'express'

import { estadisticaController } from '../controllers/estadisticaController.js'
import { verificarToken } from '../middlewares/authMiddleware.js'
import { verificarRol } from '../middlewares/rolMiddleware.js'

const router = Router()

// Todas las estadísticas son solo para ADMIN.
router.use(verificarToken, verificarRol('ADMIN'))

/**
 * @openapi
 * /estadisticas/cancelados-por-mes:
 *   get:
 *     tags:
 *       - Estadísticas
 *     summary: Turnos cancelados por mes
 *     description: >
 *       Solo ADMIN. Cantidad de turnos en estado CANCELADO en los últimos 12
 *       meses (incluido el actual), agrupados por el mes de la fecha del
 *       turno. Los meses sin cancelaciones vienen con cantidad 0.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: Un elemento por mes, del más viejo al actual.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/EstadisticaCanceladosPorMes'
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '403':
 *         $ref: '#/components/responses/SinPermisos'
 */
router.get('/cancelados-por-mes', estadisticaController.canceladosPorMes)

/**
 * @openapi
 * /estadisticas/turnos-por-dia:
 *   get:
 *     tags:
 *       - Estadísticas
 *     summary: Turnos por día en la semana o el mes actual
 *     description: >
 *       Solo ADMIN. Cantidad de turnos no cancelados por día. "semana" va de
 *       lunes a domingo de la semana actual y "mes" cubre el mes actual. Los
 *       días sin turnos vienen con cantidad 0.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: periodo
 *         in: query
 *         required: false
 *         schema:
 *           type: string
 *           enum:
 *             - semana
 *             - mes
 *           default: semana
 *     responses:
 *       '200':
 *         description: Un elemento por día del período.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/EstadisticaTurnosPorDia'
 *       '400':
 *         $ref: '#/components/responses/DatosInvalidos'
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '403':
 *         $ref: '#/components/responses/SinPermisos'
 */
router.get('/turnos-por-dia', estadisticaController.turnosPorDia)

/**
 * @openapi
 * /estadisticas/profesional-top-por-dia:
 *   get:
 *     tags:
 *       - Estadísticas
 *     summary: Profesional con más turnos en cada día de la semana
 *     description: >
 *       Solo ADMIN. Para cada día de la semana actual (lunes a domingo), el
 *       profesional con más turnos no cancelados. Ante un empate gana el
 *       primero por apellido y nombre. Si un día no tuvo turnos, profesional
 *       es null y cantidad 0.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: Un elemento por día de la semana.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/EstadisticaProfesionalTopPorDia'
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '403':
 *         $ref: '#/components/responses/SinPermisos'
 */
router.get(
    '/profesional-top-por-dia',
    estadisticaController.profesionalTopPorDia,
)

/**
 * @openapi
 * /estadisticas/turnos-por-profesional:
 *   get:
 *     tags:
 *       - Estadísticas
 *     summary: Distribución de turnos por profesional en el mes actual
 *     description: >
 *       Solo ADMIN. Cantidad de turnos no cancelados del mes actual por
 *       profesional, de mayor a menor. Solo aparecen los profesionales con al
 *       menos un turno.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: Un elemento por profesional.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/EstadisticaTurnosPorProfesional'
 *       '401':
 *         $ref: '#/components/responses/NoAutenticado'
 *       '403':
 *         $ref: '#/components/responses/SinPermisos'
 */
router.get(
    '/turnos-por-profesional',
    estadisticaController.turnosPorProfesional,
)

export default router
