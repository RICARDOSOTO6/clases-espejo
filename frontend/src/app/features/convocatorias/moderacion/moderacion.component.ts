import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';
import { ConvocatoriasService } from '../../../core/services/convocatorias.service';
import { LayoutComponent } from '../../../shared/components/layout/layout.component';
import { PublicacionModerada } from '../../../core/models/convocatoria.models';
import { extraerMensajeError } from '../../../core/utils/http-error.util';
import { fechaLarga, fechaTexto } from '../../../core/utils/fecha.util';
import {
  claseDeEstadoPublicacion,
  claseDePostulacion,
  etiquetaPostulacion,
  etiquetaPublicacion,
  inicioDe,
} from '../apoyo';

/**
 * Moderación de «Buscar par» para la CACE (fase 2).
 *
 * La CACE no publica ni acepta por los docentes: revisa, oculta por abuso y
 * cierra con motivo. Las dos acciones exigen motivo y queda registrado quién lo
 * hizo, para que la auditoría exista de verdad.
 */
@Component({
  selector: 'app-convocatorias-moderacion',
  imports: [ReactiveFormsModule, LayoutComponent],
  templateUrl: './moderacion.component.html',
  styleUrl: '../convocatorias.css',
})
export class ModeracionConvocatoriasComponent {
  private readonly auth = inject(AuthService);
  private readonly service = inject(ConvocatoriasService);
  private readonly fb = inject(FormBuilder);

  readonly publicaciones = signal<PublicacionModerada[]>([]);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly exito = signal<string | null>(null);
  readonly trabajando = signal<number | null>(null);

  /** Publicación sobre la que se está escribiendo el motivo. */
  readonly accionando = signal<{ id: number; tipo: 'ocultar' | 'cerrar' } | null>(
    null,
  );

  readonly rolLayout = computed(() =>
    this.auth.currentUser()?.rol === 'SECRETARIA_CACE'
      ? 'SECRETARIA_CACE'
      : 'PRESIDENTE_CACE',
  );

  readonly nombreUsuario = computed(() => {
    const u = this.auth.currentUser();
    return u ? `${u.nombres} ${u.apellidoPaterno}`.trim() : '';
  });

  readonly homeRoute = computed(() => inicioDe(this.rolLayout()));

  filtros = this.fb.group({
    estado: [''],
    texto: [''],
  });

  motivo = this.fb.group({
    texto: ['', [Validators.required, Validators.maxLength(500)]],
  });

  constructor() {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.service
      .moderacion({
        estado: this.filtros.value.estado ?? '',
        texto: this.filtros.value.texto ?? '',
      })
      .subscribe({
        next: (publicaciones) => {
          this.publicaciones.set(publicaciones);
          this.cargando.set(false);
        },
        error: (err: HttpErrorResponse) => {
          this.cargando.set(false);
          this.error.set(
            extraerMensajeError(err, 'No se pudo cargar la moderación'),
          );
        },
      });
  }

  etiquetaEstado(estado: string): string {
    return etiquetaPublicacion(estado);
  }

  claseEstado(estado: string): string {
    return claseDeEstadoPublicacion(estado);
  }

  etiquetaDePostulacion(estado: string): string {
    return etiquetaPostulacion(estado);
  }

  /** Se usa en la lista de postulaciones (el chip de color). */
  clasePostulacion(estado: string): string {
    return claseDePostulacion(estado);
  }

  abierta(publicacion: PublicacionModerada): boolean {
    return (
      publicacion.estado === 'PUBLICADA' ||
      publicacion.estado === 'CON_POSTULACIONES'
    );
  }

  fechas(publicacion: PublicacionModerada): string {
    return `${fechaLarga(fechaTexto(publicacion.publicadaEn))} · vence ${fechaLarga(
      fechaTexto(publicacion.expiraEn),
    )}`;
  }

  abrir(id: number, tipo: 'ocultar' | 'cerrar'): void {
    this.accionando.set({ id, tipo });
    this.motivo.reset({ texto: '' });
    this.error.set(null);
  }

  cancelarAccion(): void {
    this.accionando.set(null);
  }

  confirmar(): void {
    const accion = this.accionando();
    if (!accion) return;
    if (this.motivo.invalid) {
      this.motivo.markAllAsTouched();
      this.error.set('El motivo es obligatorio: queda en la auditoría.');
      return;
    }

    this.trabajando.set(accion.id);
    this.error.set(null);
    const motivo = this.motivo.value.texto ?? '';
    const peticion =
      accion.tipo === 'ocultar'
        ? this.service.ocultar(accion.id, motivo)
        : this.service.cerrarComoCace(accion.id, motivo);

    peticion.subscribe({
      next: (respuesta) => {
        this.trabajando.set(null);
        this.accionando.set(null);
        this.exito.set(respuesta.mensaje);
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        this.trabajando.set(null);
        this.error.set(extraerMensajeError(err, 'No se pudo moderar'));
      },
    });
  }

  logout(): void {
    this.auth.logout();
    location.assign('/login');
  }
}
