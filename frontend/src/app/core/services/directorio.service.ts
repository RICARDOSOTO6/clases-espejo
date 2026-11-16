import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../api-url';

/** Afinidad orientativa con otro docente. **Nunca** filtra la lista. */
export type Afinidad = 'ALTA' | 'MEDIA' | 'BAJA' | 'SIN_DATO';

/** Un docente del directorio: solo datos públicos (sin correo ni contacto). */
export interface DocenteDelDirectorio {
  usuarioId: number;
  nombre: string;
  tipoPertenencia: 'COMUNIDAD' | 'INSTITUCION';
  institucion: { id: number; nombre: string; tipo: string } | null;
  materias: string[];
  afinidad: Afinidad;
}

export interface PaginaDelDirectorio {
  items: DocenteDelDirectorio[];
  total: number;
  pagina: number;
  tamanoPagina: number;
}

/**
 * Directorio de docentes (fase 6.3).
 *
 * Es con lo que se **elige el destinatario** de una solicitud dirigida: se busca
 * por nombre, materia o institución, y la afinidad se muestra como sugerencia.
 */
@Injectable({ providedIn: 'root' })
export class DirectorioService {
  private readonly http = inject(HttpClient);

  buscar(filtros: {
    texto?: string;
    materia?: string;
    institucionId?: number | null;
    pagina?: number;
  } = {}): Observable<PaginaDelDirectorio> {
    let params = new HttpParams();
    if (filtros.texto?.trim()) params = params.set('texto', filtros.texto.trim());
    if (filtros.materia?.trim()) params = params.set('materia', filtros.materia.trim());
    if (filtros.institucionId != null)
      params = params.set('institucionId', String(filtros.institucionId));
    if (filtros.pagina) params = params.set('pagina', String(filtros.pagina));
    return this.http.get<PaginaDelDirectorio>(`${API_URL}/docentes/directorio`, {
      params,
    });
  }
}

/** Cómo se lee la afinidad en pantalla. */
export function etiquetaDeAfinidad(afinidad: Afinidad): string {
  switch (afinidad) {
    case 'ALTA':
      return 'Afinidad alta';
    case 'MEDIA':
      return 'Afinidad media';
    case 'BAJA':
      return 'Afinidad baja';
    default:
      return 'Sin datos de afinidad';
  }
}
