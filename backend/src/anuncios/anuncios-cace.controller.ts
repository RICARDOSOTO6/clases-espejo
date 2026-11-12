import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CapacidadesGuard, Requiere } from '../auth/capacidades.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { opcionesImagen } from '../common/imagenes';
import {
  AnunciosCaceService,
  IMAGENES_ANUNCIO_DIR,
} from './anuncios-cace.service';
import { ActualizarAnuncioDto, CrearAnuncioDto } from './dto/anuncio.dto';

/**
 * El tablón visto desde la CACE (fase 3): crear, editar, publicar, pausar y
 * archivar.
 *
 * Todo el controlador pide la misma capacidad, `publicarAnuncios`, que es de la
 * presidencia y de la secretaría de la CACE. Quien no la tiene —un docente, un
 * agente, la secretaría de una institución— recibe **403** antes de llegar a
 * ninguna de estas rutas: la capacidad se comprueba en el guardia, no aquí
 * dentro.
 *
 * No hay `DELETE`: un anuncio publicado se archiva y se queda en el historial.
 */
@Controller('cace/anuncios')
@UseGuards(JwtAuthGuard, CapacidadesGuard)
@Requiere('publicarAnuncios')
export class AnunciosCaceController {
  constructor(private readonly anuncios: AnunciosCaceService) {}

  /** Todo, con el historial (vencidos y archivados) incluido. */
  @Get()
  listar() {
    return this.anuncios.listar();
  }

  /**
   * Imagen del anuncio. Va **antes** del detalle por id para que `imagen` no se
   * confunda con un id, y no pide cuerpo: solo el archivo (`imagen`), PNG, JPG o
   * WEBP de hasta 2 MB. Se sube primero y el anuncio se guarda después con la
   * ruta que devuelve esta llamada.
   */
  @Post('imagen')
  @UseInterceptors(
    FileInterceptor('imagen', opcionesImagen(IMAGENES_ANUNCIO_DIR, 'anuncio')),
  )
  subirImagen(@UploadedFile() archivo: any) {
    if (!archivo) {
      throw new BadRequestException(
        'Adjunta una imagen en el campo «imagen» (PNG, JPG o WEBP, hasta 2 MB)',
      );
    }
    return this.anuncios.guardarImagen(archivo);
  }

  /** Un anuncio en cualquier estado, para previsualizar o editar. */
  @Get(':id')
  detalle(@Param('id', ParseIntPipe) id: number) {
    return this.anuncios.detalle(id);
  }

  /** Crea el anuncio como borrador. */
  @Post()
  crear(@CurrentUser('sub') usuarioId: number, @Body() dto: CrearAnuncioDto) {
    return this.anuncios.crear(usuarioId, dto);
  }

  /** Edita los datos. El estado solo cambia con las rutas de abajo. */
  @Patch(':id')
  actualizar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ActualizarAnuncioDto,
  ) {
    return this.anuncios.actualizar(usuarioId, id, dto);
  }

  /** Publica (o vuelve a publicar) el anuncio. */
  @Post(':id/publicar')
  publicar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.anuncios.publicar(usuarioId, id);
  }

  /** Lo pausa: deja de verse aunque esté dentro de las fechas. */
  @Post(':id/pausar')
  pausar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.anuncios.pausar(usuarioId, id);
  }

  /** Lo archiva y lo deja en el historial. No borra nada. */
  @Post(':id/archivar')
  archivar(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.anuncios.archivar(usuarioId, id);
  }
}
