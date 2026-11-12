import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { join } from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { nombreCompleto } from '../common/nombre-completo';
import { borrarImagen, tipoDocumentoReal } from '../common/imagenes';
import { AnuncioPublico, aAnuncioPublico } from './anuncio-vista';
import {
  ETIQUETA_ESTADO_ANUNCIO,
  EstadoVisible,
  estadoEfectivo,
} from './estados-anuncio';
import { ActualizarAnuncioDto, CrearAnuncioDto } from './dto/anuncio.dto';

/** Carpeta de las imágenes de anuncio (dentro de `uploads`). */
export const IMAGENES_ANUNCIO_DIR = join(process.cwd(), 'uploads', 'anuncios');

/** Prefijo público con el que se sirven esas imágenes (ver `main.ts`). */
export const RUTA_IMAGENES_ANUNCIO = '/anuncios-imagenes/';

/** Un anuncio en el panel: lo público más la letra pequeña de la gestión. */
export interface AnuncioAdmin extends AnuncioPublico {
  creadoEn: Date;
  actualizadoEn: Date;
  publicadoEn: Date | null;
  pausadoEn: Date | null;
  archivadoEn: Date | null;
  /** Quién lo creó y quién hizo el último cambio (nombre, nunca el correo). */
  creadoPor: string;
  actualizadoPor: string | null;
  publicadoPor: string | null;
  pausadoPor: string | null;
  archivadoPor: string | null;
}

/** Lo que devuelve el listado del panel. */
export interface ListadoAnuncios {
  anuncios: AnuncioAdmin[];
  /** Cuántos hay en cada estado (el vencido ya calculado). */
  resumen: Record<EstadoVisible, number>;
}

/** Orden del panel: lo que está en juego primero, el historial al final. */
const ORDEN_ESTADO: Record<EstadoVisible, number> = {
  PUBLICADO: 0,
  BORRADOR: 1,
  PAUSADO: 2,
  VENCIDO: 3,
  ARCHIVADO: 4,
};

/** La fila tal como la devuelve Prisma. */
interface FilaAnuncioCompleta {
  id: number;
  titulo: string;
  resumen: string;
  contenido: string;
  imagenUrl: string;
  imagenAlt: string;
  enlaceUrl: string;
  prioridad: string;
  estado: string;
  iniciaEn: Date;
  terminaEn: Date;
  publicadoEn: Date | null;
  pausadoEn: Date | null;
  archivadoEn: Date | null;
  creadoPorUsuarioId: number;
  publicadoPorUsuarioId: number | null;
  pausadoPorUsuarioId: number | null;
  archivadoPorUsuarioId: number | null;
  actualizadoPorId: number | null;
  creadoEn: Date;
  actualizadoEn: Date;
}

/**
 * Administración del tablón de anuncios (fase 3).
 *
 * Aquí vive todo lo que la CACE puede hacer con un anuncio: crearlo como
 * borrador, editarlo, publicarlo, pausarlo y archivarlo. **No hay borrado**: un
 * anuncio publicado se archiva, y lo archivado (como lo vencido) se queda en el
 * historial del panel. Es la misma idea que los premios y las instituciones con
 * historia: lo que la CACE publicó no desaparece de un clic.
 *
 * Las transiciones son las de la guía, y el estado **no** se puede fijar desde
 * el cuerpo de la petición: solo cambia por `publicar`, `pausar` o `archivar`.
 * `VENCIDO` no se guarda nunca; se calcula al leer.
 */
@Injectable()
export class AnunciosCaceService {
  constructor(private readonly prisma: PrismaService) {}

  // --- Lectura del panel ---

