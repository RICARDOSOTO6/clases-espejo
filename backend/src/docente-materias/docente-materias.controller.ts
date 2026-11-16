import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { DocenteMateriasService } from './docente-materias.service';

/** Datos para crear una materia propia en el catálogo de la red. */
export class CrearMateriaPropiaDto {
  @IsString()
  @MinLength(3, { message: 'El nombre de la materia es demasiado corto' })
  @MaxLength(160)
  nombre!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  descripcion?: string;

  /** Confirma la creación aunque haya materias parecidas. */
  @IsOptional()
  @IsBoolean()
  confirmar?: boolean;
}

/**
 * Materias del docente de la Comunidad (fase 6.5).
 *
 * Autoservicio: el docente ve las suyas, busca en el catálogo de la red, crea la
 * que falta, se asigna una y se quita otra. Sin agente de por medio.
 */
@Controller('docente/materias')
@UseGuards(JwtAuthGuard)
export class DocenteMateriasController {
  constructor(private readonly service: DocenteMateriasService) {}

  @Get()
  mias(@CurrentUser('sub') usuarioId: number) {
    return this.service.misMaterias(usuarioId);
  }

  /** Catálogo de la red, con `asignada` para saber qué falta. */
  @Get('catalogo')
  catalogo(
    @CurrentUser('sub') usuarioId: number,
    @Query('texto') texto?: string,
  ) {
    return this.service.catalogo(usuarioId, texto);
  }

  @Post()
  crear(
    @CurrentUser('sub') usuarioId: number,
    @Body() dto: CrearMateriaPropiaDto,
  ) {
    return this.service.crear(usuarioId, dto);
  }

  @Post(':id/asignarme')
  asignarme(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.asignarme(usuarioId, id);
  }

  @Delete(':id/asignarme')
  quitarme(
    @CurrentUser('sub') usuarioId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.quitarme(usuarioId, id);
  }
}
