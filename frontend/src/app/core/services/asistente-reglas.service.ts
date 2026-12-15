import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '../api-url';
import type { SugerenciaAsistente } from '../utils/asistente-reglas';

export type AmbitoAsistente =
  | 'SOLICITUD'
  | 'PLANIFICACION'
  | 'PUBLICACION'
  | 'POSTULACION';

export interface RespuestaEvaluarAsistente {
  ambito: AmbitoAsistente;
  sugerencias: SugerenciaAsistente[];
}

export interface ReglaAsistenteAdmin {
  id: number;
  codigo: string;
  ambito: AmbitoAsistente;
  titulo: string;
  detalle: string;
  tono: string;
  activo: boolean;
  orden: number;
  actualizadoEn: string;
}

@Injectable({ providedIn: 'root' })
export class AsistenteReglasService {
  private readonly http = inject(HttpClient);

  evaluar(
    ambito: AmbitoAsistente,
    contexto: Record<string, unknown>,
  ): Observable<RespuestaEvaluarAsistente> {
    return this.http.post<RespuestaEvaluarAsistente>(`${API_URL}/asistente-reglas/evaluar`, {
      ambito,
      contexto,
    });
  }

  listarReglas(): Observable<ReglaAsistenteAdmin[]> {
    return this.http.get<ReglaAsistenteAdmin[]>(`${API_URL}/asistente-reglas`);
  }

  actualizarRegla(
    codigo: string,
    cambios: { activo?: boolean; orden?: number },
  ): Observable<ReglaAsistenteAdmin> {
    return this.http.patch<ReglaAsistenteAdmin>(
      `${API_URL}/asistente-reglas/${encodeURIComponent(codigo)}`,
      cambios,
    );
  }
}
