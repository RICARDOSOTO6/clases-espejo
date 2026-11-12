import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { OBJETIVO_MAXIMO, TITULO_MAXIMO } from '../../common/docente-solitario';

/**
 * Una sesión del borrador.
 *
 * `fechaHora` es un **instante** (ISO en UTC): el navegador convierte el valor
 * de `datetime-local` con `instanteDesdeLocal` antes de enviarlo, así cada
 * docente la ve en su zona y el `.ics` la lleva en UTC.
 */
export class SesionBorradorDto {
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

/** Campos del borrador que se pueden crear y editar. */
export class DatosClaseSolitariaDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(TITULO_MAXIMO, {
    message: `El título no puede pasar de ${TITULO_MAXIMO} caracteres`,
  })
  titulo!: string;

  /** Materia o tema: con este nombre se crea (o reutiliza) la materia. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  materia!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(OBJETIVO_MAXIMO, {
    message: `El objetivo no puede pasar de ${OBJETIVO_MAXIMO} caracteres`,
  })
  objetivo!: string;

  @IsString()
  @IsNotEmpty()
  pais!: string;

  @IsString()
  @IsNotEmpty()
  nivelEducativo!: string;

  /** Días de calendario (`YYYY-MM-DD`), no instantes. */
  @IsDateString()
  fechaInicio!: string;

  @IsDateString()
  fechaFin!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  enlaceVirtual?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  requisitos?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  alumnosAproximados?: number;

  /** Zona del navegador que armó el borrador (solo informativa). */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  zonaHoraria?: string;

  /**
   * Cupo de la clase (fase 4): docentes en total, contando al creador. De 2 a 4;
   * si no se manda, la clase es de dos como siempre.
   */
  @IsOptional()
  @IsInt()
  @Min(2, { message: 'Una clase espejo tiene al menos dos docentes' })
  @Max(4, {
    message: 'Por ahora una clase espejo admite como máximo cuatro docentes',
  })
  docentesMaximo?: number;

  @ValidateNested({ each: true })
  @Type(() => SesionBorradorDto)
  sesiones!: SesionBorradorDto[];
}

/** Crear un borrador de clase. Las sesiones se validan en el servicio. */
export class CrearClaseSolitariaDto extends DatosClaseSolitariaDto {}

/**
 * Editar un borrador. Todo es opcional menos lo que el servicio exige según el
 * estado: solo se puede editar mientras la clase no esté formada.
 */
export class ActualizarClaseSolitariaDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(TITULO_MAXIMO)
  titulo?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  materia?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(OBJETIVO_MAXIMO)
  objetivo?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  pais?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  nivelEducativo?: string;

  @IsOptional()
  @IsDateString()
  fechaInicio?: string;

  @IsOptional()
  @IsDateString()
  fechaFin?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  enlaceVirtual?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  requisitos?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  alumnosAproximados?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  zonaHoraria?: string;

  /**
   * Cambiar el cupo (fase 4). Solo se admite mientras no haya aceptado nadie:
   * una vez que un docente entró, el cupo no se toca.
   */
  @IsOptional()
  @IsInt()
  @Min(2, { message: 'Una clase espejo tiene al menos dos docentes' })
  @Max(4, {
    message: 'Por ahora una clase espejo admite como máximo cuatro docentes',
  })
  docentesMaximo?: number;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => SesionBorradorDto)
  sesiones?: SesionBorradorDto[];
}
