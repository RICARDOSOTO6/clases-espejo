import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LayoutComponent } from '../../shared/components/layout/layout.component';
import { AnunciosService } from '../../core/services/anuncios.service';
import { AuthService } from '../../core/services/auth.service';
import {
  Anuncio,
  ETIQUETA_PRIORIDAD,
  PrioridadAnuncio,
  PRIORIDADES_ANUNCIO,
} from '../../core/models/anuncio.models';
import { extraerMensajeError } from '../../core/utils/http-error.util';
import { fechaHoraLarga } from '../../core/utils/fecha.util';
import { urlDeArchivo } from '../../core/utils/url-archivo.util';

/** Filtro del tablero: una prioridad concreta o todas. */
type FiltroPrioridad = 'TODAS' | PrioridadAnuncio;

/**
 * Tablero público de anuncios (`/anuncios`).
 *
 * Lo ve **cualquier usuario con sesión** y solo enseña lo vigente: el servidor
 * no devuelve borradores, pausados, vencidos ni archivados, así que esta
 * pantalla no tiene que filtrar nada de eso (y no puede equivocarse).
 *
 * El anuncio de mayor prioridad ocupa el lugar principal; el resto, en tarjetas.
 * A igual prioridad se enseña antes el que vence antes, y eso ya viene ordenado
 * del servidor: aquí no se reordena.
 */
@Component({
  selector: 'app-anuncios',
  imports: [LayoutComponent, RouterLink],
  templateUrl: './anuncios.component.html',
  styleUrl: './anuncios.component.css',
})
export class AnunciosComponent implements OnInit {
  private readonly anunciosService = inject(AnunciosService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);

  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly anuncios = signal<Anuncio[]>([]);
  readonly filtro = signal<FiltroPrioridad>('TODAS');
  /** Anuncio que se pidió abrir desde la banda (`?anuncio=<id>`). */
  private readonly anuncioPedido = signal<number | null>(null);

  readonly prioridades = PRIORIDADES_ANUNCIO;

  /** Los anuncios que se pintan, según el filtro. */
  readonly visibles = computed(() => {
    const prioridad = this.filtro();
    const lista = this.anuncios();
    return prioridad === 'TODAS'
      ? lista
      : lista.filter((anuncio) => anuncio.prioridad === prioridad);
  });

  /**
   * El que ocupa el lugar principal: el que llegó desde la banda, si sigue
   * vigente; si no, el primero de la lista (la prioridad más alta y, a igual
   * prioridad, el que vence antes).
   */
  readonly destacado = computed<Anuncio | null>(() => {
    const lista = this.visibles();
    const pedido = this.anuncioPedido();
    if (pedido !== null) {
      const encontrado = lista.find((anuncio) => anuncio.id === pedido);
      if (encontrado) return encontrado;
    }
    return lista[0] ?? null;
  });

  /** El resto de anuncios, sin repetir el principal. */
  readonly resto = computed(() => {
    const principal = this.destacado();
    return this.visibles().filter((anuncio) => anuncio.id !== principal?.id);
  });

  readonly hayFiltro = computed(() => this.filtro() !== 'TODAS');

  readonly nombreUsuario = computed(() => {
    const usuario = this.auth.currentUser();
    return usuario
      ? `${usuario.nombres} ${usuario.apellidoPaterno} ${usuario.apellidoMaterno}`.trim()
      : '';
  });

  /** Rol para el menú lateral: el de la cuenta, tal cual. */
  readonly rol = computed(() => this.auth.currentUser()?.rol ?? 'DOCENTE');

  /** A dónde vuelve «Inicio»: el docente sin institución tiene su propio panel. */
  readonly homeRoute = computed(() =>
    this.auth.currentUser()?.perteneceALaComunidad
      ? '/panel/docente-solitario'
      : '/panel',
  );

  ngOnInit(): void {
    const pedido = Number(this.ruta.snapshot.queryParamMap.get('anuncio'));
    this.anuncioPedido.set(Number.isFinite(pedido) && pedido > 0 ? pedido : null);

    this.anunciosService.vigentes().subscribe({
      next: (anuncios) => {
        this.anuncios.set(anuncios);
        this.cargando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(
          extraerMensajeError(err, 'No se pudieron cargar los anuncios.'),
        );
        this.cargando.set(false);
      },
    });
  }

  /** Imagen del anuncio, con la base del API cuando toca. */
  imagen(anuncio: Anuncio): string | null {
    return urlDeArchivo(anuncio.imagenUrl);
  }

  /** «Del 11 nov 2026, 12:00 al 20 nov 2026, 18:00». */
  vigencia(anuncio: Anuncio): string {
    return `Del ${fechaHoraLarga(anuncio.iniciaEn)} al ${fechaHoraLarga(anuncio.terminaEn)}`;
  }

  etiquetaPrioridad(anuncio: Anuncio): string {
    return ETIQUETA_PRIORIDAD[anuncio.prioridad] ?? ETIQUETA_PRIORIDAD.MEDIA;
  }

  /** ¿Está abierto por haber llegado desde la banda? Se marca en pantalla. */
  esElPedido(anuncio: Anuncio): boolean {
    return this.anuncioPedido() === anuncio.id;
  }

  cambiarFiltro(valor: string): void {
    this.filtro.set(valor as FiltroPrioridad);
  }

  quitarFiltro(): void {
    this.filtro.set('TODAS');
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
