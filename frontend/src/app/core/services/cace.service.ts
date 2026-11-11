import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  CacePublico,
  ConfiguracionCace,
  ConfiguracionCaceDto,
  PaisComunidad,
  PaisComunidadDto,
  Premio,
  PremioDto,
  PremiosCace,
} from '../models/cace-identidad.models';
import {
  AltaMiembroCace,
  CambiarPresidenteDto,
  CapacidadesCace,
  HistorialPresidenciaCace,
  MiembroCace,
  RespuestaCambioPresidencia,
  RespuestaSolicitudBorrado,
  SolicitudesBorradoCace,
} from '../models/cace-miembros.models';
import { API_URL } from '../api-url';

/** Agente de la institución: es a quien se le avisa de la decisión. */
interface AgenteContacto {
  nombre: string;
  correo: string;
  cargo: string;
}

/** Fila del panel de instituciones de la presidencia. */
export interface InstitucionCace {
  id: number;
  nombre: string;
  pais: string;
  /** Logo de la institución (`/logos/…`), si lo tiene. */
  logoUrl: string | null;
  /** PENDIENTE, APROBADA, RECHAZADA, VETADA o ARCHIVADA. */
  estadoCace: string;
  /** Institución técnica de un docente sin institución (no es un destino). */
  esTemporal: boolean;
  /** Motivo del rechazo o del veto (vacío si no lo hay). */
  motivoCace: string;
  /** Baja con historial: cuándo y por qué quedó inoperable. */
  archivadaEn: string | null;
  archivadaPorUsuarioId: number | null;
  motivoArchivo: string;
  revisadaEn: string | null;
  revisadaPor: string | null;
  agentes: AgenteContacto[];
  /**
   * Institución ya aprobada que se llama casi igual en el mismo país. Es solo un
   * aviso para que el presidente mire antes de decidir.
   */
  posibleDuplicadoDe: { id: number; nombre: string; pais: string } | null;
}

/** Resultado de aprobar, rechazar, vetar o reactivar. */
export interface DecisionCace {
  mensaje: string;
  id: number;
  nombre: string;
  estadoCace: string;
  motivoCace: string;
  revisadaEn: string | null;
  revisadaPor: string | null;
}

/**
 * Instituciones vistas desde la presidencia de la CACE. Va aparte de
 * `InstitucionesService`, que es el catálogo de agentes y docentes.
 *
 * Incluye también la identidad de la CACE (fase 3): los textos, el logo, el
 * tema, las banderas de la comunidad y los premios. Van en el mismo servicio
 * porque son el mismo panel y las mismas dos capacidades
 * (`personalizarCace` y `publicarPremios`).
 */
@Injectable({ providedIn: 'root' })
export class CaceService {
  private readonly http = inject(HttpClient);

  // --- Lectura pública (sin token) ---

  /**
   * Textos, logo, tema y banderas activas. La usa la portada del acceso, que
   * tiene que verse antes de que nadie inicie sesión.
   */
  obtenerPublico(): Observable<CacePublico> {
    return this.http.get<CacePublico>(`${API_URL}/cace/publico`);
  }

  /** Premios publicados, para la sección «Comunidad». */
  premiosPublicos(): Observable<Premio[]> {
    return this.http.get<Premio[]>(`${API_URL}/cace/premios-publicos`);
  }

  // --- Configuración: textos, tema y logo ---

  obtenerConfiguracion(): Observable<ConfiguracionCace> {
    return this.http.get<ConfiguracionCace>(`${API_URL}/cace/configuracion`);
  }

  actualizarConfiguracion(dto: ConfiguracionCaceDto): Observable<ConfiguracionCace> {
    return this.http.patch<ConfiguracionCace>(`${API_URL}/cace/configuracion`, dto);
  }

  /** Sube el logo de la CACE (PNG, JPG o WEBP, hasta 2 MB). */
  subirLogo(archivo: File): Observable<ConfiguracionCace> {
    const datos = new FormData();
    datos.append('logo', archivo);
    return this.http.post<ConfiguracionCace>(`${API_URL}/cace/configuracion/logo`, datos);
  }

  /** Quita el logo: la aplicación vuelve al logo de respaldo. */
  quitarLogo(): Observable<{ mensaje: string; logoUrl: null }> {
    return this.http.delete<{ mensaje: string; logoUrl: null }>(
      `${API_URL}/cace/configuracion/logo`,
    );
  }

