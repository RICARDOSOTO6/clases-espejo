import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../api-url';

/** Estados de una solicitud directa de colaboración (fase 5). */
export type EstadoSolicitudColaboracion =
  | 'BORRADOR'
  | 'ENVIADA'
  | 'EN_REVISION'
  | 'ASIGNADA'
  | 'ACEPTADA'
  | 'CLASE_CREADA'
  | 'RECHAZADA'
  | 'RETIRADA'
  | 'VENCIDA';

/** Una solicitud tal como la devuelve la API. Nunca trae datos de contacto. */
export interface SolicitudColaboracion {
  id: number;
  estado: EstadoSolicitudColaboracion;
  textoEstado: string;
  accionPendiente: string;
  destinoTipo: 'INSTITUCION' | 'DOCENTE';
  titulo: string;
  materia: string;
  nivelEducativo: string;
  objetivo: string;
  fechaInicio: string | null;
  fechaFin: string | null;
  mensaje: string;
  motivoRechazo: string;
  creadoEn: string;
  enviadaEn: string | null;
  resueltaEn: string | null;
  expiraEn: string | null;
  proyectoId: number | null;
  soyElSolicitante: boolean;
  destino: { tipo: string; nombre: string; institucion: string | null };
  solicitante: { nombre: string; institucion: string | null; pais: string };
  asignadaA: string | null;
  puedoResponder: boolean;
  puedoRetirar: boolean;
}

/** La bandeja completa con sus contadores. */
export interface BandejaSolicitudes {
  enviadas: SolicitudColaboracion[];
  recibidas: SolicitudColaboracion[];
  asignadas: SolicitudColaboracion[];
  contadores: {
    enviadasPendientes: number;
    recibidasPendientes: number;
    asignadasPorConfirmar: number;
  };
}

/** Datos para crear una solicitud directa. */
export interface NuevaSolicitud {
  destinoTipo: 'INSTITUCION' | 'DOCENTE';
  institucionDestinoId?: number;
  docenteDestinoUsuarioId?: number;
  /** Afiliación con la que se envía. Obligatoria en la práctica si hay varias. */
  docenteInstitucionOrigenId?: number;
  titulo: string;
  materia: string;
  nivelEducativo: string;
  objetivo: string;
  fechaInicio?: string;
  fechaFin?: string;
  mensaje: string;
}

/**
 * **Aviso de solo lectura** para una institución (fase 6.4): una solicitud
 * dirigida a uno de sus docentes. La institución queda informada y nada más.
 */
export interface AvisoSolicitudDirecta {
  id: number;
  estado: string;
  titulo: string;
  materia: string;
  nivelEducativo: string;
  creadoEn: string;
  expiraEn: string | null;
  institucionNotificadaEn: string | null;
  solicitante: { nombre: string };
  docente: { usuarioId: number | null; nombre: string };
}

/**
 * Solicitudes directas de colaboración (fase 5).
 *
 * El canal directo: pedirle una clase a una institución (que asigna a un docente
 * y ese docente confirma) o a un docente concreto. No sustituye a «Buscar par».
 */
@Injectable({ providedIn: 'root' })
export class SolicitudesColaboracionService {
  private readonly http = inject(HttpClient);

  bandeja(): Observable<BandejaSolicitudes> {
    return this.http.get<BandejaSolicitudes>(`${API_URL}/solicitudes-colaboracion`);
  }

  crear(dto: NuevaSolicitud): Observable<SolicitudColaboracion> {
    return this.http.post<SolicitudColaboracion>(`${API_URL}/solicitudes-colaboracion`, dto);
  }

  retirar(id: number): Observable<{ mensaje: string }> {
    return this.http.post<{ mensaje: string }>(
      `${API_URL}/solicitudes-colaboracion/${id}/retirar`,
      {},
    );
  }

  aceptar(
    id: number,
    docenteInstitucionId?: number,
  ): Observable<{
    proyectoId: number;
    mensaje: string;
  }> {
    return this.http.post<{ proyectoId: number; mensaje: string }>(
      `${API_URL}/solicitudes-colaboracion/${id}/aceptar`,
      docenteInstitucionId != null ? { docenteInstitucionId } : {},
    );
  }

  confirmar(id: number): Observable<{
    proyectoId: number;
    mensaje: string;
  }> {
    return this.http.post<{ proyectoId: number; mensaje: string }>(
      `${API_URL}/solicitudes-colaboracion/${id}/confirmar`,
      {},
    );
  }

  rechazar(id: number, motivo = ''): Observable<{ mensaje: string }> {
    return this.http.post<{ mensaje: string }>(
      `${API_URL}/solicitudes-colaboracion/${id}/rechazar`,
      { motivo },
    );
  }

  /** Bandeja de una institución (agente o secretaría). */
  bandejaDeLaInstitucion(institucionId: number): Observable<SolicitudColaboracion[]> {
    return this.http.get<SolicitudColaboracion[]>(
      `${API_URL}/instituciones/${institucionId}/solicitudes`,
    );
  }

  /**
   * **Solo lectura** (fase 6.4): las solicitudes dirigidas a los docentes de la
   * institución. No hay ninguna operación para aprobarlas o rechazarlas.
   */
  directasDeLaInstitucion(institucionId: number): Observable<AvisoSolicitudDirecta[]> {
    return this.http.get<AvisoSolicitudDirecta[]>(
      `${API_URL}/instituciones/${institucionId}/solicitudes/directas`,
    );
  }

  asignar(
    institucionId: number,
    solicitudId: number,
    docenteUsuarioId: number,
  ): Observable<{ mensaje: string }> {
    return this.http.post<{ mensaje: string }>(
      `${API_URL}/instituciones/${institucionId}/solicitudes/${solicitudId}/asignar`,
      { docenteUsuarioId },
    );
  }
}