  /** Todo, con los anuncios en gestión primero y el historial después. */
  async listar(): Promise<ListadoAnuncios> {
    const ahora = new Date();
    const filas = await this.prisma.anuncioCace.findMany({
      orderBy: { creadoEn: 'desc' },
    });
    const nombres = await this.nombresDe(filas);
    const anuncios = filas
      .map((fila) => this.aAdmin(fila, nombres, ahora))
      .sort((a, b) => {
        const porEstado = ORDEN_ESTADO[a.estado] - ORDEN_ESTADO[b.estado];
        if (porEstado !== 0) return porEstado;
        // Dentro del mismo estado, lo que se movió hace poco va primero.
        return b.actualizadoEn.getTime() - a.actualizadoEn.getTime();
      });

    const resumen: Record<EstadoVisible, number> = {
      BORRADOR: 0,
      PUBLICADO: 0,
      PAUSADO: 0,
      VENCIDO: 0,
      ARCHIVADO: 0,
    };
    for (const anuncio of anuncios) resumen[anuncio.estado] += 1;

    return { anuncios, resumen };
  }

  /** Un anuncio para previsualizarlo o editarlo, en cualquier estado. */
  async detalle(id: number): Promise<AnuncioAdmin> {
    const fila = await this.exigirAnuncio(id);
    const nombres = await this.nombresDe([fila]);
    return this.aAdmin(fila, nombres);
  }

  // --- Escritura ---

  /**
   * Crea el anuncio **siempre como borrador**, aunque el cuerpo traiga otra
   * cosa: publicar es una decisión aparte, con su ruta y su fecha.
   */
  async crear(usuarioId: number, dto: CrearAnuncioDto): Promise<AnuncioAdmin> {
    const iniciaEn = new Date(dto.iniciaEn);
    const terminaEn = new Date(dto.terminaEn);
    this.comprobarVentana(iniciaEn, terminaEn);

    const fila = await this.prisma.anuncioCace.create({
      data: {
        titulo: dto.titulo.trim(),
        resumen: dto.resumen.trim(),
        contenido: (dto.contenido ?? '').trim(),
        imagenUrl: dto.imagenUrl,
        imagenAlt: dto.imagenAlt.trim(),
        enlaceUrl: (dto.enlaceUrl ?? '').trim(),
        prioridad: dto.prioridad,
        estado: 'BORRADOR',
        iniciaEn,
        terminaEn,
        creadoPorUsuarioId: usuarioId,
      },
    });
    const nombres = await this.nombresDe([fila]);
    return this.aAdmin(fila, nombres);
  }

  /**
   * Edita un anuncio. No toca el estado (para eso están `publicar`, `pausar` y
   * `archivar`) ni deja editar uno archivado: lo archivado es historial.
   *
   * Si cambia la imagen, la anterior se borra del disco **solo si ya no la usa
   * ningún otro anuncio**, para no romper un historial que la esté enseñando.
   */
  async actualizar(
    usuarioId: number,
    id: number,
    dto: ActualizarAnuncioDto,
  ): Promise<AnuncioAdmin> {
    const actual = await this.exigirAnuncio(id);
    if (actual.estado === 'ARCHIVADO') {
      throw new BadRequestException(
        'Un anuncio archivado no se edita: forma parte del historial',
      );
    }

    const iniciaEn = dto.iniciaEn ? new Date(dto.iniciaEn) : actual.iniciaEn;
    const terminaEn = dto.terminaEn
      ? new Date(dto.terminaEn)
      : actual.terminaEn;
    this.comprobarVentana(iniciaEn, terminaEn);

    const fila = await this.prisma.anuncioCace.update({
      where: { id },
      data: {
        ...(dto.titulo !== undefined ? { titulo: dto.titulo.trim() } : {}),
        ...(dto.resumen !== undefined ? { resumen: dto.resumen.trim() } : {}),
        ...(dto.contenido !== undefined
          ? { contenido: dto.contenido.trim() }
          : {}),
        ...(dto.imagenUrl !== undefined ? { imagenUrl: dto.imagenUrl } : {}),
        ...(dto.imagenAlt !== undefined
          ? { imagenAlt: dto.imagenAlt.trim() }
          : {}),
        ...(dto.enlaceUrl !== undefined
          ? { enlaceUrl: dto.enlaceUrl.trim() }
          : {}),
        ...(dto.prioridad !== undefined ? { prioridad: dto.prioridad } : {}),
        iniciaEn,
        terminaEn,
        actualizadoPorId: usuarioId,
      },
    });

    if (dto.imagenUrl !== undefined && dto.imagenUrl !== actual.imagenUrl) {
      await this.borrarImagenSiNadieLaUsa(actual.imagenUrl);
    }

    const nombres = await this.nombresDe([fila]);
    return this.aAdmin(fila, nombres);
  }

