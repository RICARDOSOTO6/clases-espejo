import { Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import {
  DirectorioService,
  DocenteDelDirectorio,
  etiquetaDeAfinidad,
} from '../../core/services/directorio.service';
import { extraerMensajeError } from '../../core/utils/http-error.util';
import { LayoutComponent } from '../../shared/components/layout/layout.component';

/**
 * Directorio de docentes de «Buscar par».
 *
 * La pantalla sirve para descubrir a una persona y pedirle una colaboración
 * dirigida. No crea un segundo flujo: la tarjeta solo lleva al formulario de
 * solicitudes con el destinatario ya elegido.
 */
@Component({
  selector: 'app-directorio-docentes',
  imports: [ReactiveFormsModule, RouterLink, LayoutComponent],
  templateUrl: './directorio-docentes.component.html',
  styleUrl: './directorio-docentes.component.css',
})
export class DirectorioDocentesComponent {
  private readonly auth = inject(AuthService);
  private readonly directorio = inject(DirectorioService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  readonly filtros = this.fb.group({
    texto: [''],
    materia: [''],
  });

  readonly docentes = signal<DocenteDelDirectorio[]>([]);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly total = signal(0);
  readonly pagina = signal(1);
  readonly tamanoPagina = 10;

  readonly etiquetaDeAfinidad = etiquetaDeAfinidad;

  readonly nombreUsuario = computed(() => {
    const u = this.auth.currentUser();
    return u ? `${u.nombres} ${u.apellidoPaterno}`.trim() : '';
  });

  readonly rolLayout = computed(() =>
    this.auth.currentUser()?.perteneceALaComunidad ? 'DOCENTE_SOLITARIO' : 'DOCENTE',
  );

  readonly homeRoute = computed(() => '/panel');
  readonly hayAnterior = computed(() => this.pagina() > 1);
  readonly haySiguiente = computed(() => this.pagina() * this.tamanoPagina < this.total());

  constructor() {
    this.cargar();
  }

  buscar(): void {
    this.cargar(1);
  }

  logout(): void {
    this.auth.logout();
  }

  limpiar(): void {
    this.filtros.reset({ texto: '', materia: '' });
    this.cargar(1);
  }

  cargar(pagina = 1): void {
    this.cargando.set(true);
    this.error.set(null);
    const v = this.filtros.value;
    this.directorio
      .buscar({
        texto: v.texto ?? '',
        materia: v.materia ?? '',
        pagina,
      })
      .subscribe({
        next: (respuesta) => {
          this.docentes.set(respuesta.items);
          this.total.set(respuesta.total);
          this.pagina.set(respuesta.pagina);
          this.cargando.set(false);
        },
        error: (err: HttpErrorResponse) => {
          this.docentes.set([]);
          this.total.set(0);
          this.cargando.set(false);
          this.error.set(extraerMensajeError(err, 'No se pudo cargar el directorio de docentes'));
        },
      });
  }

  irAnterior(): void {
    if (this.hayAnterior()) this.cargar(this.pagina() - 1);
  }

  irSiguiente(): void {
    if (this.haySiguiente()) this.cargar(this.pagina() + 1);
  }

  /** La tarjeta no crea nada: abre el formulario existente con el destino elegido. */
  solicitar(docente: DocenteDelDirectorio): void {
    void this.router.navigate(['/solicitudes/nueva'], {
      queryParams: {
        docente: docente.usuarioId,
        nombre: docente.nombre,
        tipo: docente.tipoPertenencia,
        institucion: docente.institucion?.nombre ?? '',
        materia: docente.materias[0] ?? '',
      },
    });
  }

  iniciales(nombre: string): string {
    const partes = nombre.trim().split(/\s+/).filter(Boolean);
    return `${partes[0]?.charAt(0) ?? ''}${partes[1]?.charAt(0) ?? ''}`.toUpperCase();
  }

  pertenencia(docente: DocenteDelDirectorio): string {
    if (docente.tipoPertenencia === 'COMUNIDAD') {
      return 'Comunidad de Apoyo a Clases Espejo';
    }
    return docente.institucion?.nombre ?? 'Institución';
  }
}
