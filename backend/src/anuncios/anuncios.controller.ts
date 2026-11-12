import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AnunciosService } from './anuncios.service';

/**
 * Tablón de anuncios para la comunidad (fase 3).
 *
 * **Cualquier usuario autenticado** lee los anuncios: docente, agente,
 * secretaría de institución, presidencia y secretaría de la CACE. No hay rutas
 * públicas sin sesión, y escribir es otra ruta y otro permiso
 * (`/cace/anuncios`, con la capacidad `publicarAnuncios`).
 *
 * Lo que no está vigente no sale por aquí: ni borradores, ni pausados, ni
 * vencidos. El 404 del detalle es deliberado: hacia fuera, ese anuncio no
 * existe.
 */
@Controller('anuncios')
@UseGuards(JwtAuthGuard)
export class AnunciosController {
  constructor(private readonly anuncios: AnunciosService) {}

  /** Anuncios vigentes, con la prioridad más alta primero. */
  @Get()
  vigentes() {
    return this.anuncios.vigentes();
  }

  /** Detalle de un anuncio vigente. */
  @Get(':id')
  detalle(@Param('id', ParseIntPipe) id: number) {
    return this.anuncios.detalle(id);
  }
}
