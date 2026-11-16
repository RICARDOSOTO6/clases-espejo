import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';
import { ConvocatoriasService } from '../../../core/services/convocatorias.service';
import { LayoutComponent } from '../../../shared/components/layout/layout.component';
import {
  Postulacion,
  Publicacion,
} from '../../../core/models/convocatoria.models';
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
 * «Mis publicaciones»: lo que el docente publicó, con las postulaciones que
 * recibió.
 *
 * Aceptar una postulación crea la clase con dos docentes y cierra la
 * publicación (la API lo hace de una vez); rechazar no crea nada. Cada acción
 * pide confirmación aquí mismo, y el rechazo admite un motivo que la otra
 * persona recibirá por correo.
 */
@Component({
  selector: 'app-convocatorias-mias',
  imports: [ReactiveFormsModule, RouterLink, LayoutComponent],
  templateUrl: './mias.component.html',
  styleUrl: '../convocatorias.css',
})
export class MisConvocatoriasComponent {
  private readonly auth = inject(AuthService);
  private readonly service = inject(ConvocatoriasService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);

  readonly publicaciones = signal<Publicacion[]>([]);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly exito = signal<string | null>(null);
  readonly trabajando = signal<number | null>(null);

  /** Postulación a la que se le está escribiendo el motivo del rechazo. */
  readonly rechazando = signal<number | null>(null);
  /** Publicación a la que se le está escribiendo el motivo del cierre. */
  readonly cerrando = signal<number | null>(null);

  readonly nombreUsuario = computed(() => {
    const u = this.auth.currentUser();
    return u ? `${u.nombres} ${u.apellidoPaterno}`.trim() : '';
  });

  readonly rolLayout = computed(() =>
    this.auth.currentUser()?.perteneceALaComunidad
      ? 'DOCENTE_SOLITARIO'
      : 'DOCENTE',
  );

  readonly homeRoute = computed(() => inicioDe(this.rolLayout()));

  motivo = this.fb.group({
    texto: ['', [Validators.maxLength(500)]],
  });

  constructor() {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.service.mias().subscribe({
      next: (publicaciones) => {
        this.publicaciones.set(publicaciones);
        this.cargando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.cargando.set(false);
        this.error.set(
          extraerMensajeError(err, 'No se pudieron cargar tus publicaciones'),
        );
      },
    });
  }

  // --- Textos de apoyo ---

  etiquetaEstado(estado: string): string {
    return etiquetaPublicacion(estado);
  }

  claseEstado(estado: string): string {
    return claseDeEstadoPublicacion(estado);
  }

  etiquetaDePostulacion(estado: string): string {
    return etiquetaPostulacion(estado);
  }

  clasePostulacion(estado: string): string {
    return claseDePostulacion(estado);
  }

  fechas(publicacion: Publicacion): string {
    return `${fechaLarga(fechaTexto(publicacion.fechaInicio))} – ${fechaLarga(
      fechaTexto(publicacion.fechaFin),
    )}`;
  }

  abierta(publicacion: Publicacion): boolean {
    return (
      publicacion.estado === 'PUBLICADA' ||
      publicacion.estado === 'CON_POSTULACIONES'
    );
  }

  puedePublicar(publicacion: Publicacion): boolean {
    return (
      publicacion.estado === 'BORRADOR' ||
      publicacion.estado === 'CERRADA' ||
      publicacion.estado === 'VENCIDA' ||
      publicacion.estado === 'CANCELADA'
    );
  }

  pendientes(publicacion: Publicacion): Postulacion[] {
    return (publicacion.postulaciones ?? []).filter(
      (p) => p.estado === 'ENVIADA',
    );
  }

  // --- Acciones ---

  publicar(publicacion: Publicacion): void {
    this.trabajando.set(publicacion.id);
    this.error.set(null);
    this.service.publicar(publicacion.id, 30).subscribe({
      next: () => {
        this.trabajando.set(null);
        this.exito.set('La publicación ya está en el tablero durante 30 días.');
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        this.trabajando.set(null);
        this.error.set(extraerMensajeError(err, 'No se pudo publicar'));
      },
    });
  }

  abrirCierre(publicacion: Publicacion): void {
    this.cerrando.set(publicacion.id);
    this.rechazando.set(null);
    this.motivo.reset({ texto: '' });
  }

  confirmarCierre(publicacion: Publicacion): void {
    this.trabajando.set(publicacion.id);
    this.error.set(null);
    this.service.cerrar(publicacion.id, this.motivo.value.texto ?? '').subscribe({
      next: () => {
        this.trabajando.set(null);
        this.cerrando.set(null);
        this.exito.set(
          'Publicación cerrada. Las postulaciones que esperaban quedaron sin efecto.',
        );
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        this.trabajando.set(null);
        this.error.set(extraerMensajeError(err, 'No se pudo cerrar'));
      },
    });
  }

  cancelar(publicacion: Publicacion): void {
    this.trabajando.set(publicacion.id);
    this.error.set(null);
    this.service.cancelar(publicacion.id).subscribe({
      next: (respuesta) => {
        this.trabajando.set(null);
        this.exito.set(respuesta.mensaje);
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        this.trabajando.set(null);
        this.error.set(extraerMensajeError(err, 'No se pudo cancelar'));
      },
    });
  }

  aceptar(publicacion: Publicacion, postulacion: Postulacion): void {
    this.trabajando.set(publicacion.id);
    this.error.set(null);
    this.service.aceptar(publicacion.id, postulacion.id).subscribe({
      next: (respuesta) => {
        this.trabajando.set(null);
        this.exito.set(
          `${respuesta.mensaje} ${respuesta.publicacionAbierta ? 'La publicación sigue en el tablero para los docentes que faltan.' : ''}`.trim(),
        );
        // Se recarga para ver la clase y el cupo al día. No se navega: con un
        // cupo de tres o cuatro, el creador sigue aceptando desde aquí.
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        this.trabajando.set(null);
        this.error.set(extraerMensajeError(err, 'No se pudo aceptar'));
      },
    });
  }

  abrirRechazo(postulacion: Postulacion): void {
    this.rechazando.set(postulacion.id);
    this.cerrando.set(null);
    this.motivo.reset({ texto: '' });
  }

  confirmarRechazo(publicacion: Publicacion, postulacion: Postulacion): void {
    this.trabajando.set(publicacion.id);
    this.error.set(null);
    this.service
      .rechazar(publicacion.id, postulacion.id, this.motivo.value.texto ?? '')
      .subscribe({
        next: () => {
          this.trabajando.set(null);
          this.rechazando.set(null);
          this.exito.set(
            `Rechazaste la postulación de ${postulacion.docente.nombre}. La persona recibió el aviso.`,
          );
          this.cargar();
        },
        error: (err: HttpErrorResponse) => {
          this.trabajando.set(null);
          this.error.set(extraerMensajeError(err, 'No se pudo rechazar'));
        },
      });
  }

  cerrarFormulario(): void {
    this.rechazando.set(null);
    this.cerrando.set(null);
  }

  logout(): void {
    this.auth.logout();
    location.assign('/login');
  }
}
