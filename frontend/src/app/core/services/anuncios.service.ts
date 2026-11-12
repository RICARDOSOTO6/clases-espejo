import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, shareReplay } from 'rxjs';
import { API_URL } from '../api-url';
import {
  Anuncio,
  AnuncioAdmin,
  AnuncioDto,
  ListadoAnuncios,
} from '../models/anuncio.models';

/**
 * Anuncios del tablón de la CACE (fase 3).
 *
 * Dos partes, como el API: la **lectura** (`/anuncios`), que es para toda la
 * comunidad con sesión, y la **administración** (`/cace/anuncios`), que solo
 * responde a la presidencia y la secretaría de la CACE.
 *
 * La lista de vigentes se guarda en memoria y se comparte: la banda del inicio y
 * el tablero la piden a la vez al entrar, y no tiene sentido pedirla dos veces.
 * Cada cambio de la CACE la invalida, para que el siguiente que entre vea lo de
 * verdad y no lo de antes.
 */
@Injectable({ providedIn: 'root' })
export class AnunciosService {
  private readonly http = inject(HttpClient);

  /** Vigentes compartidos entre la banda y el tablero. */
  private vigentes$: Observable<Anuncio[]> | null = null;

  /** Los anuncios vigentes, con la prioridad más alta primero. */
  vigentes(): Observable<Anuncio[]> {
    this.vigentes$ ??= this.http
      .get<Anuncio[]>(`${API_URL}/anuncios`)
      .pipe(shareReplay({ bufferSize: 1, refCount: false }));
    return this.vigentes$;
  }

  /** Olvida la lista guardada: el próximo que pregunte la vuelve a pedir. */
  olvidarVigentes(): void {
    this.vigentes$ = null;
  }

  /**
   * El anuncio que ocupa la banda del inicio: el primero de prioridad `ALTA`.
   * `null` cuando no hay ninguno, que es el caso normal.
   */
  anuncioDeLaBanda(anuncios: Anuncio[]): Anuncio | null {
    return anuncios.find((anuncio) => anuncio.prioridad === 'ALTA') ?? null;
  }

  detalle(id: number): Observable<Anuncio> {
    return this.http.get<Anuncio>(`${API_URL}/anuncios/${id}`);
  }

  // --- Administración (CACE) ---

  /** Todo, con el historial (vencidos y archivados) incluido. */
  listarPanel(): Observable<ListadoAnuncios> {
    return this.http.get<ListadoAnuncios>(`${API_URL}/cace/anuncios`);
  }

  crear(dto: AnuncioDto): Observable<AnuncioAdmin> {
    this.olvidarVigentes();
    return this.http.post<AnuncioAdmin>(`${API_URL}/cace/anuncios`, dto);
  }

  actualizar(id: number, dto: Partial<AnuncioDto>): Observable<AnuncioAdmin> {
    this.olvidarVigentes();
    return this.http.patch<AnuncioAdmin>(`${API_URL}/cace/anuncios/${id}`, dto);
  }

  publicar(id: number): Observable<AnuncioAdmin> {
    this.olvidarVigentes();
    return this.http.post<AnuncioAdmin>(`${API_URL}/cace/anuncios/${id}/publicar`, {});
  }

  pausar(id: number): Observable<AnuncioAdmin> {
    this.olvidarVigentes();
    return this.http.post<AnuncioAdmin>(`${API_URL}/cace/anuncios/${id}/pausar`, {});
  }

  archivar(id: number): Observable<AnuncioAdmin> {
    this.olvidarVigentes();
    return this.http.post<AnuncioAdmin>(`${API_URL}/cace/anuncios/${id}/archivar`, {});
  }

  /**
   * Sube la imagen del anuncio y devuelve su ruta. Se sube **antes** de guardar
   * el anuncio, porque el formulario necesita la ruta para mandarla.
   */
  subirImagen(archivo: File): Observable<{ imagenUrl: string }> {
    const datos = new FormData();
    datos.append('imagen', archivo);
    return this.http.post<{ imagenUrl: string }>(
      `${API_URL}/cace/anuncios/imagen`,
      datos,
    );
  }
}
