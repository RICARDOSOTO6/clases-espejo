import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../api-url';
import {
  ClaseSolitaria,
  ClaseSolitariaDto,
  PerfilSolitario,
  PerfilSolitarioDto,
  RegistroDocenteSolitarioDto,
  ResumenInvitacion,
} from '../models/docente-solitario.models';

/** Respuesta del alta (el mensaje explica que hay que confirmar el correo). */
export interface RegistroSolitarioRespuesta {
  mensaje: string;
  usuario: {
    id: number;
    nombres: string;
    apellidoPaterno: string;
    correo: string;
    correoVerificado: boolean;
    rol: string;
    perteneceALaComunidad: boolean;
  };
}

/**
 * Llamadas de la ruta del docente sin institución.
 *
 * Todas van con el token de sesión (el interceptor lo pone); la única pública es
 * el alta.
 */
@Injectable({ providedIn: 'root' })
export class DocenteSolitarioService {
  private readonly http = inject(HttpClient);

  registrar(dto: RegistroDocenteSolitarioDto): Observable<RegistroSolitarioRespuesta> {
    return this.http.post<RegistroSolitarioRespuesta>(
      `${API_URL}/auth/registro-docente-solitario`,
      dto,
    );
  }

  perfil(): Observable<PerfilSolitario> {
    return this.http.get<PerfilSolitario>(`${API_URL}/docente-solitario/perfil`);
  }

  guardarPerfil(dto: PerfilSolitarioDto): Observable<PerfilSolitario> {
    return this.http.patch<PerfilSolitario>(`${API_URL}/docente-solitario/perfil`, dto);
  }

  clases(): Observable<ClaseSolitaria[]> {
    return this.http.get<ClaseSolitaria[]>(`${API_URL}/docente-solitario/clases`);
  }

  crearClase(dto: ClaseSolitariaDto): Observable<ClaseSolitaria> {
    return this.http.post<ClaseSolitaria>(`${API_URL}/docente-solitario/clases`, dto);
  }

  clase(id: number): Observable<ClaseSolitaria> {
    return this.http.get<ClaseSolitaria>(`${API_URL}/docente-solitario/clases/${id}`);
  }

  guardarClase(id: number, dto: Partial<ClaseSolitariaDto>): Observable<ClaseSolitaria> {
    return this.http.patch<ClaseSolitaria>(
      `${API_URL}/docente-solitario/clases/${id}`,
      dto,
    );
  }

  /** Publica y devuelve la URL privada (que no se puede volver a consultar). */
  publicar(id: number): Observable<ClaseSolitaria> {
    return this.http.post<ClaseSolitaria>(
      `${API_URL}/docente-solitario/clases/${id}/publicar`,
      {},
    );
  }

  revocar(id: number): Observable<ClaseSolitaria> {
    return this.http.post<ClaseSolitaria>(
      `${API_URL}/docente-solitario/clases/${id}/revocar`,
      {},
    );
  }

  cancelar(id: number): Observable<{ mensaje: string }> {
    return this.http.delete<{ mensaje: string }>(
      `${API_URL}/docente-solitario/clases/${id}`,
    );
  }

  // --- Invitaciones privadas ---

  resumenInvitacion(token: string): Observable<ResumenInvitacion> {
    return this.http.get<ResumenInvitacion>(`${API_URL}/invitaciones-clase/${token}`);
  }

  aceptarInvitacion(token: string): Observable<{ proyectoId: number; mensaje: string }> {
    return this.http.post<{ proyectoId: number; mensaje: string }>(
      `${API_URL}/invitaciones-clase/${token}/aceptar`,
      {},
    );
  }

  rechazarInvitacion(token: string): Observable<{ mensaje: string }> {
    return this.http.post<{ mensaje: string }>(
      `${API_URL}/invitaciones-clase/${token}/rechazar`,
      {},
    );
  }
}
