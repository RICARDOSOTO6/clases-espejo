import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import {
  ESTADO_PROYECTO_INICIAL,
  ESTADO_SESION_INICIAL,
  ESTADO_SOLICITUD_APROBADA,
} from '../common/estados';
import {
  sesionesGuardadas,
  type SesionBorrador,
} from '../common/docente-solitario';
import {
  DocenteSolitarioService,
  type ContextoIndependiente,
} from './docente-solitario.service';

/** Plataforma del proyecto recién creado (se completa dentro de la clase). */
const PLATAFORMA_POR_DEFINIR = 'Por definir';
const ROL_ORIGEN = 'ORIGEN';
const ROL_DESTINO = 'DESTINO';

/**
 * Lo que comparten las dos vías de emparejamiento: la URL privada de la fase 1
 * y la postulación aceptada de «Buscar par» (fase 2).
 *
 * En los dos casos el resultado es **la misma clase de siempre**: una solicitud
 * ya aprobada (la ruta solitaria no ejecuta las aprobaciones de agente), el
 * proyecto, los dos docentes, los dos participantes aprobados y las sesiones.
 * Tenerlo en un solo sitio evita que las dos vías creen clases distintas.
 */
@Injectable()
export class ClaseFormalService {
  constructor(private readonly solitario: DocenteSolitarioService) {}

  /**
   * Crea la clase espejo formal con exactamente dos docentes dentro de la
   * transacción de quien llama (para que la aceptación sea atómica).
   *
   * Cada docente recibe su materia y su asignación en **su** institución: la
   * técnica temporal si no tiene institución real, o la suya si la tiene.
   */
  async crearClaseFormal(
    tx: Prisma.TransactionClient,
    entrada: {
      /** Quien creó la clase (publicador o creador del borrador). */
      creador: ContextoIndependiente;
      /** Quien se une (aceptó la invitación o su postulación fue aceptada). */
      invitado: ContextoIndependiente;
      materia: string;
      titulo: string;
      objetivo: string;
      fechaInicio: Date;
      fechaFin: Date;
      enlaceVirtual?: string;
      sesiones: SesionBorrador[];
    },
  ): Promise<{ solicitudId: number; proyectoId: number }> {
    const { creador, invitado } = entrada;

    if (creador.docenteId === invitado.docenteId) {
      throw new BadRequestException(
        'Una clase espejo necesita dos docentes distintos.',
      );
    }

    const origen = await this.solitario.materiaYAsignacion(
      tx,
      creador,
      entrada.materia,
    );
    const destino = await this.solitario.materiaYAsignacion(
      tx,
      invitado,
      entrada.materia,
    );

    const solicitud = await tx.solicitudClaseEspejo.create({
      data: {
        asignacionOrigenId: origen.asignacion.id,
        asignacionDestinoId: destino.asignacion.id,
        institucionDestinoId: invitado.institucionId,
        materiaDestinoId: destino.materia.id,
        titulo: entrada.titulo,
        objetivo: entrada.objetivo,
        fechaPropuesta: entrada.fechaInicio,
        // Las dos partes ya se entendieron (por la URL privada o por la
        // postulación aceptada): no pasa por las revisiones de agente.
        estado: ESTADO_SOLICITUD_APROBADA,
      },
    });

    const proyecto = await tx.proyectoClaseEspejo.create({
      data: {
        solicitudId: solicitud.id,
        estado: ESTADO_PROYECTO_INICIAL,
        fechaInicio: entrada.fechaInicio,
        fechaFin: entrada.fechaFin,
        plataforma: PLATAFORMA_POR_DEFINIR,
      },
    });

    await tx.proyectoDocente.createMany({
      data: [
        {
          proyectoId: proyecto.id,
          asignacionDocenteId: origen.asignacion.id,
          rol: ROL_ORIGEN,
        },
        {
          proyectoId: proyecto.id,
          asignacionDocenteId: destino.asignacion.id,
          rol: ROL_DESTINO,
        },
      ],
    });

    // Los participantes son la fuente de verdad para la lista de alumnos y para
    // los certificados: nacen aprobados, como en cualquier clase institucional.
    await tx.proyectoParticipante.createMany({
      data: [
        {
          proyectoId: proyecto.id,
          institucionId: creador.institucionId,
          docenteInstitucionId: creador.docenteInstitucionId,
          rol: ROL_ORIGEN,
          estado: 'APROBADA',
        },
        {
          proyectoId: proyecto.id,
          institucionId: invitado.institucionId,
          docenteInstitucionId: invitado.docenteInstitucionId,
          rol: ROL_DESTINO,
          estado: 'APROBADA',
        },
      ],
      skipDuplicates: true,
    });

    const sesiones = sesionesGuardadas(entrada.sesiones);
    if (sesiones.length > 0) {
      await tx.sesion.createMany({
        data: sesiones.map((sesion) => ({
          proyectoId: proyecto.id,
          titulo: sesion.titulo,
          fechaHora: new Date(sesion.fechaHora),
          duracionMinutos: sesion.duracionMinutos,
          enlaceVirtual: sesion.enlaceVirtual || (entrada.enlaceVirtual ?? ''),
          estado: ESTADO_SESION_INICIAL,
        })),
      });
    }

    return { solicitudId: solicitud.id, proyectoId: proyecto.id };
  }
}
