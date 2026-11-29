import { DataTypes, Model } from 'sequelize'
import sequelize from '../config/database.js'
import { ALCANCES_TARIFA, type AlcanceTarifa } from '../types/AlcanceTarifa.js'
import { TIPOS_ESPACIO, type TipoEspacio } from '../types/TipoEspacio.js'

class TarifaProfesional extends Model {
    declare id: number
    declare alcance: AlcanceTarifa
    declare especialidad: string | null
    declare profesionalId: number | null
    declare tipoEspacio: TipoEspacio
    declare precioPorHora: string
    declare fechaDesde: string
    declare fechaHasta: string | null
    declare createdAt: Date
    declare updatedAt: Date
}

TarifaProfesional.init(
    {
        id: {
            type: DataTypes.INTEGER,
            autoIncrement: true,
            primaryKey: true,
        },
        alcance: {
            type: DataTypes.ENUM(...ALCANCES_TARIFA),
            allowNull: false,
        },
        especialidad: {
            type: DataTypes.STRING(100),
            allowNull: true,
        },
        profesionalId: {
            type: DataTypes.INTEGER,
            allowNull: true,
            references: {
                model: 'profesionales',
                key: 'id',
            },
            onUpdate: 'CASCADE',
            onDelete: 'RESTRICT',
        },
        tipoEspacio: {
            type: DataTypes.ENUM(...TIPOS_ESPACIO),
            allowNull: false,
        },
        precioPorHora: {
            type: DataTypes.DECIMAL(10, 2),
            allowNull: false,
            validate: {
                min: 0,
            },
        },
        fechaDesde: {
            type: DataTypes.DATEONLY,
            allowNull: false,
        },
        fechaHasta: {
            type: DataTypes.DATEONLY,
            allowNull: true,
        },
    },
    {
        sequelize,
        tableName: 'tarifas_profesional',
        timestamps: true,
        validate: {
            validarFechas(this: TarifaProfesional) {
                if (this.fechaHasta && this.fechaDesde > this.fechaHasta) {
                    throw new Error(
                        'La fecha de inicio no puede ser posterior a la fecha de fin.',
                    )
                }
            },
            validarAlcance(this: TarifaProfesional) {
                const tieneEspecialidad = Boolean(this.especialidad)
                const tieneProfesional =
                    this.profesionalId !== null &&
                    this.profesionalId !== undefined

                if (
                    this.alcance === 'ESPECIALIDAD' &&
                    (!tieneEspecialidad || tieneProfesional)
                ) {
                    throw new Error(
                        'Una tarifa por ESPECIALIDAD debe tener especialidad y no profesional',
                    )
                }
                if (
                    this.alcance === 'PROFESIONAL' &&
                    (!tieneProfesional || tieneEspecialidad)
                ) {
                    throw new Error(
                        'Una tarifa por PROFESIONAL debe tener profesional y no especialidad',
                    )
                }
            },
        },
    },
)

export default TarifaProfesional
