import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';
import { LoginChallenge } from '../../../core/models/auth.models';
import { IdentidadCaceService } from '../../../core/services/identidad-cace.service';
import { extraerMensajeError } from '../../../core/utils/http-error.util';
import { mensajeDeControl } from '../../../core/utils/formulario.util';
import { leerInvitacionPendiente } from '../../../core/utils/invitacion-pendiente.util';
import { LogoCaceComponent } from '../../../shared/components/logo-cace/logo-cace.component';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, LogoCaceComponent],
  templateUrl: './login.component.html',
})
export class LoginComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  /**
   * Identidad de la CACE: la portada del acceso es justo lo que se ve antes de
   * entrar, así que tiene que llevar el logo, el lema y el nombre de la
   * comunidad que haya configurado la presidencia (con respaldo si no hay).
   *
   * Los premios **no** salen aquí: se exhiben en la sección «Comunidad», que ya
   * está dentro de la aplicación.
   */
  private readonly identidad = inject(IdentidadCaceService);

  /** Logo, lema y descripción de la CACE, ya con respaldo. */
  readonly logo = this.identidad.logo;
  readonly logoPersonalizado = this.identidad.logoPersonalizado;
  readonly lema = this.identidad.lema;
  readonly descripcion = this.identidad.descripcion;

  form = this.fb.group({
    correo: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  /** Reto temporal cuando la cuenta tiene TOTP activo. */
  challenge = signal<LoginChallenge | null>(null);
  codigoForm = this.fb.group({
    codigo: ['', [Validators.required, Validators.minLength(6)]],
  });
  usandoRecuperacion = signal(false);
  totpLoading = signal(false);
  totpError = signal<string | null>(null);

  error = signal<string | null>(null);
  loading = signal(false);
  showPassword = false;
  success = false;
  /** Mensaje del registro, cuando tiene algo que explicar (alta pendiente…). */
  avisoRegistro = '';
  /** Aviso tras pedir de nuevo el correo de confirmación. */
  avisoConfirmacion = signal<string | null>(null);
  reenviando = signal(false);
  /** Invitación privada pendiente: a dónde volver después de entrar. */
  private volver = '';

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    this.success = params.has('registrado');
    this.avisoRegistro = params.get('aviso') ?? '';

    // Si venía de una invitación privada, se le devuelve allí al entrar.
    const volver = params.get('volver') ?? leerInvitacionPendiente();
    if (volver.startsWith('/unirse/') || volver.startsWith('/activate?token=')) {
      this.volver = volver;
    }

    const user = this.auth.currentUser();
    if (this.auth.isAuthenticated && user) {
      this.irDespuesDeEntrar();
    }
  }

  private irDespuesDeEntrar(): void {
    // Un enlace de invitación pendiente manda sobre el panel: es lo que la
    // persona estaba haciendo cuando se registró.
    if (this.volver) {
      this.router.navigateByUrl(this.volver);
      return;
    }
    const usuario = this.auth.currentUser();
    // Fase 5: un solo panel de docente. Tener institución o no cambia lo que se
    // muestra dentro, no la puerta por la que se entra.
    this.router.navigate([usuario?.debeAceptarAviso !== false ? '/aceptar-aviso' : '/panel']);
  }

  mensajeDe(campo: 'correo' | 'password'): string | null {
    return mensajeDeControl(this.form, campo, {
      required: 'Este campo es obligatorio',
      email: 'Introduce un correo válido',
      minlength: 'Mínimo 6 caracteres',
    });
  }

  /** Pide otro enlace de confirmación para el correo escrito en el formulario. */
  reenviarConfirmacion(): void {
    const correo = this.form.value.correo ?? '';
    if (!correo) {
      this.error.set('Escribe tu correo para reenviar la confirmación.');
      return;
    }

    this.reenviando.set(true);
    this.avisoConfirmacion.set(null);
    this.auth.reenviarConfirmacion(correo).subscribe({
      next: (res) => {
        this.reenviando.set(false);
        this.avisoConfirmacion.set(res.mensaje);
      },
      error: (err: HttpErrorResponse) => {
        this.reenviando.set(false);
        this.error.set(extraerMensajeError(err, 'No se pudo reenviar la confirmación'));
      },
    });
  }

  submit(): void {
    if (this.loading()) return;

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.error.set(null);

    const { correo, password } = this.form.value;

    this.auth.login(correo!, password!).subscribe({
      next: (res) => {
        this.loading.set(false);
        if ('requiereTotp' in res) {
          this.challenge.set(res);
          this.error.set(null);
          this.codigoForm.reset();
          return;
        }
        this.form.reset();
        this.irDespuesDeEntrar();
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(extraerMensajeError(err, 'Error al iniciar sesión'));
        this.form.reset();
      },
    });
  }

  verificarCodigo(): void {
    const reto = this.challenge();
    if (!reto || this.totpLoading()) return;
    if (this.codigoForm.invalid) {
      this.codigoForm.markAllAsTouched();
      return;
    }

    this.totpLoading.set(true);
    this.totpError.set(null);
    this.auth.verificarTotp(reto.challengeToken, this.codigoForm.value.codigo!).subscribe({
      next: () => {
        this.totpLoading.set(false);
        this.challenge.set(null);
        this.irDespuesDeEntrar();
      },
      error: (err: HttpErrorResponse) => {
        this.totpLoading.set(false);
        this.totpError.set(extraerMensajeError(err, 'No se pudo verificar el código'));
      },
    });
  }

  alternarRecuperacion(): void {
    this.usandoRecuperacion.update((valor) => !valor);
    this.codigoForm.controls.codigo.setValue('');
    this.totpError.set(null);
  }

  volverAlLogin(): void {
    this.challenge.set(null);
    this.codigoForm.reset();
    this.totpError.set(null);
    this.usandoRecuperacion.set(false);
  }
}
