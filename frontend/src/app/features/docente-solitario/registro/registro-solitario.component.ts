import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { DocenteSolitarioService } from '../../../core/services/docente-solitario.service';
import { GRADOS_ACADEMICOS, PAISES } from '../../../core/constants/catalogos';
import { esTextoValido } from '../../../core/utils/validators';
import { mensajeDeControl } from '../../../core/utils/formulario.util';
import { extraerMensajeError } from '../../../core/utils/http-error.util';
import { RegistroDocenteSolitarioDto } from '../../../core/models/docente-solitario.models';
import { guardarInvitacionPendiente } from '../../../core/utils/invitacion-pendiente.util';
import { LogoCaceComponent } from '../../../shared/components/logo-cace/logo-cace.component';

/** Presentación breve: máximo del servidor. */
const PRESENTACION_MAXIMA = 500;

/**
 * Alta pública del **docente sin institución**.
 *
 * No se pide documento (el servidor genera un identificador interno `SOLO-…`) ni
 * datos de institución: la cuenta queda lista como docente independiente en
 * cuanto se confirma el correo. Si la persona llegó por una invitación privada,
 * el token viaja en `?volver=` para que lo recupere al terminar.
 */
@Component({
  selector: 'app-registro-solitario',
  imports: [ReactiveFormsModule, RouterLink, LogoCaceComponent],
  templateUrl: './registro-solitario.component.html',
})
export class RegistroSolitarioComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(DocenteSolitarioService);

  readonly paises = PAISES;
  readonly grados = GRADOS_ACADEMICOS;
  readonly presentacionMaxima = PRESENTACION_MAXIMA;

  readonly error = signal<string | null>(null);
  readonly loading = signal(false);
  readonly mostrarPassword = signal(false);

  /** A dónde volver si se llegó por un enlace de invitación. */
  private readonly volver = this.route.snapshot.queryParamMap.get('volver') ?? '';

  form = this.fb.group({
    nombres: ['', [Validators.required, esTextoValido()]],
    apellidoPaterno: ['', [Validators.required, esTextoValido()]],
    apellidoMaterno: ['', [Validators.required, esTextoValido()]],
    correo: ['', [Validators.required, Validators.email]],
    paisCodigo: ['', [Validators.required]],
    materiaPrincipal: ['', [Validators.required]],
    gradoAcademico: ['', [Validators.required]],
    especialidad: ['', [Validators.required]],
    presentacion: ['', [Validators.maxLength(PRESENTACION_MAXIMA)]],
    password: ['', [Validators.required, Validators.minLength(12)]],
    aceptaAviso: [false, [Validators.requiredTrue]],
  });

  mensajeDe(campo: string): string | null {
    return mensajeDeControl(this.form, campo, {
      required: 'Este campo es obligatorio',
      email: 'Escribe un correo válido',
      minlength: 'La contraseña necesita al menos 12 caracteres',
      maxlength: `No puede pasar de ${PRESENTACION_MAXIMA} caracteres`,
      textoInvalido: 'Escribe un valor válido (solo letras, sin secuencias aleatorias)',
    });
  }

  submit(): void {
    if (this.loading()) return;

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const v = this.form.value;
    const pais = PAISES.find((p) => p.codigo === v.paisCodigo);

    const dto: RegistroDocenteSolitarioDto = {
      nombres: (v.nombres ?? '').trim(),
      apellidoPaterno: (v.apellidoPaterno ?? '').trim(),
      apellidoMaterno: (v.apellidoMaterno ?? '').trim(),
      correo: (v.correo ?? '').trim(),
      pais: pais?.nombre ?? '',
      codigoPais: v.paisCodigo ?? '',
      materiaPrincipal: (v.materiaPrincipal ?? '').trim(),
      gradoAcademico: v.gradoAcademico ?? '',
      especialidad: (v.especialidad ?? '').trim(),
      presentacion: (v.presentacion ?? '').trim(),
      password: v.password ?? '',
      aceptaAviso: v.aceptaAviso === true,
    };

    this.loading.set(true);
    this.error.set(null);

    this.service.registrar(dto).subscribe({
      next: (res) => {
        this.loading.set(false);
        // El enlace de invitación se conserva mientras se confirma el correo.
        if (this.volver) {
          guardarInvitacionPendiente(this.volver);
        }
        this.router.navigate(['/login'], {
          queryParams: {
            registrado: '1',
            aviso: res.mensaje,
            ...(this.volver ? { volver: this.volver } : {}),
          },
        });
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(extraerMensajeError(err, 'No se pudo crear la cuenta'));
      },
    });
  }
}
