import { Module } from '@nestjs/common';
import { AsistenteReglasController } from './asistente-reglas.controller';
import { AsistenteReglasService } from './asistente-reglas.service';

@Module({
  controllers: [AsistenteReglasController],
  providers: [AsistenteReglasService],
  exports: [AsistenteReglasService],
})
export class AsistenteReglasModule {}