  // --- Banderas de la comunidad ---

  /** Todos los países (incluidos los desactivados): es la lista del panel. */
  listarPaises(): Observable<PaisComunidad[]> {
    return this.http.get<PaisComunidad[]>(`${API_URL}/cace/paises`);
  }

  crearPais(dto: PaisComunidadDto): Observable<PaisComunidad> {
    return this.http.post<PaisComunidad>(`${API_URL}/cace/paises`, dto);
  }

  actualizarPais(id: number, dto: PaisComunidadDto): Observable<PaisComunidad> {
    return this.http.patch<PaisComunidad>(`${API_URL}/cace/paises/${id}`, dto);
  }

  eliminarPais(id: number): Observable<{ mensaje: string; id: number }> {
    return this.http.delete<{ mensaje: string; id: number }>(`${API_URL}/cace/paises/${id}`);
  }

  // --- Premios y reconocimientos ---

  /** Todos los premios (publicados y no) y las instituciones del formulario. */
  listarPremios(): Observable<PremiosCace> {
    return this.http.get<PremiosCace>(`${API_URL}/cace/premios`);
  }

  crearPremio(dto: PremioDto): Observable<Premio> {
    return this.http.post<Premio>(`${API_URL}/cace/premios`, dto);
  }

  actualizarPremio(id: number, dto: PremioDto): Observable<Premio> {
    return this.http.patch<Premio>(`${API_URL}/cace/premios/${id}`, dto);
  }

  eliminarPremio(id: number): Observable<{ mensaje: string; id: number }> {
    return this.http.delete<{ mensaje: string; id: number }>(`${API_URL}/cace/premios/${id}`);
  }

  /** Imagen del premio. Solo se puede subir cuando el premio ya está creado. */
  subirImagenPremio(id: number, archivo: File): Observable<Premio> {
    const datos = new FormData();
    datos.append('imagen', archivo);
    return this.http.post<Premio>(`${API_URL}/cace/premios/${id}/imagen`, datos);
  }

  quitarImagenPremio(id: number): Observable<Premio> {
    return this.http.delete<Premio>(`${API_URL}/cace/premios/${id}/imagen`);
  }

  /**
   * Certificado del premio: el documento que lo acredita. Admite PDF además de
   * PNG, JPG y WEBP, con un tope de 8 MB; el servidor comprueba el contenido
   * real del archivo, no solo su extensión.
   */
  subirCertificadoPremio(id: number, archivo: File): Observable<Premio> {
    const datos = new FormData();
    datos.append('certificado', archivo);
    return this.http.post<Premio>(`${API_URL}/cace/premios/${id}/certificado`, datos);
  }

  /** Quita el certificado: el premio deja de tener documento que lo acredite. */
  quitarCertificadoPremio(id: number): Observable<Premio> {
    return this.http.delete<Premio>(`${API_URL}/cace/premios/${id}/certificado`);
  }

  /** Todas las instituciones, con las pendientes primero. */
  listarInstituciones(): Observable<InstitucionCace[]> {
    return this.http.get<InstitucionCace[]>(`${API_URL}/cace/instituciones`);
  }

  aprobar(id: number): Observable<DecisionCace> {
    return this.http.post<DecisionCace>(`${API_URL}/cace/instituciones/${id}/aprobar`, {});
  }

  rechazar(id: number, motivo: string): Observable<DecisionCace> {
    return this.http.post<DecisionCace>(`${API_URL}/cace/instituciones/${id}/rechazar`, { motivo });
  }

  vetar(id: number, motivo: string): Observable<DecisionCace> {
    return this.http.post<DecisionCace>(`${API_URL}/cace/instituciones/${id}/vetar`, { motivo });
  }

  reactivar(id: number): Observable<DecisionCace> {
    return this.http.post<DecisionCace>(`${API_URL}/cace/instituciones/${id}/reactivar`, {});
  }

  /**
   * Borrado definitivo de una institución rechazada. Falla con un mensaje claro
   * si todavía tiene historia (solicitudes, clases espejo, listas de alumnos…).
   *
   * La tiene la presidencia. La secretaría pide el borrado con
   * `pedirBorradoInstitucion`, y quien lo autoriza y lo ejecuta es el
   * presidente.
   */
  eliminarInstitucion(id: number): Observable<{
    mensaje: string;
    id: number;
    nombre: string;
    archivada?: boolean;
  }> {
    return this.http.delete<{
      mensaje: string;
      id: number;
      nombre: string;
      archivada?: boolean;
    }>(`${API_URL}/cace/instituciones/${id}`);
  }

