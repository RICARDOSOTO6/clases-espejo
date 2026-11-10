import {
  Equals,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  MinLength,
} from 'class-validator';
import { EsTextoValido } from '../../common/validators/es-texto-valido';
import { PASSWORD_MINIMO } from '../../common/politica-password';
import { PRESENTACION_MAXIMA } from '../../common/docente-solitario';

/**
 * Alta pública del **docente sin institución**.
 *
 * No pide documento a propósito: el campo `dni` del modelo es obligatorio y
 * único, así que el servidor genera un identificador interno con prefijo
 * `SOLO-` y lo marca como tal. Tampoco pide datos de institución: la institución
 * técnica temporal la crea el servidor y no se le muestra a la persona.
 */
export class RegistroDocenteSolitarioDto {
  @IsString()
  @IsNotEmpty()
  @EsTextoValido()
  nombres!: string;

  @IsString()
  @IsNotEmpty()
  @EsTextoValido()
  apellidoPaterno!: string;

  @IsString()
  @IsNotEmpty()
  @EsTextoValido()
  apellidoMaterno!: string;

  @IsEmail({}, { message: 'Escribe un correo válido' })
  correo!: string;

  @IsString()
  @IsNotEmpty()
  pais!: string;

  /** Código ISO de dos letras; lo usa la bandera del certificado. */
  @IsString()
  @Length(2, 2, {
    message: 'El código del país son dos letras (por ejemplo MX)',
  })
  codigoPais!: string;

  @IsString()
  @IsNotEmpty()
  materiaPrincipal!: string;

  @IsString()
  @IsNotEmpty()
  gradoAcademico!: string;

  @IsString()
  @IsNotEmpty()
  especialidad!: string;

  @IsOptional()
  @IsString()
  @MaxLength(PRESENTACION_MAXIMA, {
    message: `La presentación no puede pasar de ${PRESENTACION_MAXIMA} caracteres`,
  })
  presentacion?: string;

  @IsString()
  @MinLength(PASSWORD_MINIMO, {
    message: `La contraseña debe tener al menos ${PASSWORD_MINIMO} caracteres`,
  })
  password!: string;

  /** Sin aceptar el aviso no se crea la cuenta. */
  @Equals(true, {
    message: 'Debes aceptar el aviso de privacidad y los términos',
  })
  aceptaAviso!: boolean;
}
