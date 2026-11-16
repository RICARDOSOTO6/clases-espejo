import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  NOMBRE_COMUNIDAD,
  PAIS_COMUNIDAD,
  TIPO_COMUNIDAD,
  TIPO_INSTITUCION,
  esComunidad,
} from '../common/comunidad';

/** Lo que la aplicación necesita saber de la red para trabajar con ella. */
export interface Comunidad {
  id: number;
  nombre: string;
}

/**
 * **La Comunidad de Apoyo a Clases Espejo** como fila de `INSTITUCION`.
 *
 * La red existe una sola vez por base. La migración de la fase 6 la crea al
 * aplicarse, y este servicio la deja creada cuando falta —una base nueva, la de
 * pruebas o una restauración sin migraciones— sin que nadie tenga que sembrarla
 * a mano.
 *
 * Todo lo que necesita la red pasa por aquí: el alta de un docente sin
 * institución (que ya no crea una institución temporal), el catálogo de materias
 * y el panel único.
 */
@Injectable()
export class ComunidadService implements OnModuleInit {
  private readonly logger = new Logger(ComunidadService.name);
  private cache: Comunidad | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.asegurar();
    } catch (error) {
      this.logger.error(
        `No se pudo preparar la Comunidad de Apoyo a Clases Espejo: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  /**
   * Devuelve la fila de la red, creándola si falta. Es idempotente: se puede
   * llamar en cada arranque y en cada prueba sin duplicarla.
   */
  async asegurar(): Promise<Comunidad> {
    // La fila cacheada puede haber desaparecido: en las pruebas la base se vacía
    // entre un caso y otro, y una base restaurada también podría no tenerla. Se
    // comprueba que siga existiendo antes de devolverla.
    if (this.cache) {
      const sigue = await this.prisma.institucion.findUnique({
        where: { id: this.cache.id },
        select: { id: true },
      });
      if (sigue) return this.cache;
      this.cache = null;
    }

    const existente = await this.prisma.institucion.findFirst({
      where: { tipo: TIPO_COMUNIDAD },
      orderBy: { id: 'asc' },
      select: { id: true, nombre: true },
    });
    if (existente) {
      this.cache = existente;
      return existente;
    }

    const creada = await this.prisma.institucion.create({
      data: {
        nombre: NOMBRE_COMUNIDAD,
        // País interno que no se muestra y código vacío: la red no tiene bandera.
        pais: PAIS_COMUNIDAD,
        codigoPais: '',
        estado: '',
        ciudad: '',
        telefono: '',
        correoInstitucional: '',
        direccion: '',
        activa: true,
        registroCompleto: true,
        esTemporal: false,
        tipo: TIPO_COMUNIDAD,
        estadoCace: 'APROBADA',
        motivoCace: '',
      },
      select: { id: true, nombre: true },
    });
    this.logger.log(
      `Comunidad de Apoyo a Clases Espejo creada (id ${creada.id}).`,
    );
    this.cache = creada;
    return creada;
  }

  /** El id de la red, para las consultas que no necesitan el nombre. */
  async id(): Promise<number> {
    return (await this.asegurar()).id;
  }

  /** ¿Este id es la red? Sirve para rechazarla como destino institucional. */
  async esLaComunidad(institucionId: number): Promise<boolean> {
    const institucion = await this.prisma.institucion.findUnique({
      where: { id: institucionId },
      select: { tipo: true, esTemporal: true, nombre: true },
    });
    return esComunidad(institucion);
  }

  /** Olvida la fila cacheada (lo usan las pruebas que recrean la base). */
  olvidar(): void {
    this.cache = null;
  }

  /** El tipo con el que se crean las instituciones reales. */
  static get tipoInstitucionReal(): string {
    return TIPO_INSTITUCION;
  }
}
