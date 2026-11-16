import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateSolicitudDto {
  @IsInt()
  asignacionOrigenId!: number;

  @IsInt()
  institucionDestinoId!: number;

  @IsInt()
  @IsOptional()
  materiaDestinoId?: number | null;

  @IsString()
  @IsNotEmpty()
  titulo!: string;

  @IsString()
  @IsNotEmpty()
  objetivo!: string;

  @IsDateString()
  fechaPropuesta!: string;

  /**
   * Fase 7: cuando el destino es la red de la CACE no hay institución que asigne,
   * así que hay que decir a qué docente va. En una institución real se ignora: el
   * instituto elige a su docente.
   */
  @IsInt()
  @IsOptional()
  docenteDestinoUsuarioId?: number;
}
