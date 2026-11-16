import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';
import { ConvocatoriasService } from '../../../core/services/convocatorias.service';
import { LayoutComponent } from '../../../shared/components/layout/layout.component';
import {
  FiltrosTablero,
  MODALIDADES_PUBLICACION,
  NIVELES_PUBLICACION,
  Publicacion,
} from '../../../core/models/convocatoria.models';
import { PAISES } from '../../../core/constants/catalogos';
import { extraerMensajeError } from '../../../core/utils/http-error.util';
import { fechaLarga, fechaTexto } from '../../../core/utils/fecha.util';
import {
  claseDeEstadoPublicacion,
  etiquetaPublicacion,
  inicioDe,
} from '../apoyo';

/**
 * Tablero de «Buscar par» (fase 2).
 *
 * Solo aparecen las publicaciones abiertas y vigentes que devuelve la API: no
 * hay datos de contacto en ninguna tarjeta y el tablero exige sesión de docente.
 */
@Component({
  selector: 'app-convocatorias-tablero',
  imports: [ReactiveFormsModule, RouterLink, LayoutComponent],
  templateUrl: './tablero.component.html',
  styleUrl: '../convocatorias.css',
})
export class TableroTableroComponent {
  private readonly auth = inject(AuthService);
  private readonly service = inject(ConvocatoriasService);
  private readonly fb = inject(FormBuilder);

  readonly paises = PAISES;
  readonly niveles = NIVELES_PUBLICACION;
  readonly modalidades = MODALIDADES_PUBLICACION;

  readonly publicaciones = signal<Publicacion[]>([]);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly total = computed(() => this.publicaciones().length);

  readonly nombreUsuario = computed(() => {
    const u = this.auth.currentUser();
    return u ? `${u.nombres} ${u.apellidoPaterno}`.trim() : '';
  });

  /** El menú del esqueleto es distinto para un docente sin institución. */
  readonly rolLayout = computed(() =>
    this.auth.currentUser()?.perteneceALaComunidad
      ? 'DOCENTE_SOLITARIO'
      : 'DOCENTE',
  );

  readonly homeRoute = computed(() => inicioDe(this.rolLayout()));

  filtros = this.fb.group({
    texto: [''],
    paisCodigo: [''],
    nivelEducativo: [''],
    modalidad: [''],
    desde: [''],
    hasta: [''],
    orden: ['recientes'],
  });

  constructor() {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.service.tablero(this.aFiltros()).subscribe({
      next: (publicaciones) => {
        this.publicaciones.set(publicaciones);
        this.cargando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.publicaciones.set([]);
        this.cargando.set(false);
        this.error.set(extraerMensajeError(err, 'No se pudo cargar el tablero'));
      },
    });
  }

  limpiar(): void {
    this.filtros.reset({ orden: 'recientes' });
    this.cargar();
  }

  private aFiltros(): FiltrosTablero {
    const v = this.filtros.value;
    const pais = PAISES.find((p) => p.codigo === v.paisCodigo);
    return {
      texto: v.texto ?? '',
      pais: pais?.nombre ?? '',
      nivelEducativo: v.nivelEducativo ?? '',
      modalidad: v.modalidad ?? '',
      desde: v.desde ?? '',
      hasta: v.hasta ?? '',
      orden: (v.orden as FiltrosTablero['orden']) ?? 'recientes',
    };
  }

  fechas(publicacion: Publicacion): string {
    return `${fechaLarga(fechaTexto(publicacion.fechaInicio))} – ${fechaLarga(
      fechaTexto(publicacion.fechaFin),
    )}`;
  }

  etiquetaEstado(publicacion: Publicacion): string {
    return etiquetaPublicacion(publicacion.estado);
  }

  claseDeEstado(publicacion: Publicacion): string {
    return claseDeEstadoPublicacion(publicacion.estado);
  }

  logout(): void {
    this.auth.logout();
    location.assign('/login');
  }
}
