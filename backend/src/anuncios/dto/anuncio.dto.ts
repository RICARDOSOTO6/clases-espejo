import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { PRIORIDADES_ANUNCIO } from '../estados-anuncio';

/**
 * Anuncios del tablón de la CACE (fase 3).
 *
 * El `estado` **no viaja en el cuerpo**: lo controla la API (nace en `BORRADOR`
 * y cambia solo por `publicar`, `pausar` o `archivar`). Así no se puede crear un
 * anuncio ya publicado ni «desarchivar» editándolo.
 *
 * La imagen tampoco viaja aquí: se sube antes por
 * `POST /cace/anuncios/imagen` y lo que se guarda es su ruta, que este DTO
 * comprueba que sea una de nuestras (`/anuncios-imagenes/…`) para que nadie
 * apunte a un archivo de fuera de la carpeta de anuncios.
 */

/** Ruta interna de las imágenes de anuncio (la sirve `main.ts` en línea). */
const RUTA_IMAGEN =
  /^\/anuncios-imagenes\/[A-Za-z0-9._-]+\.(png|jpg|jpeg|webp)$/;

export class CrearAnuncioDto {
  @IsString()
  @MinLength(5, { message: 'El título necesita al menos 5 caracteres' })
  @MaxLength(120, { message: 'El título no puede pasar de 120 caracteres' })
  titulo!: string;

  @IsString()
  @MinLength(20, { message: 'El resumen necesita al menos 20 caracteres' })
  @MaxLength(240, { message: 'El resumen no puede pasar de 240 caracteres' })
  resumen!: string;

  /** Texto del anuncio: texto plano, sin HTML. */
  @IsOptional()
  @IsString()
  @MaxLength(5000, { message: 'El texto no puede pasar de 5000 caracteres' })
  @Matches(/^[^<>]*$/, {
    message: 'El texto del anuncio no admite HTML',
  })
  contenido?: string;

  @IsString()
  @Matches(RUTA_IMAGEN, {
    message: 'Sube la imagen del anuncio antes de guardarlo',
  })
  imagenUrl!: string;

  @IsString()
  @MinLength(5, { message: 'Describe la imagen para quien no puede verla' })
  @MaxLength(180, {
    message: 'El texto alternativo no puede pasar de 180 caracteres',
  })
  imagenAlt!: string;

  // Un enlace vacío es válido (significa «este anuncio no lleva a ninguna
  // parte»): por eso se valida la URL solo cuando viene algo escrito.
  @ValidateIf(
    (_, valor) => valor !== undefined && valor !== null && valor !== '',
  )
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'El enlace no puede pasar de 500 caracteres' })
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'El enlace tiene que empezar por http:// o https://' },
  )
  enlaceUrl?: string;

  @IsDateString({}, { message: 'Indica cuándo empieza el anuncio' })
  iniciaEn!: string;

  @IsDateString({}, { message: 'Indica cuándo termina el anuncio' })
  terminaEn!: string;

  @IsIn(PRIORIDADES_ANUNCIO, {
    message: 'La prioridad tiene que ser ALTA, MEDIA o BAJA',
  })
  prioridad!: (typeof PRIORIDADES_ANUNCIO)[number];
}

/**
 * Edición: los mismos campos, todos opcionales. Lo que no venga no se toca; lo
 * que llegue se valida igual que al crear.
 */
export class ActualizarAnuncioDto {
  @IsOptional()
  @IsString()
  @MinLength(5, { message: 'El título necesita al menos 5 caracteres' })
  @MaxLength(120, { message: 'El título no puede pasar de 120 caracteres' })
  titulo?: string;

  @IsOptional()
  @IsString()
  @MinLength(20, { message: 'El resumen necesita al menos 20 caracteres' })
  @MaxLength(240, { message: 'El resumen no puede pasar de 240 caracteres' })
  resumen?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000, { message: 'El texto no puede pasar de 5000 caracteres' })
  @Matches(/^[^<>]*$/, {
    message: 'El texto del anuncio no admite HTML',
  })
  contenido?: string;

  @IsOptional()
  @IsString()
  @Matches(RUTA_IMAGEN, {
    message: 'La imagen del anuncio no es válida',
  })
  imagenUrl?: string;

  @IsOptional()
  @IsString()
  @MinLength(5, { message: 'Describe la imagen para quien no puede verla' })
  @MaxLength(180, {
    message: 'El texto alternativo no puede pasar de 180 caracteres',
  })
  imagenAlt?: string;

  // Igual que al crear: un enlace vacío es válido y borra el destino.
  @ValidateIf(
    (_, valor) => valor !== undefined && valor !== null && valor !== '',
  )
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'El enlace no puede pasar de 500 caracteres' })
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'El enlace tiene que empezar por http:// o https://' },
  )
  enlaceUrl?: string;

  @IsOptional()
  @IsDateString({}, { message: 'La fecha de inicio no es válida' })
  iniciaEn?: string;

  @IsOptional()
  @IsDateString({}, { message: 'La fecha de fin no es válida' })
  terminaEn?: string;

  @IsOptional()
  @IsIn(PRIORIDADES_ANUNCIO, {
    message: 'La prioridad tiene que ser ALTA, MEDIA o BAJA',
  })
  prioridad?: (typeof PRIORIDADES_ANUNCIO)[number];
}
