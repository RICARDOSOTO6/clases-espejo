import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AnuncioPublico, aAnuncioPublico } from './anuncio-vista';
import { compararAnuncios } from './estados-anuncio';

/**
 * Lectura del tablón de anuncios para toda la comunidad (fase 3).
 *
 * Solo devuelve lo **vigente**: un anuncio publicado cuya ventana de fechas
 * contiene el momento de la petición. Ni borradores, ni pausados, ni vencidos,
 * ni archivados salen por aquí: los gestiona la CACE en su panel.
 *
 * No hay ruta pública sin sesión: los anuncios son para la comunidad dentro de
 * la aplicación, y el controlador exige estar autenticado. Aquí no se filtra
 * nada por institución ni por rol, porque el anuncio es global.
 */
@Injectable()
export class AnunciosService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Los anuncios vigentes, ordenados para el tablero: primero la prioridad más
   * alta y, a igual prioridad, el que vence antes. La banda del inicio se queda
   * con el primero de prioridad `ALTA` de esta misma lista.
   */
  async vigentes(): Promise<AnuncioPublico[]> {
    const ahora = new Date();
    const filas = await this.prisma.anuncioCace.findMany({
      where: {
        estado: 'PUBLICADO',
        iniciaEn: { lte: ahora },
        terminaEn: { gte: ahora },
      },
    });
    return filas
      .map((fila) => aAnuncioPublico(fila, ahora))
      .sort(compararAnuncios);
  }

  /**
   * Un anuncio vigente por su id. Si ya venció, está pausado o es un borrador,
   * responde 404: hacia fuera **no existe**, y decirlo de otra forma revelaría
   * lo que la CACE todavía no ha publicado.
   */
  async detalle(id: number): Promise<AnuncioPublico> {
    const ahora = new Date();
    const fila = await this.prisma.anuncioCace.findFirst({
      where: {
        id,
        estado: 'PUBLICADO',
        iniciaEn: { lte: ahora },
        terminaEn: { gte: ahora },
      },
    });
    if (!fila) {
      throw new NotFoundException('El anuncio no existe o ya no está vigente');
    }
    return aAnuncioPublico(fila, ahora);
  }
}
