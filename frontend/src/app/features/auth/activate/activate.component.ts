import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';
import { ActivateAccountDto } from '../../../core/models/auth.models';
import { extraerMensajeError } from '../../../core/utils/http-error.util';
import { GRADOS_ACADEMICOS, TIPOS_DOCUMENTO } from '../../../core/constants/catalogos';
import { esTextoValido } from '../../../core/utils/validators';
import { mensajeDeControl } from '../../../core/utils/formulario.util';

import { LogoCaceComponent } from '../../../shared/components/logo-cace/logo-cace.component';

@Component({
  selector: 'app-activate',
  imports: [ReactiveFormsModule, RouterLink, LogoCaceComponent],
  templateUrl: './activate.component.html',
})
export class ActivateComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);

  readonly grados = GRADOS_ACADEMICOS;
  readonly tiposDocumento = TIPOS_DOCUMENTO;

  token: string | null = null;
  correo = signal<string | null>(null);
  numeroEmpleado = signal<string | null>(null);

  form = this.fb.group({
    nombres: ['', [Validators.required, esTextoValido()]],
    apellidoPaterno: ['', [Validators.required, esTextoValido()]],
    apellidoMaterno: ['', [Validators.required, esTextoValido()]],
    tipoDocumento: ['DNI', Validators.required],
    dni: ['', Validators.required],
    gradoAcademico: ['', Validators.required],
    especialidad: ['', [Validators.required, esTextoValido()]],
    password: ['', [Validators.required, Validators.minLength(12)]],
    confirmar: ['', Validators.required],
    aceptaAviso: [false, Validators.requiredTrue],
  });

  error = signal<string | null>(null);
  loading = signal(false);
  showPassword = false;
  success = signal(false);
  tokenInvalido = signal(false);
  /** Una cuenta ya autenticada puede añadir esta institución sin crear otra. */
  readonly autenticado = this.auth.isAuthenticated;
  readonly vinculando = signal(false);
  readonly vinculado = signal<string | null>(null);

  vincularCuentaExistente(): void {
    if (!this.token || this.vinculando()) return;
    this.vinculando.set(true);
    this.error.set(null);
    this.auth.vincularInvitacion(this.token).subscribe({
      next: (res) => {
        this.vinculando.set(false);
        this.vinculado.set(res.mensaje);
      },
      error: (err: HttpErrorResponse) => {
        this.vinculando.set(false);
        this.error.set(extraerMensajeError(err, 'No se pudo vincular la institución.'));
      },
    });
  }

  ngOnInit(): void {
    this.token = this.route.snapshot.queryParamMap.get('token');
    if (!this.token) {
      this.tokenInvalido.set(true);
      return;
    }

    this.auth.validarTokenInvitacion(this.token).subscribe({
      next: (res) => {
        this.correo.set(res.correo);
        this.numeroEmpleado.set(res.numeroEmpleado);
      },
      error: (err: HttpErrorResponse) => {
        this.tokenInvalido.set(true);
        this.error.set(extraerMensajeError(err, 'El enlace no es válido o ha expirado.'));
      },
    });
  }

  mensajeDe(campo: string): string | null {
    return mensajeDeControl(this.form, campo, {
      required: 'Este campo es obligatorio',
      minlength: 'Mínimo 12 caracteres',
      textoInvalido: 'Escribe un valor válido (solo letras, sin secuencias aleatorias)',
    });
  }

  get passwordsNoCoinciden(): boolean {
    const { password, confirmar } = this.form.value;
    return !!password && !!confirmar && password !== confirmar;
  }

  submit(): void {
    if (this.loading()) return;

    if (this.form.invalid || this.passwordsNoCoinciden || !this.token) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.error.set(null);

    const v = this.form.value;
    const dto: ActivateAccountDto = {
      token: this.token,
      nombres: v.nombres!,
      apellidoPaterno: v.apellidoPaterno!,
      apellidoMaterno: v.apellidoMaterno!,
      tipoDocumento: v.tipoDocumento ?? 'DNI',
      dni: v.dni!,
      gradoAcademico: v.gradoAcademico!,
      especialidad: v.especialidad!,
      password: v.password!,
      aceptaAviso: v.aceptaAviso === true,
    };

    this.auth.activarCuenta(dto).subscribe({
      next: () => {
        this.loading.set(false);
        this.success.set(true);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(extraerMensajeError(err, 'Error al activar la cuenta'));
      },
    });
  }
}
