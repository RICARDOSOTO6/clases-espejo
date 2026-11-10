import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';
import { EsTextoValido } from '../../common/validators/es-texto-valido';
import { PRESENTACION_MAXIMA } from '../../common/docente-solitario';

/**
 * Edición del perfil del docente sin institución.
 *
 * El correo **no** está aquí: se cambia con el flujo de confirmación que ya
 * existe (`PUT /auth/correo`), que manda el enlace a la dirección nueva. Tampoco
 * se pueden tocar el rol, la institución técnica, el estado de la cuenta ni los
 * certificados emitidos.
 */
export class ActualizarPerfilSolitarioDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @EsTextoValido()
  nombres?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @EsTextoValido()
  apellidoPaterno?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @EsTextoValido()
  apellidoMaterno?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  pais?: string;

  @IsOptional()
  @IsString()
  @Length(2, 2, {
    message: 'El código del país son dos letras (por ejemplo MX)',
  })
  codigoPais?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  materiaPrincipal?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  gradoAcademico?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  especialidad?: string;

  @IsOptional()
  @IsString()
  @MaxLength(PRESENTACION_MAXIMA, {
    message: `La presentación no puede pasar de ${PRESENTACION_MAXIMA} caracteres`,
  })
  presentacion?: string;
}
