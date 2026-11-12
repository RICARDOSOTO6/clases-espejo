import {
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AnunciosService } from '../../../core/services/anuncios.service';
import { Anuncio } from '../../../core/models/anuncio.models';
import { urlDeArchivo } from '../../../core/utils/url-archivo.util';

/**
 * Banda de anuncio del inicio (fase 3).
 *
 * Es un componente **compartido** y se incluye **una sola vez**, en el esqueleto
 * del panel (`layout.component.html`), para que no haya dos copias de la misma
 * banda en la misma pantalla. Desde ahí decide por sí misma cuándo se ve:
 *
 * - solo en el **inicio** de un panel (no en clases, proyectos ni secciones);
 * - solo si hay un anuncio vigente de prioridad `ALTA`;
 * - y si no hay ninguno, **no deja hueco**: no se pinta nada.
 *
 * No se puede cerrar: mientras el anuncio esté vigente, se muestra. Es
 * deliberado —la guía de la fase deja un cierre temporal para más adelante— y
 * por eso no hay ni botón de cerrar ni estado guardado en el navegador.
 *
 * No enseña datos personales: solo la imagen del anuncio (con su texto
 * alternativo), su título y su resumen.
 */
@Component({
  selector: 'app-anuncio-banda',
  imports: [RouterLink],
  templateUrl: './anuncio-banda.component.html',
  styleUrl: './anuncio-banda.component.css',
})
export class AnuncioBandaComponent {
  private readonly anuncios = inject(AnunciosService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * Los inicios de panel. `/panel` sirve a la CACE, al agente, al docente y a la
   * secretaría de institución (el router elige la pantalla); las otras tres son
   * las caras propias de cada cuenta.
   */
  private static readonly INICIOS = new Set([
    '/panel',
    '/panel/agente',
    '/panel/docente',
    '/panel/docente-solitario',
  ]);

  /** ¿Estamos en el inicio de un panel? Se recalcula al navegar. */
  readonly enInicio = signal(AnuncioBandaComponent.esInicio(this.router.url));

  /** El anuncio ALTA que ocupa la banda (o ninguno). */
  readonly anuncio = signal<Anuncio | null>(null);

  /** Imagen del anuncio, con la base del API cuando toca. */
  readonly imagen = computed(() =>
    urlDeArchivo(this.anuncio()?.imagenUrl ?? null),
  );

  constructor() {
    this.router.events
      .pipe(
        filter((evento): evento is NavigationEnd => evento instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((evento) => {
        this.enInicio.set(AnuncioBandaComponent.esInicio(evento.urlAfterRedirects));
        if (this.enInicio()) this.cargar();
      });

    if (this.enInicio()) this.cargar();
  }

  /**
   * Pide los anuncios vigentes y se queda con el de prioridad alta. Un fallo no
   * se anuncia aquí: la banda es un extra del inicio y no debe tapar la
   * pantalla con un error; simplemente no aparece.
   */
  private cargar(): void {
    this.anuncios.vigentes().subscribe({
      next: (vigentes) => this.anuncio.set(this.anuncios.anuncioDeLaBanda(vigentes)),
      error: () => this.anuncio.set(null),
    });
  }

  /** Ruta sin query ni ancla, para comparar con los inicios conocidos. */
  private static esInicio(url: string): boolean {
    const ruta = url.split('?')[0].split('#')[0].replace(/\/+$/, '');
    return AnuncioBandaComponent.INICIOS.has(ruta === '' ? '/' : ruta);
  }
}
