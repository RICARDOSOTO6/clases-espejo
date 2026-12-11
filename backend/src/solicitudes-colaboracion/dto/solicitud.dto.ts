import {
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  DESTINO_DOCENTE,
  DESTINO_INSTITUCION,
  MENSAJE_MAXIMO,
  MENSAJE_MINIMO,
  MOTIVO_MAXIMO,
} from '../../common/solicitudes-colaboracion';
import { OBJETIVO_MAXIMO } from '../../common/docente-solitario';

/** Lo que se envía al crear una solicitud directa. */
export class CrearSolicitudDto {
  /** INSTITUCION o DOCENTE. */
  @IsIn([DESTINO_INSTITUCION, DESTINO_DOCENTE], {
    message: 'La solicitud va a una institución o a un docente',
  })
  destinoTipo!: string;

  /** Requerido si el destino es una institución. */
  @IsOptional()
  @IsInt()
  institucionDestinoId?: number;

  /** Requerido si el destino es un docente (usuario, no docente). */
  @IsOptional()
  @IsInt()
  docenteDestinoUsuarioId?: number;

  /**
   * Afiliación del docente que envía. Si no se indica, se conserva el
   * comportamiento anterior (la primera activa), pero las pantallas nuevas
   * deben enviarla cuando el docente tenga más de una.
   */
  @IsOptional()
  @IsInt()
  docenteInstitucionOrigenId?: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  titulo!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  materia!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  nivelEducativo!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(OBJETIVO_MAXIMO, {
    message: `El objetivo no puede pasar de ${OBJETIVO_MAXIMO} caracteres`,
  })
  objetivo!: string;

  @IsOptional()
  @IsDateString()
  fechaInicio?: string;

  @IsOptional()
  @IsDateString()
  fechaFin?: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(MENSAJE_MINIMO, {
    message: `El mensaje necesita al menos ${MENSAJE_MINIMO} caracteres: es lo que leerá la otra parte.`,
  })
  @MaxLength(MENSAJE_MAXIMO, {
    message: `El mensaje no puede pasar de ${MENSAJE_MAXIMO} caracteres`,
  })
  mensaje!: string;
}

/** Asignar la solicitud a un docente de la institución. */
export class AsignarSolicitudDto {
  /** Usuario del docente al que la institución se la asigna. */
  @IsInt()
  docenteUsuarioId!: number;
}

/** Afiliación con la que el docente destino acepta una solicitud directa. */
export class AceptarSolicitudDto {
  @IsOptional()
  @IsInt()
  docenteInstitucionId?: number;
}

/** Rechazar con motivo (docente, institución o el propio sistema). */
export class RechazarSolicitudDto {
  @IsOptional()
  @IsString()
  @MaxLength(MOTIVO_MAXIMO)
  motivo?: string;
}