  /**
   * Publica (o vuelve a publicar, si estaba pausado). Se niega si la fecha de
   * fin ya pasó: un anuncio que nace vencido no se enseña y solo confunde.
   */
  async publicar(usuarioId: number, id: number): Promise<AnuncioAdmin> {
    const actual = await this.exigirAnuncio(id);
    if (actual.estado === 'ARCHIVADO') {
      throw new BadRequestException(
        'Un anuncio archivado no se vuelve a publicar: crea uno nuevo',
      );
    }
    if (actual.estado === 'PUBLICADO') {
      throw new BadRequestException('El anuncio ya está publicado');
    }
    const ahora = new Date();
    if (actual.terminaEn <= ahora) {
      throw new BadRequestException(
        'La fecha de fin ya pasó: cambia la vigencia antes de publicarlo',
      );
    }

    const fila = await this.prisma.anuncioCace.update({
      where: { id },
      data: {
        estado: 'PUBLICADO',
        publicadoEn: ahora,
        publicadoPorUsuarioId: usuarioId,
        // Al republicar, la pausa deja de tener sentido.
        pausadoEn: null,
        pausadoPorUsuarioId: null,
        actualizadoPorId: usuarioId,
      },
    });
    const nombres = await this.nombresDe([fila]);
    return this.aAdmin(fila, nombres);
  }

  /** Pausa un anuncio publicado: deja de verse aunque esté en fechas. */
  async pausar(usuarioId: number, id: number): Promise<AnuncioAdmin> {
    const actual = await this.exigirAnuncio(id);
    if (actual.estado !== 'PUBLICADO') {
      throw new BadRequestException(
        `Solo se pausa un anuncio publicado (este está «${ETIQUETA_ESTADO_ANUNCIO[
          estadoEfectivo(actual)
        ].toLowerCase()}»)`,
      );
    }

    const fila = await this.prisma.anuncioCace.update({
      where: { id },
      data: {
        estado: 'PAUSADO',
        pausadoEn: new Date(),
        pausadoPorUsuarioId: usuarioId,
        actualizadoPorId: usuarioId,
      },
    });
    const nombres = await this.nombresDe([fila]);
    return this.aAdmin(fila, nombres);
  }

  /**
   * Archiva: lo retira del tablero y lo deja en el historial. No borra nada, ni
   * la fila ni la imagen (el historial sigue enseñando el anuncio como fue).
   */
  async archivar(usuarioId: number, id: number): Promise<AnuncioAdmin> {
    const actual = await this.exigirAnuncio(id);
    if (actual.estado === 'ARCHIVADO') {
      throw new BadRequestException('El anuncio ya está archivado');
    }

    const fila = await this.prisma.anuncioCace.update({
      where: { id },
      data: {
        estado: 'ARCHIVADO',
        archivadoEn: new Date(),
        archivadoPorUsuarioId: usuarioId,
        actualizadoPorId: usuarioId,
      },
    });
    const nombres = await this.nombresDe([fila]);
    return this.aAdmin(fila, nombres);
  }

  // --- Imagen ---

  /**
   * Guarda la imagen recién subida y devuelve su ruta. El tipo se comprueba por
   * el **contenido** del archivo, no por su extensión: multer solo mira cómo se
   * llama, y renombrar un `.txt` a `.png` es trivial. Si no es una imagen de
   * verdad, se borra lo que se escribió y no se devuelve nada.
   *
   * La ruta se devuelve suelta porque el anuncio aún no existe: primero se sube
   * la imagen, y al guardar se manda en `imagenUrl`.
   */
  guardarImagen(archivo: { filename: string }): { imagenUrl: string } {
    const ruta = join(IMAGENES_ANUNCIO_DIR, archivo.filename);
    const tipo = tipoDocumentoReal(ruta);
    if (!tipo || tipo === 'application/pdf') {
      borrarImagen(IMAGENES_ANUNCIO_DIR, archivo.filename);
      throw new BadRequestException(
        'La imagen no es un PNG, JPG o WEBP de verdad: revisa el archivo',
      );
    }
    return { imagenUrl: `${RUTA_IMAGENES_ANUNCIO}${archivo.filename}` };
  }
  // --- Apoyo ---