  // --- Capacidades del usuario que está dentro (fase 6) ---

  /**
   * Qué puede hacer el usuario de la sesión. Es lo que permite esconder en la
   * interfaz lo que el servidor va a rechazar con un 403.
   */
  obtenerCapacidades(): Observable<CapacidadesCace> {
    return this.http.get<CapacidadesCace>(`${API_URL}/cace/capacidades`);
  }

  // --- Miembros de la CACE: las secretarías (solo la presidencia) ---

  listarMiembros(): Observable<MiembroCace[]> {
    return this.http.get<MiembroCace[]>(`${API_URL}/cace/miembros`);
  }

  /**
   * Da de alta una secretaría. Si el correo ya es de un usuario de la
   * plataforma, el servidor le **añade** el cargo en vez de duplicarlo (y lo
   * dice en `cuentaExistente`).
   */
  crearMiembro(dto: {
    correo: string;
    nombres: string;
    apellidoPaterno: string;
    apellidoMaterno?: string;
  }): Observable<AltaMiembroCace> {
    return this.http.post<AltaMiembroCace>(`${API_URL}/cace/miembros`, dto);
  }

  /** Activa o desactiva a un miembro: `id` es el de su fila de miembro. */
  cambiarActivoMiembro(
    id: number,
    activo: boolean,
  ): Observable<{
    mensaje: string;
    miembro: MiembroCace;
  }> {
    return this.http.patch<{ mensaje: string; miembro: MiembroCace }>(
      `${API_URL}/cace/miembros/${id}`,
      { activo },
    );
  }

  // --- Presidencia de la CACE: se transmite, no se desactiva ---

  /**
   * Transmite la presidencia. El sucesor llega con `miembroId` (alguien que ya
   * está en la CACE: la secretaría o un suplente) o con los datos de una persona
   * nueva (que entra con contraseña provisional y cambio obligatorio).
   *
   * El servidor lo hace todo en una transacción: el entrante pasa a presidente,
   * el saliente queda como **suplente activo** (conserva las capacidades y no se
   * borra nada) y el cambio queda escrito en el historial.
   */
  cambiarPresidente(dto: CambiarPresidenteDto): Observable<RespuestaCambioPresidencia> {
    return this.http.post<RespuestaCambioPresidencia>(`${API_URL}/cace/presidencia/cambiar`, dto);
  }

  /** Los cambios registrados, con quién preside ahora. Solo la presidencia. */
  historialPresidencia(): Observable<HistorialPresidenciaCace> {
    return this.http.get<HistorialPresidenciaCace>(`${API_URL}/cace/presidencia/historial`);
  }

  // --- Borrado de instituciones con autorización (fase 6) ---

  /**
   * Listado de solicitudes de borrado. La presidencia recibe las pendientes y el
   * historial; la secretaría, las suyas y las instituciones rechazadas sobre las
   * que puede pedir el borrado (no entra al panel de instituciones, que no le
   * corresponde).
   */
  listarSolicitudesBorrado(): Observable<SolicitudesBorradoCace> {
    return this.http.get<SolicitudesBorradoCace>(`${API_URL}/cace/solicitudes-borrado`);
  }

  /** La secretaría pide el borrado de una institución rechazada, con motivo. */
  pedirBorradoInstitucion(id: number, motivo: string): Observable<RespuestaSolicitudBorrado> {
    return this.http.post<RespuestaSolicitudBorrado>(
      `${API_URL}/cace/instituciones/${id}/solicitud-borrado`,
      { motivo },
    );
  }

  /**
   * La presidencia aprueba (y entonces se borra la institución) o rechaza la
   * solicitud. Al rechazar el motivo es obligatorio.
   */
  resolverSolicitudBorrado(
    id: number,
    aprobar: boolean,
    motivo?: string,
  ): Observable<RespuestaSolicitudBorrado> {
    return this.http.patch<RespuestaSolicitudBorrado>(`${API_URL}/cace/solicitudes-borrado/${id}`, {
      aprobar,
      motivo,
    });
  }
}
