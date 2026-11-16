import {
  Controller,
  DefaultValuePipe,
  Get,
  ParseIntPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { DirectorioService } from './directorio.service';

/**
 * Directorio de docentes (fase 6.3).
 *
 * Es la lista desde la que se **elige el destinatario** de una solicitud
 * dirigida: el docente busca por nombre, materia o institución y elige, en vez de
 * escribir un número interno de usuario.
 *
 * Devuelve solo datos públicos; la afinidad es una etiqueta, nunca un filtro.
 */
@Controller('docentes')
@UseGuards(JwtAuthGuard)
export class DocentesController {
  constructor(private readonly directorio: DirectorioService) {}

  @Get('directorio')
  buscar(
    @CurrentUser('sub') usuarioId: number,
    @Query('texto') texto?: string,
    @Query('materia') materia?: string,
    @Query(
      'institucionId',
      new DefaultValuePipe(undefined),
      new ParseIntPipe({ optional: true }),
    )
    institucionId?: number,
    @Query('pagina', new DefaultValuePipe(1), ParseIntPipe) pagina?: number,
  ) {
    return this.directorio.buscar(usuarioId, {
      texto,
      materia,
      institucionId,
      pagina,
    });
  }
}
