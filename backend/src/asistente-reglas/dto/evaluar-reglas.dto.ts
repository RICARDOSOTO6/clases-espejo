import { IsIn, IsObject } from 'class-validator';
import { AMBITOS_ASISTENTE, type AmbitoAsistente } from '../catalogo-reglas';

export class EvaluarReglasDto {
  @IsIn(AMBITOS_ASISTENTE)
  ambito!: AmbitoAsistente;

  @IsObject()
  contexto!: Record<string, unknown>;
}
