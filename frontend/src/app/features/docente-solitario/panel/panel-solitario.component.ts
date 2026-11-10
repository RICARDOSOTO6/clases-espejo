import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';
import { DocenteSolitarioService } from '../../../core/services/docente-solitario.service';
import { LayoutComponent } from '../../../shared/components/layout/layout.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import {
  ClaseSolitaria,
  PerfilSolitario,
} from '../../../core/models/docente-solitario.models';
import { GRADOS_ACADEMICOS, PAISES } from '../../../core/constants/catalogos';
import { esTextoValido } from '../../../core/utils/validators';
import { extraerMensajeError } from '../../../core/utils/http-error.util';
import { mensajeDeControl } from '../../../core/utils/formulario.util';
import { fechaLarga, fechaHoraLarga, fechaTexto } from '../../../core/utils/fecha.util';

type Aviso = { tipo: 'ok' | 'error'; texto: string };

/**
 * Inicio del **docente sin institución**.
 *
 * Dos cosas y nada más: su perfil editable y sus clases. Una clase puede estar en
 * borrador, publicada (con un enlace privado que solo se muestra una vez),
 * aceptada por otro docente (y entonces se abre ya como clase espejo) o cerrada.
 */
@Component({
  selector: 'app-panel-solitario',
  imports: [ReactiveFormsModule, RouterLink, LayoutComponent, ModalComponent],
  templateUrl: './panel-solitario.component.html',
})
export class PanelSolitarioComponent {
  private readonly auth = inject(AuthService);
  private readonly service = inject(DocenteSolitarioService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  readonly perfil = signal<PerfilSolitario | null>(null);
  readonly clases = signal<ClaseSolitaria[]>([]);
  readonly cargando = signal(true);
  readonly guardandoPerfil = signal(false);
  readonly ocupado = signal<number | null>(null);
  readonly aviso = signal<Aviso | null>(null);
  readonly paises = PAISES;
  readonly grados = GRADOS_ACADEMICOS;

  /** URL recién generada: se enseña una vez y no se puede recuperar. */
  readonly enlaceRecienCreado = signal<{ clase: number; url: string } | null>(null);
  readonly copiado = signal(false);

  /** Confirmación de acciones destructivas. */
  readonly confirmacion = signal<
    { clase: ClaseSolitaria; accion: 'revocar' | 'cancelar' } | null
  >(null);

  readonly nombreUsuario = computed(() => {
    const p = this.perfil();
    return p ? `${p.nombres} ${p.apellidoPaterno}`.trim() : '';
  });

  /** Bandera de la cabecera: el mismo proveedor que usa el panel del docente. */
  readonly banderaUrl = computed(() => {
    const codigo = this.perfil()?.codigoPais ?? '';
    return /^[A-Za-z]{2}$/.test(codigo)
      ? `https://flagcdn.com/w40/${codigo.toLowerCase()}.png`
      : null;
  });

  /** Clases que creó, separadas de las que aceptó. */
  readonly creadas = computed(() => this.clases().filter((c) => c.rol === 'CREADOR'));
  readonly invitadas = computed(() => this.clases().filter((c) => c.rol === 'INVITADO'));

  form = this.fb.group({
    nombres: ['', [Validators.required, esTextoValido()]],
    apellidoPaterno: ['', [Validators.required, esTextoValido()]],
    apellidoMaterno: ['', [Validators.required, esTextoValido()]],
    paisCodigo: ['', [Validators.required]],
    materiaPrincipal: ['', [Validators.required]],
    gradoAcademico: ['', [Validators.required]],
    especialidad: ['', [Validators.required]],
    presentacion: ['', [Validators.maxLength(500)]],
  });

  constructor() {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.service.perfil().subscribe({
      next: (perfil) => {
        this.perfil.set(perfil);
        this.form.patchValue({
          nombres: perfil.nombres,
          apellidoPaterno: perfil.apellidoPaterno,
          apellidoMaterno: perfil.apellidoMaterno,
          paisCodigo: perfil.codigoPais,
          materiaPrincipal: perfil.materiaPrincipal,
          gradoAcademico: perfil.gradoAcademico,
          especialidad: perfil.especialidad,
          presentacion: perfil.presentacion,
        });
        this.cargarClases();
      },
      error: (err: HttpErrorResponse) => {
        this.cargando.set(false);
        this.avisar('error', extraerMensajeError(err, 'No se pudo cargar tu perfil'));
      },
    });
  }

  private cargarClases(): void {
    this.service.clases().subscribe({
      next: (clases) => {
        this.clases.set(clases);
        this.cargando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.clases.set([]);
        this.cargando.set(false);
        this.avisar('error', extraerMensajeError(err, 'No se pudieron cargar tus clases'));
      },
    });
  }

  mensajeDe(campo: string): string | null {
    return mensajeDeControl(this.form, campo, {
      required: 'Este campo es obligatorio',
      maxlength: 'No puede pasar de 500 caracteres',
      textoInvalido: 'Escribe un valor válido (solo letras, sin secuencias aleatorias)',
    });
  }

  guardarPerfil(): void {
    if (this.guardandoPerfil()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.avisar('error', 'Revisa los campos marcados antes de guardar.');
      return;
    }

    const v = this.form.value;
    const pais = PAISES.find((p) => p.codigo === v.paisCodigo);

    this.guardandoPerfil.set(true);
    this.service
      .guardarPerfil({
        nombres: (v.nombres ?? '').trim(),
        apellidoPaterno: (v.apellidoPaterno ?? '').trim(),
        apellidoMaterno: (v.apellidoMaterno ?? '').trim(),
        pais: pais?.nombre ?? '',
        codigoPais: v.paisCodigo ?? '',
        materiaPrincipal: (v.materiaPrincipal ?? '').trim(),
        gradoAcademico: v.gradoAcademico ?? '',
        especialidad: (v.especialidad ?? '').trim(),
        presentacion: (v.presentacion ?? '').trim(),
      })
      .subscribe({
        next: (perfil) => {
          this.perfil.set(perfil);
          this.guardandoPerfil.set(false);
          // El nombre y el país también están en la cabecera del panel.
          this.auth.getPerfil().subscribe({ error: () => {} });
          this.avisar('ok', 'Perfil actualizado.');
        },
        error: (err: HttpErrorResponse) => {
          this.guardandoPerfil.set(false);
          this.avisar('error', extraerMensajeError(err, 'No se pudo guardar el perfil'));
        },
      });
  }

  /** Publica el borrador y deja la URL a la vista (una sola vez). */
  publicar(clase: ClaseSolitaria): void {
    if (this.ocupado() != null) return;
    this.ocupado.set(clase.id);
    this.service.publicar(clase.id).subscribe({
      next: (publicada) => {
        this.ocupado.set(null);
        this.copiado.set(false);
        if (publicada.url) {
          this.enlaceRecienCreado.set({ clase: publicada.id, url: publicada.url });
          this.copiarEnlace(publicada.url);
        }
        this.reemplazar(publicada);
        this.avisar('ok', 'Clase publicada. Comparte el enlace con el otro docente.');
      },
      error: (err: HttpErrorResponse) => {
        this.ocupado.set(null);
        this.avisar('error', extraerMensajeError(err, 'No se pudo publicar la clase'));
      },
    });
  }

  copiarEnlace(url: string): void {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(url).then(
      () => this.copiado.set(true),
      () => this.copiado.set(false),
    );
  }

  pedirConfirmacion(clase: ClaseSolitaria, accion: 'revocar' | 'cancelar'): void {
    this.confirmacion.set({ clase, accion });
  }

  cerrarConfirmacion(): void {
    this.confirmacion.set(null);
  }

  ejecutarConfirmacion(): void {
    const pendiente = this.confirmacion();
    if (!pendiente) return;
    const { clase, accion } = pendiente;
    this.confirmacion.set(null);
    this.ocupado.set(clase.id);

    if (accion === 'revocar') {
      this.service.revocar(clase.id).subscribe({
        next: (actualizada) => {
          this.ocupado.set(null);
          this.reemplazar(actualizada);
          this.olvidarEnlace(clase.id);
          this.avisar('ok', 'Enlace revocado: ya no sirve para nadie.');
        },
        error: (err: HttpErrorResponse) => {
          this.ocupado.set(null);
          this.avisar('error', extraerMensajeError(err, 'No se pudo revocar el enlace'));
        },
      });
      return;
    }

    this.service.cancelar(clase.id).subscribe({
      next: (res) => {
        this.ocupado.set(null);
        this.olvidarEnlace(clase.id);
        this.cargarClases();
        this.avisar('ok', res.mensaje);
      },
      error: (err: HttpErrorResponse) => {
        this.ocupado.set(null);
        this.avisar('error', extraerMensajeError(err, 'No se pudo cancelar la clase'));
      },
    });
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }

  // --- Presentación ---

  etiquetaEstado(clase: ClaseSolitaria): string {
    switch (clase.estado) {
      case 'BORRADOR':
        return 'Borrador';
      case 'ACTIVA':
        return 'Publicada, esperando al otro docente';
      case 'USADA':
        return 'Clase formada';
      case 'REVOCADA':
        return 'Enlace revocado';
      case 'VENCIDA':
        return 'Enlace vencido';
      case 'CANCELADA':
        return 'Cancelada';
      default:
        return clase.estado;
    }
  }

  claseDeEstado(clase: ClaseSolitaria): string {
    switch (clase.estado) {
      case 'USADA':
        return 'estado aprobada';
      case 'CANCELADA':
      case 'REVOCADA':
      case 'VENCIDA':
        return 'estado cancelada';
      case 'ACTIVA':
        return 'estado pendiente';
      default:
        return 'estado';
    }
  }

  fechaClase(clase: ClaseSolitaria): string {
    return fechaLarga(fechaTexto(clase.fechaInicio));
  }

  fechaSesion(fechaHora: string): string {
    return fechaHoraLarga(fechaHora);
  }

  /** Día en el que deja de servir el enlace privado. */
  fechaDeCaducidad(clase: ClaseSolitaria): string {
    return clase.expiraEn ? fechaLarga(fechaTexto(clase.expiraEn)) : '';
  }

  puedeEditar(clase: ClaseSolitaria): boolean {
    return clase.rol === 'CREADOR' && clase.proyectoId == null && clase.estado !== 'CANCELADA';
  }

  puedePublicar(clase: ClaseSolitaria): boolean {
    return (
      clase.rol === 'CREADOR' &&
      clase.proyectoId == null &&
      (clase.estado === 'BORRADOR' || clase.estado === 'REVOCADA' || clase.estado === 'VENCIDA')
    );
  }

  puedeRevocar(clase: ClaseSolitaria): boolean {
    return clase.rol === 'CREADOR' && clase.estado === 'ACTIVA';
  }

  puedeCancelar(clase: ClaseSolitaria): boolean {
    return clase.rol === 'CREADOR' && clase.proyectoId == null && clase.estado !== 'CANCELADA';
  }

  enlaceDe(clase: ClaseSolitaria): string | null {
    const reciente = this.enlaceRecienCreado();
    return reciente && reciente.clase === clase.id ? reciente.url : null;
  }

  private olvidarEnlace(claseId: number): void {
    const reciente = this.enlaceRecienCreado();
    if (reciente && reciente.clase === claseId) this.enlaceRecienCreado.set(null);
  }

  private reemplazar(actualizada: ClaseSolitaria): void {
    this.clases.update((lista) =>
      lista.map((clase) => (clase.id === actualizada.id ? { ...clase, ...actualizada } : clase)),
    );
  }

  avisar(tipo: 'ok' | 'error', texto: string): void {
    this.aviso.set({ tipo, texto });
  }

  cerrarAviso(): void {
    this.aviso.set(null);
  }
}
