import { Module } from '@nestjs/common';
import { AnunciosController } from './anuncios.controller';
import { AnunciosService } from './anuncios.service';
import { AnunciosCaceController } from './anuncios-cace.controller';
import { AnunciosCaceService } from './anuncios-cace.service';

/**
 * Tablón de anuncios de la CACE (fase 3).
 *
 * Dos puertas, un solo dominio: `/anuncios` es la lectura para toda la
 * comunidad **con sesión**, y `/cace/anuncios` es la administración de la
 * presidencia y la secretaría de la CACE. Son dominios distintos de las clases
 * y las convocatorias (fase 2), así que este módulo no toca nada de aquellos.
 *
 * `PrismaModule` es global: no hay que importarlo.
 */
@Module({
  controllers: [AnunciosController, AnunciosCaceController],
  providers: [AnunciosService, AnunciosCaceService],
})
export class AnunciosModule {}
