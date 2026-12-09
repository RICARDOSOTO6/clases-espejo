import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';
import { DocenteSolitarioService } from '../../../core/services/docente-solitario.service';
import { ResumenInvitacion } from '../../../core/models/docente-solitario.models';
import { extraerMensajeError } from '../../../core/utils/http-error.util';
import { fechaLarga, fechaHoraLarga, fechaTexto } from '../../../core/utils/fecha.util';
import {
  guardarInvitacionPendiente,
  olvidarInvitacionPendiente,
} from '../../../core/utils/invitacion-pendiente.util';
import { LogoCaceComponent } from '../../../shared/components/logo-cace/logo-cace.component';

/**
 * Página pública de una invitación privada: `/unirse/<token>`.
 *
 * Se puede abrir **sin sesión**: en ese caso no se muestra nada de la clase y se
 * ofrece entrar o registrarse, conservando el enlace. Con sesión se ve el
 * resumen (título, docente que la creó, materia y sesiones) y se puede aceptar o
 * rechazar. El enlace no da acceso a la clase hasta que se acepta.
 */
@Component({
  selector: 'app-unirse',
  imports: [RouterLink, LogoCaceComponent],
  templateUrl: './unirse.component.html',
})
export class UnirseComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly service = inject(DocenteSolitarioService);

  readonly token = this.route.snapshot.paramMap.get('token') ?? '';
  readonly autenticado = this.auth.isAuthenticated;

  readonly resumen = signal<ResumenInvitacion | null>(null);
  readonly cargando = signal(false);
  readonly aceptando = signal(false);
  readonly error = signal<string | null>(null);
  readonly mensaje = signal<string | null>(null);

  /** Ruta a la que hay que volver después de entrar o registrarse. */
  readonly volver = `/unirse/${this.token}`;

  constructor() {
    if (!this.autenticado) {
      // Se conserva durante el registro y la confirmación del correo.
      guardarInvitacionPendiente(this.volver);
      return;
    }

    this.cargar();
  }

  private cargar(): void {
    if (!this.token) {
      this.error.set('El enlace está incompleto: pide que te lo compartan otra vez.');
      return;
    }

    this.cargando.set(true);
    this.service.resumenInvitacion(this.token).subscribe({
      next: (resumen) => {
        this.resumen.set(resumen);
        this.cargando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.cargando.set(false);
        this.error.set(this.mensajeDelError(err));
      },
    });
  }

  /**
   * Los casos que importan se explican con palabras claras: enlace inexistente
   * (404), gastado, revocado o vencido (410) y clase cancelada (409).
   */
  private mensajeDelError(err: HttpErrorResponse): string {
    if (err.status === 401) {
      return 'Entra con tu cuenta para ver y aceptar esta invitación.';
    }
    if (err.status === 404) {
      return 'Esa invitación no existe. Revisa que el enlace esté completo o pide uno nuevo.';
    }
    if (err.status === 410) {
      return 'Esa invitación ya no sirve: se usó, se revocó o pasaron los 7 días. Pide un enlace nuevo a quien organiza la clase.';
    }
    if (err.status === 409) {
      return extraerMensajeError(err, 'Esa invitación ya no admite más docentes.');
    }
    return extraerMensajeError(err, 'No se pudo abrir la invitación');
  }

  aceptar(): void {
    if (this.aceptando()) return;
    this.aceptando.set(true);
    this.error.set(null);

    this.service.aceptarInvitacion(this.token).subscribe({
      next: (res) => {
        this.aceptando.set(false);
        olvidarInvitacionPendiente();
        this.router.navigate(['/proyectos', res.proyectoId], {
          queryParams: { aceptada: '1' },
        });
      },
      error: (err: HttpErrorResponse) => {
        this.aceptando.set(false);
        this.error.set(this.mensajeDelError(err));
      },
    });
  }

  rechazar(): void {
    this.service.rechazarInvitacion(this.token).subscribe({
      next: (res) => {
        olvidarInvitacionPendiente();
        this.mensaje.set(res.mensaje);
        this.resumen.set(null);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(this.mensajeDelError(err));
      },
    });
  }

  fechaClase(valor: string): string {
    return fechaLarga(fechaTexto(valor));
  }

  fechaSesion(valor: string): string {
    return fechaHoraLarga(valor);
  }
}
