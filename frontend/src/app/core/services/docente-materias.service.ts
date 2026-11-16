import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../api-url';

/** Una materia asignada al docente. */
export interface MateriaPropia {
  asignacionId: number;
  periodoEscolar: string;
  id: number;
  clave: string;
  nombre: string;
  descripcion: string;
}

export interface MisMaterias {
  periodoEscolar: string;
  materias: MateriaPropia[];
}

/** Entrada del catálogo de la red. */
export interface MateriaDelCatalogo {
  id: number;
  clave: string;
  nombre: string;
  descripcion: string;
  asignada: boolean;
}

export interface CatalogoMaterias {
  items: MateriaDelCatalogo[];
  total: number;
  texto: string;
}

export interface MateriaCreada {
  materia: { id: number; clave: string; nombre: string; descripcion: string };
  creada: boolean;
  mensaje: string;
}

/** Una materia parecida que devuelve el servidor al frenar una creación. */
export interface MateriaSugerida {
  id: number;
  clave: string;
  nombre: string;
}

/**
 * Materias de autoservicio (fase 6.5).
 *
 * Para un miembro de la Comunidad: sus materias, el catálogo de la red, crear una
 * materia y asignársela o quitársela. La ruta institucional (el agente) no pasa
 * por aquí.
 */
@Injectable({ providedIn: 'root' })
export class DocenteMateriasService {
  private readonly http = inject(HttpClient);

  mias(): Observable<MisMaterias> {
    return this.http.get<MisMaterias>(`${API_URL}/docente/materias`);
  }

  catalogo(texto = ''): Observable<CatalogoMaterias> {
    let params = new HttpParams();
    if (texto.trim()) params = params.set('texto', texto.trim());
    return this.http.get<CatalogoMaterias>(`${API_URL}/docente/materias/catalogo`, {
      params,
    });
  }

  crear(dto: {
    nombre: string;
    descripcion?: string;
    confirmar?: boolean;
  }): Observable<MateriaCreada> {
    return this.http.post<MateriaCreada>(`${API_URL}/docente/materias`, dto);
  }

  asignarme(id: number): Observable<{ asignada: boolean; mensaje: string }> {
    return this.http.post<{ asignada: boolean; mensaje: string }>(
      `${API_URL}/docente/materias/${id}/asignarme`,
      {},
    );
  }

  quitarme(id: number): Observable<{ asignada: boolean; mensaje: string }> {
    return this.http.delete<{ asignada: boolean; mensaje: string }>(
      `${API_URL}/docente/materias/${id}/asignarme`,
    );
  }
}
