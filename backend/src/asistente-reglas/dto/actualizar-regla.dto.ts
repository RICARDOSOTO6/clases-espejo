import { IsBoolean, IsInt, IsOptional, Min } from 'class-validator';

export class ActualizarReglaDto {
  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  orden?: number;
}
