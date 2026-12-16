import { IsIn, IsObject } from 'class-validator';

export class EntrevistaReglasDto {
  @IsIn(['SOLICITUD'])
  ambito!: 'SOLICITUD';

  @IsObject()
  contexto!: Record<string, unknown>;
}
