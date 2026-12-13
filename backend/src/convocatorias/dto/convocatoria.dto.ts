import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  OBJETIVO_MAXIMO,
  OBJETIVO_MINIMO,
} from '../../common/docente-solitario';
import {
  MENSAJE_POSTULACION_MAXIMO,
  MENSAJE_POSTULACION_MINIMO,
  MODALIDADES,
} from '../../common/convocatorias';

/** Título de una publicación: los mismos límites que el borrador de la fase 1. */
const TITULO_MAXIMO_PUBLICACION = 120;

/** Una sesión de la publicación (el mismo formato que el borrador de la fase 1). */
export class SesionConvocatoriaDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  titulo!: string;

  @IsDateString()
  fechaHora!: string;

  @IsOptional()
  @IsInt()
  @Min(15, { message: 'Una sesión dura al menos 15 minutos' })
  duracionMinutos?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  enlaceVirtual?: string;
}

/** Campos de la publicación que se crean y se editan. */
export class DatosConvocatoriaDto {
  /**
   * Afiliación desde la que se publica. Si no se indica, se conserva el
   * comportamiento anterior (la primera institución real).
   */
  @IsOptional()
  @IsInt()
  docenteInstitucionId?: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(TITULO_MAXIMO_PUBLICACION, {
    message: `El título no puede pasar de ${TITULO_MAXIMO_PUBLICACION} caracteres`,
  })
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
  @MinLength(OBJETIVO_MINIMO, {
    message: `El objetivo necesita al menos ${OBJETIVO_MINIMO} caracteres: explica qué se llevan los alumnos.`,
  })
  @MaxLength(OBJETIVO_MAXIMO, {
    message: `El objetivo no puede pasar de ${OBJETIVO_MAXIMO} caracteres`,
  })
  objetivo!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  pais!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  idioma?: string;

  /** Virtual, Presencial o Mixta (lista cerrada). */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  modalidad?: string;

  @IsDateString()
  fechaInicio!: string;

  @IsDateString()
  fechaFin!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  alumnosAproximados?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  requisitos?: string;

  /** Días que la publicación estará en el tablero (1 a 90; 30 por defecto). */
  @IsOptional()
  @IsInt()
  @Min(1)
  vigenciaDias?: number;

  /**
   * Cupo de la clase (fase 4): docentes en total, contando al creador. De 2 a 4;
   * sin dato, la publicación es de dos como en la fase 2.
   */
  @IsOptional()
  @IsInt()
  @Min(2, { message: 'Una clase espejo tiene al menos dos docentes' })
  @Max(4, {
    message: 'Por ahora una clase espejo admite como máximo cuatro docentes',
  })
  docentesMaximo?: number;

  /** Zona del navegador que la armó (solo informativa, como en la fase 1). */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  zonaHoraria?: string;

  @ValidateNested({ each: true })
  @Type(() => SesionConvocatoriaDto)
  sesiones!: SesionConvocatoriaDto[];
}

/** Crear una publicación (nace en BORRADOR). */
export class CrearConvocatoriaDto extends DatosConvocatoriaDto {}

/** Editar una publicación: todo opcional, y solo mientras esté en borrador. */
export class ActualizarConvocatoriaDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(TITULO_MAXIMO_PUBLICACION)
  titulo?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  materia?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  nivelEducativo?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(OBJETIVO_MAXIMO)
  objetivo?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  pais?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  idioma?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  modalidad?: string;

  @IsOptional()
  @IsDateString()
  fechaInicio?: string;

  @IsOptional()
  @IsDateString()
  fechaFin?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  alumnosAproximados?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  requisitos?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  vigenciaDias?: number;

  /** Cambiar el cupo mientras la publicación esté en borrador (fase 4). */
  @IsOptional()
  @IsInt()
  @Min(2, { message: 'Una clase espejo tiene al menos dos docentes' })
  @Max(4, {
    message: 'Por ahora una clase espejo admite como máximo cuatro docentes',
  })
  docentesMaximo?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  zonaHoraria?: string;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => SesionConvocatoriaDto)
  sesiones?: SesionConvocatoriaDto[];
}

/** «Me interesa»: el mensaje con el que se postula. */
export class PostularDto {
  /** Afiliación con la que se postula; necesaria si el docente tiene varias. */
  @IsOptional()
  @IsInt()
  docenteInstitucionId?: number;

  @IsString()
  @IsNotEmpty()
  @MinLength(MENSAJE_POSTULACION_MINIMO, {
    message: `Escribe un mensaje de al menos ${MENSAJE_POSTULACION_MINIMO} caracteres: es lo único que verá el otro docente.`,
  })
  @MaxLength(MENSAJE_POSTULACION_MAXIMO, {
    message: `El mensaje no puede pasar de ${MENSAJE_POSTULACION_MAXIMO} caracteres`,
  })
  mensaje!: string;
}

/** Motivo de un rechazo o de una moderación de la CACE. */
export class MotivoDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  motivo?: string;
}

/** Publicar: cuántos días estará en el tablero (por defecto 30). */
export class PublicarDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  vigenciaDias?: number;
}

/** Modalidades de la lista cerrada, para el formulario. */
export const MODALIDADES_DISPONIBLES = MODALIDADES;
