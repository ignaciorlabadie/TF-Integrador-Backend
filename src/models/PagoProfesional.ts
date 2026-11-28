import { DataTypes, Model } from 'sequelize'
import sequelize from '../config/database.js'
import { ESTADOS_PAGO, type EstadoPago } from '../types/EstadoPago.js'
import { TIPOS_ESPACIO, type TipoEspacio } from '../types/TipoEspacio.js'

class PagoProfesional extends Model {
    declare id: number
    declare profesionalId: number
    declare periodo: string
    declare tipoEspacio: TipoEspacio
    declare horasCalculadas: string
    declare montoCalculado: string | null
    declare montoConfirmado: string
    declare comentario: string | null
    declare estado: EstadoPago
    declare fechaPago: string
    declare confirmadoPorUsuarioId: number | null
    declare createdAt: Date
    declare updatedAt: Date
}

PagoProfesional.init(
    {
        id: {
            type: DataTypes.INTEGER,
            autoIncrement: true,
            primaryKey: true,
        },
        profesionalId: {
            type: DataTypes.INTEGER,
            allowNull: false,
            references: {
                model: 'profesionales',
                key: 'id',
            },
            onUpdate: 'CASCADE',
            onDelete: 'RESTRICT',
        },
        periodo: {
            type: DataTypes.STRING(7),
            allowNull: false,
        },
        tipoEspacio: {
            type: DataTypes.ENUM(...TIPOS_ESPACIO),
            allowNull: false,
        },
        horasCalculadas: {
            type: DataTypes.DECIMAL(10, 2),
            allowNull: false,
            validate: {
                min: 0,
            },
        },
        montoCalculado: {
            type: DataTypes.DECIMAL(12, 2),
            allowNull: true,
        },
        montoConfirmado: {
            type: DataTypes.DECIMAL(12, 2),
            allowNull: false,
            validate: {
                min: 0,
            },
        },
        comentario: {
            type: DataTypes.TEXT,
            allowNull: true,
        },
        estado: {
            type: DataTypes.ENUM(...ESTADOS_PAGO),
            allowNull: false,
            defaultValue: 'PAGADO',
        },
        fechaPago: {
            type: DataTypes.DATEONLY,
            allowNull: false,
        },
        confirmadoPorUsuarioId: {
            type: DataTypes.INTEGER,
            allowNull: true,
            references: {
                model: 'users',
                key: 'id',
            },
            onUpdate: 'CASCADE',
            onDelete: 'RESTRICT',
        },
    },
    {
        sequelize,
        tableName: 'pagos_profesional',
        timestamps: true,
        validate: {
            validarPeriodo(this: PagoProfesional) {
                if (this.periodo === undefined || this.periodo === null) {
                    return
                }

                if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(this.periodo)) {
                    throw new Error('El periodo debe tener formato YYYY-MM')
                }
            },
        },
    },
)

export default PagoProfesional
