import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  AMBITOS_ASISTENTE,
  CATALOGO_REGLAS,
  type AmbitoAsistente,
} from './catalogo-reglas';
import {
  evaluarReglasPlanificacion,
  evaluarReglasPostulacion,
  evaluarReglasPublicacion,
  evaluarReglasSolicitud,
  type ContextoAsistentePlanificacion,
  type ContextoAsistentePostulacion,
  type ContextoAsistentePublicacion,
  type ContextoAsistenteSolicitud,
  type SugerenciaAsistente,
} from './reglas.logic';
import {
  responderEntrevistaSolicitud,
  type ContextoEntrevistaSolicitud,
  type RespuestaEntrevista,
} from './entrevista.logic';

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor : '';
}

function numero(valor: unknown, porDefecto = 0): number {
  return typeof valor === 'number' && Number.isFinite(valor)
    ? valor
    : porDefecto;
}

function booleano(valor: unknown): boolean {
  return valor === true;
}

function objetos(valor: unknown): Record<string, unknown>[] {
  return Array.isArray(valor)
    ? valor.filter(
        (item): item is Record<string, unknown> =>
          !!item && typeof item === 'object',
      )
    : [];
}

function codigoBase(codigo: string): string {
  // Solo las reglas por sesión llevan un número de sesión al final
  // (PUB-SESION-04-1). Los códigos normales como SOL-ORIGEN-02 terminan en
  // número y no deben recortarse.
  const coincidencia = codigo.match(/^(PUB-(?:SESION-0[234]|ENLACE-01))-\d+$/);
  return coincidencia ? coincidencia[1] : codigo;
}

