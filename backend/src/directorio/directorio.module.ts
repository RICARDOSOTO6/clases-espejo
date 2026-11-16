import { Module } from '@nestjs/common';
import { DirectorioService } from './directorio.service';
import { DocentesController } from './docentes.controller';

/** Directorio de docentes (fase 6.3): elegir destinatario sin saber un id. */
@Module({
  controllers: [DocentesController],
  providers: [DirectorioService],
  exports: [DirectorioService],
})
export class DirectorioModule {}
