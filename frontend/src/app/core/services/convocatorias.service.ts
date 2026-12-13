import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../api-url';
import {
  FiltrosTablero,
  Publicacion,
  PublicacionDto,
  PublicacionModerada,
} from '../models/convocatoria.models';

/** Respuesta al aceptar una postulación. */
export interface AceptacionRespuesta {
  proyectoId: number;
  /** Docentes que tiene la clase después de aceptar. */
  docentes: number;
  /** Cupo de la clase. */
  docentesMaximo: number;
  /** Docentes que faltan para completar el cupo. */
  faltan: number;
  /** Si la publicación sigue abierta para aceptar a más docentes. */
  publicacionAbierta: boolean;
  mensaje: string;
}

/**
 * Llamadas de «Buscar par» (fase 2).
 *
 * Todas exigen sesión de docente; el interceptor pone el token. Lo que devuelve
 * la API no lleva datos de contacto.
 */
@Injectable({ providedIn: 'root' })
export class ConvocatoriasService {
  private readonly http = inject(HttpClient);

  /** Tablero con los filtros que se hayan puesto. */
  tablero(filtros: FiltrosTablero = {}): Observable<Publicacion[]> {
    let params = new HttpParams();
    for (const [clave, valor] of Object.entries(filtros)) {
      const texto = typeof valor === 'string' ? valor.trim() : '';
      if (texto) params = params.set(clave, texto);
    }
    return this.http.get<Publicacion[]>(`${API_URL}/convocatorias`, { params });
  }

  mias(): Observable<Publicacion[]> {
    return this.http.get<Publicacion[]>(`${API_URL}/convocatorias/mias`);
  }

  detalle(id: number): Observable<Publicacion> {
    return this.http.get<Publicacion>(`${API_URL}/convocatorias/${id}`);
  }

  crear(dto: PublicacionDto): Observable<Publicacion> {
    return this.http.post<Publicacion>(`${API_URL}/convocatorias`, dto);
  }

  actualizar(id: number, dto: Partial<PublicacionDto>): Observable<Publicacion> {
    return this.http.patch<Publicacion>(`${API_URL}/convocatorias/${id}`, dto);
  }

  publicar(id: number, vigenciaDias?: number): Observable<Publicacion> {
    return this.http.post<Publicacion>(`${API_URL}/convocatorias/${id}/publicar`, { vigenciaDias });
  }

  cerrar(id: number, motivo = ''): Observable<Publicacion> {
    return this.http.post<Publicacion>(`${API_URL}/convocatorias/${id}/cerrar`, { motivo });
  }

  cancelar(id: number): Observable<{ mensaje: string }> {
    return this.http.delete<{ mensaje: string }>(`${API_URL}/convocatorias/${id}`);
  }

  // --- Postulaciones ---

  postular(id: number, mensaje: string, docenteInstitucionId?: number): Observable<Publicacion> {
    return this.http.post<Publicacion>(
      `${API_URL}/convocatorias/${id}/postulaciones`,
      docenteInstitucionId != null ? { mensaje, docenteInstitucionId } : { mensaje },
    );
  }

  aceptar(id: number, postulacionId: number): Observable<AceptacionRespuesta> {
    return this.http.post<AceptacionRespuesta>(
      `${API_URL}/convocatorias/${id}/postulaciones/${postulacionId}/aceptar`,
      {},
    );
  }

  rechazar(id: number, postulacionId: number, motivo = ''): Observable<{ mensaje: string }> {
    return this.http.post<{ mensaje: string }>(
      `${API_URL}/convocatorias/${id}/postulaciones/${postulacionId}/rechazar`,
      { motivo },
    );
  }

  retirar(id: number, postulacionId: number): Observable<{ mensaje: string }> {
    return this.http.delete<{ mensaje: string }>(
      `${API_URL}/convocatorias/${id}/postulaciones/${postulacionId}`,
    );
  }

  // --- Moderación (CACE) ---

  moderacion(filtros: { estado?: string; texto?: string } = {}): Observable<PublicacionModerada[]> {
    let params = new HttpParams();
    for (const [clave, valor] of Object.entries(filtros)) {
      const texto = typeof valor === 'string' ? valor.trim() : '';
      if (texto) params = params.set(clave, texto);
    }
    return this.http.get<PublicacionModerada[]>(`${API_URL}/cace/convocatorias`, {
      params,
    });
  }

  ocultar(id: number, motivo: string): Observable<{ mensaje: string }> {
    return this.http.post<{ mensaje: string }>(`${API_URL}/cace/convocatorias/${id}/ocultar`, {
      motivo,
    });
  }

  cerrarComoCace(id: number, motivo: string): Observable<{ mensaje: string }> {
    return this.http.post<{ mensaje: string }>(`${API_URL}/cace/convocatorias/${id}/cerrar`, {
      motivo,
    });
  }
}
