import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '../api-url';
import type { SugerenciaAsistente } from '../utils/asistente-reglas';

export type AmbitoAsistente = 'SOLICITUD' | 'PLANIFICACION' | 'PUBLICACION' | 'POSTULACION';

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

export interface OpcionEntrevista {
  valor: string | number;
  etiqueta: string;
  parche: Record<string, string | number | null>;
}

export interface ResumenEntrevistaItem {
  etiqueta: string;
  valor: string;
}

export interface RespuestaEntrevista {
  completado: boolean;
  paso: number;
  total: number;
  campo?: string;
  pregunta?: string;
  ayuda?: string;
  aviso?: string;
  tipo?: 'opciones' | 'fecha' | 'objetivo';
  opciones?: OpcionEntrevista[];
  permiteTexto?: boolean;
  resumen?: ResumenEntrevistaItem[];
  avisos?: SugerenciaAsistente[];
  requiereVolverAlFormulario?: boolean;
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

  entrevistaSolicitud(contexto: Record<string, unknown>): Observable<RespuestaEntrevista> {
    return this.http.post<RespuestaEntrevista>(`${API_URL}/asistente-reglas/entrevista`, {
      ambito: 'SOLICITUD',
      contexto,
    });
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