@Injectable()
export class AsistenteReglasService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    await this.asegurarCatalogo();
  }

  /** Crea las reglas que falten sin pisar los cambios de activo/orden. */
  async asegurarCatalogo(): Promise<void> {
    const existentes = await this.prisma.reglaAsistente.count();
    if (existentes >= CATALOGO_REGLAS.length) return;
    await this.prisma.reglaAsistente.createMany({
      data: CATALOGO_REGLAS,
      skipDuplicates: true,
    });
  }

  async evaluar(
    ambito: AmbitoAsistente,
    contexto: Record<string, unknown>,
  ): Promise<{ ambito: AmbitoAsistente; sugerencias: SugerenciaAsistente[] }> {
    if (!AMBITOS_ASISTENTE.includes(ambito)) {
      throw new BadRequestException('Ámbito del asistente inválido.');
    }
    if (!contexto || typeof contexto !== 'object' || Array.isArray(contexto)) {
      throw new BadRequestException('El contexto del asistente no es válido.');
    }

    await this.asegurarCatalogo();
    const sugerencias = this.ejecutar(ambito, contexto);
    const reglas = await this.prisma.reglaAsistente.findMany({
      where: { ambito },
      select: { codigo: true, activo: true, orden: true },
    });
    const porCodigo = new Map(reglas.map((regla) => [regla.codigo, regla]));

    return {
      ambito,
      sugerencias: sugerencias
        .filter(
          (sugerencia) =>
            porCodigo.get(codigoBase(sugerencia.codigo))?.activo !== false,
        )
        .sort((a, b) => {
          const ordenA =
            porCodigo.get(codigoBase(a.codigo))?.orden ??
            Number.MAX_SAFE_INTEGER;
          const ordenB =
            porCodigo.get(codigoBase(b.codigo))?.orden ??
            Number.MAX_SAFE_INTEGER;
          return ordenA - ordenB;
        }),
    };
  }

  entrevista(contexto: Record<string, unknown>): RespuestaEntrevista {
    if (!contexto || typeof contexto !== 'object' || Array.isArray(contexto)) {
      throw new BadRequestException('El contexto del asistente no es válido.');
    }
    return responderEntrevistaSolicitud(this.contextoEntrevista(contexto));
  }

  async listar() {
    await this.asegurarCatalogo();
    return this.prisma.reglaAsistente.findMany({
      orderBy: [{ ambito: 'asc' }, { orden: 'asc' }, { codigo: 'asc' }],
    });
  }

  async actualizar(
    codigo: string,
    cambios: { activo?: boolean; orden?: number },
  ) {
    await this.asegurarCatalogo();
    if (cambios.activo === undefined && cambios.orden === undefined) {
      throw new BadRequestException(
        'Indica qué cambio quieres aplicar a la regla.',
      );
    }
    if (cambios.activo !== undefined && typeof cambios.activo !== 'boolean') {
      throw new BadRequestException('El estado de la regla debe ser booleano.');
    }
    if (
      cambios.orden !== undefined &&
      (!Number.isInteger(cambios.orden) || cambios.orden < 0)
    ) {
      throw new BadRequestException(
        'El orden de la regla debe ser un entero positivo.',
      );
    }

    const existente = await this.prisma.reglaAsistente.findUnique({
      where: { codigo },
    });
    if (!existente) throw new NotFoundException('La regla no existe.');

    return this.prisma.reglaAsistente.update({
      where: { codigo },
      data: {
        ...(cambios.activo !== undefined ? { activo: cambios.activo } : {}),
        ...(cambios.orden !== undefined ? { orden: cambios.orden } : {}),
      },
    });
  }

  private ejecutar(
    ambito: AmbitoAsistente,
    contexto: Record<string, unknown>,
  ): SugerenciaAsistente[] {
    switch (ambito) {
      case 'SOLICITUD':
        return evaluarReglasSolicitud(this.contextoSolicitud(contexto));
      case 'PLANIFICACION':
        return evaluarReglasPlanificacion(this.contextoPlanificacion(contexto));
      case 'POSTULACION':
        return evaluarReglasPostulacion(this.contextoPostulacion(contexto));
      case 'PUBLICACION':
        return evaluarReglasPublicacion(this.contextoPublicacion(contexto));
    }
  }

  private contextoEntrevista(
    raw: Record<string, unknown>,
  ): ContextoEntrevistaSolicitud {
    const valoresRaw = objetos([raw['valores']])[0] ?? {};
    const id = (valor: unknown): number | null =>
      typeof valor === 'number' ? valor : null;
    return {
      asignaciones: objetos(raw['asignaciones']).map((item) => ({
        id: numero(item['id']),
        etiqueta: texto(item['etiqueta']),
        institucion: texto(item['institucion']),
        materia: texto(item['materia']),
      })),
      instituciones: objetos(raw['instituciones']).map((item) => ({
        id: numero(item['id']),
        etiqueta: texto(item['etiqueta']),
        tipo: texto(item['tipo']),
      })),
      docentesRed: objetos(raw['docentesRed']).map((item) => ({
        usuarioId: numero(item['usuarioId']),
        etiqueta: texto(item['etiqueta']),
      })),
      valores: {
        asignacionOrigenId: id(valoresRaw['asignacionOrigenId']),
        institucionDestinoId: id(valoresRaw['institucionDestinoId']),
        docenteDestinoUsuarioId: id(valoresRaw['docenteDestinoUsuarioId']),
        fechaPropuesta: texto(valoresRaw['fechaPropuesta']),
        titulo: texto(valoresRaw['titulo']),
        objetivo: texto(valoresRaw['objetivo']),
      },
      fechaHoy: texto(raw['fechaHoy']),
      fechaMinima: texto(raw['fechaMinima']),
      diasMinimos: numero(raw['diasMinimos'], 8),
    };
  }

  private contextoSolicitud(
    raw: Record<string, unknown>,
  ): ContextoAsistenteSolicitud {
    return {
      asignaciones: objetos(raw['asignaciones']).map((item) => ({
        id: numero(item['id']),
        institucion: texto(item['institucion']),
        materia: texto(item['materia']),
      })),
      origenSeleccionadoId:
        typeof raw['origenSeleccionadoId'] === 'number'
          ? raw['origenSeleccionadoId']
          : null,
      institucionDestinoId:
        typeof raw['institucionDestinoId'] === 'number'
          ? raw['institucionDestinoId']
          : null,
      destinoNombre: texto(raw['destinoNombre']),
      destinoEsComunidad: booleano(raw['destinoEsComunidad']),
      docenteDestinoSeleccionado: booleano(raw['docenteDestinoSeleccionado']),
      materiaDestinoSeleccionada: booleano(raw['materiaDestinoSeleccionada']),
      titulo: texto(raw['titulo']),
      objetivo: texto(raw['objetivo']),
      fechaPropuesta: texto(raw['fechaPropuesta']),
      fechaHoy: texto(raw['fechaHoy']),
      fechaMinima: texto(raw['fechaMinima']),
      diasMinimos: numero(raw['diasMinimos'], 8),
    };
  }

  private contextoPlanificacion(
    raw: Record<string, unknown>,
  ): ContextoAsistentePlanificacion {
    return {
      tituloClase: texto(raw['tituloClase']),
      objetivosAcordados: texto(raw['objetivosAcordados']),
      temasAcordados: texto(raw['temasAcordados']),
      metodologia: texto(raw['metodologia']),
      plataforma: texto(raw['plataforma']),
    };
  }

  private contextoPostulacion(
    raw: Record<string, unknown>,
  ): ContextoAsistentePostulacion {
    const ids = Array.isArray(raw['afiliacionesIds'])
      ? raw['afiliacionesIds'].filter(
          (id): id is number => typeof id === 'number',
        )
      : [];
    return {
      tituloPublicacion: texto(raw['tituloPublicacion']),
      mensaje: texto(raw['mensaje']),
      afiliacionesIds: ids,
      afiliacionSeleccionadaId:
        typeof raw['afiliacionSeleccionadaId'] === 'number'
          ? raw['afiliacionSeleccionadaId']
          : null,
      mensajeMinimo: numero(raw['mensajeMinimo'], 40),
      mensajeMaximo: numero(raw['mensajeMaximo'], 1000),
    };
  }

  private contextoPublicacion(
    raw: Record<string, unknown>,
  ): ContextoAsistentePublicacion {
    return {
      afiliaciones: objetos(raw['afiliaciones']).map((item) => ({
        id: numero(item['id']),
        nombre: texto(item['nombre']),
      })),
      afiliacionSeleccionadaId:
        typeof raw['afiliacionSeleccionadaId'] === 'number'
          ? raw['afiliacionSeleccionadaId']
          : null,
      titulo: texto(raw['titulo']),
      materia: texto(raw['materia']),
      nivelEducativo: texto(raw['nivelEducativo']),
      objetivo: texto(raw['objetivo']),
      fechaInicio: texto(raw['fechaInicio']),
      fechaFin: texto(raw['fechaFin']),
      fechaHoy: texto(raw['fechaHoy']),
      sesiones: objetos(raw['sesiones']).map((item) => ({
        titulo: texto(item['titulo']),
        fecha: texto(item['fecha']),
        enlaceVirtual: texto(item['enlaceVirtual']),
      })),
    };
  }
}
