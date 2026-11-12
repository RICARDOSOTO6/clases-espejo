import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AnunciosService } from '../../../core/services/anuncios.service';
import { Anuncio } from '../../../core/models/anuncio.models';
import { urlDeArchivo } from '../../../core/utils/url-archivo.util';

/** Milisegundos que cada anuncio permanece visible antes de pasar al siguiente. */
const ROTACION_MS = 6000;

/**
 * Banda de anuncios de la CACE (fase 3).
 *
 * Se incluye una sola vez en el layout compartido y, en el panel de la CACE,
 * dentro de su contenido para que quede debajo de la cabecera. Solo se pinta en
 * el inicio de cada panel, no en las secciones internas, para no saturar la
 * pantalla. Muestra todos los anuncios vigentes y los rota automáticamente; el
 * usuario también puede pasar de uno a otro a mano o abrir sus detalles.
 *
 * No se muestra si no hay anuncios. La rotación se pausa al pasar el ratón o al
 * entrar con el teclado, para que leer un anuncio no sea una carrera contra el
 * temporizador.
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

  /** Los anuncios vigentes, en el orden que devuelve la API. */
  readonly lista = signal<Anuncio[]>([]);
  /** Índice del anuncio que ocupa la banda. */
  readonly indice = signal(0);
  /** El anuncio actual, o `null` cuando no hay ninguno. */
  readonly anuncio = computed(() => this.lista()[this.indice()] ?? null);
  /** Imagen del anuncio actual, con la base del API cuando toca. */
  readonly imagen = computed(() => urlDeArchivo(this.anuncio()?.imagenUrl ?? null));
  /** Detalle desplegado del anuncio actual. */
  readonly expandido = signal(false);
  /** La rotación se detiene mientras el usuario lee o interactúa. */
  readonly pausado = signal(false);
  /** Solo se muestra en el inicio de un panel, no en sus secciones. */
  readonly enInicio = signal(AnuncioBandaComponent.esInicio(this.router.url));

  private static readonly INICIOS = new Set([
    '/panel',
    '/panel/agente',
    '/panel/docente',
    '/panel/docente-solitario',
  ]);

  private temporizador: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.detenerRotacion());

    this.router.events
      .pipe(
        filter((evento): evento is NavigationEnd => evento instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((evento) => {
        const enInicio = AnuncioBandaComponent.esInicio(evento.urlAfterRedirects);
        this.enInicio.set(enInicio);
        this.expandido.set(false);
        if (enInicio) {
          this.cargar();
        } else {
          this.lista.set([]);
          this.indice.set(0);
          this.detenerRotacion();
        }
      });

    if (this.enInicio()) this.cargar();
  }

  /** Pasa al siguiente anuncio; al llegar al final vuelve al primero. */
  siguiente(): void {
    const total = this.lista().length;
    if (total < 2) return;
    this.indice.update((indice) => (indice + 1) % total);
    this.expandido.set(false);
    this.reiniciarRotacion();
  }

  /** Vuelve al anuncio anterior. */
  anterior(): void {
    const total = this.lista().length;
    if (total < 2) return;
    this.indice.update((indice) => (indice - 1 + total) % total);
    this.expandido.set(false);
    this.reiniciarRotacion();
  }

  /** Salta a un anuncio concreto desde los puntos de navegación. */
  irA(indice: number): void {
    if (indice < 0 || indice >= this.lista().length) return;
    this.indice.set(indice);
    this.expandido.set(false);
    this.reiniciarRotacion();
  }

  /** Abre o cierra los detalles del anuncio actual. */
  alternarDetalle(): void {
    this.expandido.update((valor) => !valor);
  }

  /** Pausa mientras el puntero está encima. */
  pausar(): void {
    this.pausado.set(true);
    this.detenerRotacion();
  }

  /** Reanuda al salir, si hay más de un anuncio. */
  reanudar(): void {
    this.pausado.set(false);
    this.iniciarRotacion();
  }

  /** Fecha corta en español para el detalle. */
  fechaLegible(iso: string): string {
    const fecha = new Date(iso);
    if (Number.isNaN(fecha.getTime())) return '';
    return new Intl.DateTimeFormat('es-MX', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(fecha);
  }

  private cargar(): void {
    this.anuncios.vigentes().subscribe({
      next: (vigentes) => {
        this.lista.set(vigentes);
        this.indice.set(0);
        this.expandido.set(false);
        this.iniciarRotacion();
      },
      error: () => {
        this.lista.set([]);
        this.indice.set(0);
        this.detenerRotacion();
      },
    });
  }

  private iniciarRotacion(): void {
    this.detenerRotacion();
    if (this.lista().length < 2 || this.pausado()) return;
    this.temporizador = setInterval(() => {
      const total = this.lista().length;
      if (total < 2) return;
      this.indice.update((indice) => (indice + 1) % total);
      this.expandido.set(false);
    }, ROTACION_MS);
  }

  private reiniciarRotacion(): void {
    if (this.pausado()) return;
    this.iniciarRotacion();
  }

  private detenerRotacion(): void {
    if (this.temporizador !== null) {
      clearInterval(this.temporizador);
      this.temporizador = null;
    }
  }

  /** Ruta sin query ni ancla, para comparar con los inicios conocidos. */
  private static esInicio(url: string): boolean {
    const ruta = url.split('?')[0].split('#')[0].replace(/\/+$/, '');
    return AnuncioBandaComponent.INICIOS.has(ruta === '' ? '/' : ruta);
  }
}