  /** El anuncio, o 404. */
  private async exigirAnuncio(id: number): Promise<FilaAnuncioCompleta> {
    const fila = await this.prisma.anuncioCace.findUnique({ where: { id } });
    if (!fila) {
      throw new NotFoundException('El anuncio no existe');
    }
    return fila;
  }

  /** El fin tiene que ser posterior al inicio: si no, no hay vigencia. */
  private comprobarVentana(iniciaEn: Date, terminaEn: Date): void {
    if (Number.isNaN(iniciaEn.getTime()) || Number.isNaN(terminaEn.getTime())) {
      throw new BadRequestException('Las fechas del anuncio no son válidas');
    }
    if (terminaEn <= iniciaEn) {
      throw new BadRequestException(
        'La fecha de fin tiene que ser posterior a la de inicio',
      );
    }
  }

  /**
   * Borra un archivo de imagen que ya no usa nadie. Se comprueba antes porque
   * dos anuncios pueden compartir la misma imagen (un borrador copiado, por
   * ejemplo) y borrarla dejaría al otro con una imagen rota en el historial.
   */
  private async borrarImagenSiNadieLaUsa(url: string): Promise<void> {
    const usos = await this.prisma.anuncioCace.count({
      where: { imagenUrl: url },
    });
    if (usos === 0) borrarImagen(IMAGENES_ANUNCIO_DIR, url);
  }

  /** Nombres de quienes participaron en estas filas, por id (sin correos). */
  private async nombresDe(
    filas: { creadoPorUsuarioId: number }[],
  ): Promise<Map<number, string>> {
    const ids = new Set<number>();
    for (const fila of filas) ids.add(fila.creadoPorUsuarioId);
    // Los demás identificadores (publicó, pausó, archivó, editó) se guardan en
    // la misma fila; se piden todos juntos para una sola consulta.
    const completas = filas as Partial<FilaAnuncioCompleta>[];
    for (const fila of completas) {
      for (const id of [
        fila.publicadoPorUsuarioId,
        fila.pausadoPorUsuarioId,
        fila.archivadoPorUsuarioId,
        fila.actualizadoPorId,
      ]) {
        if (typeof id === 'number') ids.add(id);
      }
    }
    if (ids.size === 0) return new Map();

    const usuarios = await this.prisma.usuario.findMany({
      where: { id: { in: [...ids] } },
      select: {
        id: true,
        nombres: true,
        apellidoPaterno: true,
        apellidoMaterno: true,
      },
    });
    return new Map(
      usuarios.map((usuario) => [usuario.id, nombreCompleto(usuario)]),
    );
  }

  /** La fila en la forma que espera el panel. */
  private aAdmin(
    fila: FilaAnuncioCompleta,
    nombres: Map<number, string>,
    ahora?: Date,
  ): AnuncioAdmin {
    const nombre = (id: number | null): string | null =>
      id === null ? null : (nombres.get(id) ?? null);

    return {
      ...aAnuncioPublico(fila, ahora),
      creadoEn: fila.creadoEn,
      actualizadoEn: fila.actualizadoEn,
      publicadoEn: fila.publicadoEn,
      pausadoEn: fila.pausadoEn,
      archivadoEn: fila.archivadoEn,
      creadoPor: nombre(fila.creadoPorUsuarioId) ?? '',
      actualizadoPor: nombre(fila.actualizadoPorId),
      publicadoPor: nombre(fila.publicadoPorUsuarioId),
      pausadoPor: nombre(fila.pausadoPorUsuarioId),
      archivadoPor: nombre(fila.archivadoPorUsuarioId),
    };
  }
}
