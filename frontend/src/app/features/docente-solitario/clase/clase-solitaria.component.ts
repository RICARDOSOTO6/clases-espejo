import { Component, computed, inject, signal } from '@angular/core';
import {
  FormArray,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';
import { DocenteSolitarioService } from '../../../core/services/docente-solitario.service';
import { LayoutComponent } from '../../../shared/components/layout/layout.component';
import {
  ClaseSolitaria,
  ClaseSolitariaDto,
  NIVELES_EDUCATIVOS,
} from '../../../core/models/docente-solitario.models';
import { PAISES } from '../../../core/constants/catalogos';
import { extraerMensajeError } from '../../../core/utils/http-error.util';
import { mensajeDeControl } from '../../../core/utils/formulario.util';
import {
  fechaHoraLarga,
  instanteDesdeLocal,
} from '../../../core/utils/fecha.util';

/** Tope de sesiones de esta fase (el servidor rechaza más). */
const MAXIMO_SESIONES = 12;

type Aviso = { tipo: 'ok' | 'error'; texto: string };

/**
 * Borrador de una clase de la ruta solitaria: crear (`/clases/nueva`) y editar o
 * revisar (`/clases/:id`).
 *
 * Las sesiones se manejan como una lista de formularios. La hora del campo
 * `datetime-local` se convierte a instante UTC (`instanteDesdeLocal`) antes de
 * enviarla: el servidor guarda el instante y cada docente lo ve en su zona.
 */
@Component({
  selector: 'app-clase-solitaria',
  imports: [ReactiveFormsModule, RouterLink, LayoutComponent],
  templateUrl: './clase-solitaria.component.html',
})
export class ClaseSolitariaComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly service = inject(DocenteSolitarioService);

  readonly paises = PAISES;
  readonly niveles = NIVELES_EDUCATIVOS;
  readonly maximoSesiones = MAXIMO_SESIONES;

  readonly clase = signal<ClaseSolitaria | null>(null);
  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly aviso = signal<Aviso | null>(null);
  readonly nombreUsuario = signal('');

  /** Id de la clase: `null` cuando es una clase nueva. */
  private readonly id = this.idDeLaRuta();

  readonly esNueva = computed(() => this.id == null);
  /** Solo se puede editar mientras no haya segundo docente ni esté cancelada. */
  readonly editable = computed(() => {
    const clase = this.clase();
    if (!clase) return this.esNueva();
    return clase.proyectoId == null && clase.estado !== 'CANCELADA';
  });

  form = this.fb.group({
    titulo: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(120)]],
    materia: ['', [Validators.required, Validators.maxLength(160)]],
    objetivo: ['', [Validators.required, Validators.minLength(20), Validators.maxLength(2000)]],
    paisCodigo: ['', [Validators.required]],
    nivelEducativo: ['', [Validators.required]],
    fechaInicio: ['', [Validators.required]],
    fechaFin: ['', [Validators.required]],
    enlaceVirtual: ['', [Validators.maxLength(500)]],
    requisitos: ['', [Validators.maxLength(1000)]],
    alumnosAproximados: [0, [Validators.min(0)]],
    // Cupo de la clase (fase 4): 2, 3 o 4 docentes contando al creador.
    docentesMaximo: [2],
    sesiones: this.fb.array<FormGroup>([]),
  });

  constructor() {
    // El país y el nombre salen del perfil de la ruta solitaria (el perfil
    // general no trae país: allí vive en la institución).
    this.service.perfil().subscribe({
      next: (perfil) => {
        this.nombreUsuario.set(`${perfil.nombres} ${perfil.apellidoPaterno}`.trim());
        if (this.esNueva() && perfil.codigoPais && !this.form.value.paisCodigo) {
          this.form.patchValue({ paisCodigo: perfil.codigoPais });
        }
      },
      error: () => {},
    });

    if (this.id == null) {
      this.agregarSesion();
      return;
    }
    this.cargar(this.id);
  }

  private idDeLaRuta(): number | null {
    const parametro = this.route.snapshot.paramMap.get('id');
    if (!parametro) return null;
    const numero = Number(parametro);
    return Number.isInteger(numero) && numero > 0 ? numero : null;
  }

  private codigoDePais(pais: string): string {
    return PAISES.find((p) => p.nombre === pais)?.codigo ?? '';
  }

  private cargar(id: number): void {
    this.cargando.set(true);
    this.service.clase(id).subscribe({
      next: (clase) => {
        this.clase.set(clase);
        this.rellenarFormulario(clase);
        this.cargando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.cargando.set(false);
        this.avisar('error', extraerMensajeError(err, 'No se pudo abrir la clase'));
      },
    });
  }

  private rellenarFormulario(clase: ClaseSolitaria): void {
    this.form.patchValue({
      titulo: clase.titulo,
      materia: clase.materia,
      objetivo: clase.objetivo,
      paisCodigo: this.codigoDePais(clase.pais),
      nivelEducativo: clase.nivelEducativo,
      fechaInicio: clase.fechaInicio.slice(0, 10),
      fechaFin: clase.fechaFin.slice(0, 10),
      docentesMaximo: clase.docentesMaximo,
    });

    this.sesiones.clear();
    for (const sesion of clase.sesiones) {
      this.sesiones.push(this.grupoDeSesion({ ...sesion }));
    }
    if (this.sesiones.length === 0) this.agregarSesion();

    // Una clase ya formada o cancelada se consulta, no se edita: se deja el
    // formulario en solo lectura para que no parezca que los cambios se guardan.
    if (!this.editable()) this.form.disable();
  }

  get sesiones(): FormArray<FormGroup> {
    return this.form.controls.sesiones;
  }

  grupoDeSesion(datos: {
    titulo?: string;
    fechaHora?: string;
    duracionMinutos?: number;
    enlaceVirtual?: string;
  }): FormGroup {
    return this.fb.group({
      titulo: [datos.titulo ?? '', [Validators.required, Validators.maxLength(160)]],
      // `datetime-local` trabaja en la zona del navegador: se rellena al revés.
      fecha: [this.paraCampoLocal(datos.fechaHora), [Validators.required]],
      duracionMinutos: [datos.duracionMinutos ?? 60, [Validators.required, Validators.min(15)]],
      enlaceVirtual: [datos.enlaceVirtual ?? '', [Validators.maxLength(500)]],
    });
  }

  /**
   * Instante ISO → valor de `datetime-local` (hora local del navegador, sin
   * zona). Si el instante no se entiende, se deja vacío.
   */
  private paraCampoLocal(instante?: string): string {
    if (!instante) return '';
    const fecha = new Date(instante);
    if (isNaN(fecha.getTime())) return '';
    const dos = (n: number) => String(n).padStart(2, '0');
    return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}T${dos(
      fecha.getHours(),
    )}:${dos(fecha.getMinutes())}`;
  }

  agregarSesion(): void {
    if (this.sesiones.length >= MAXIMO_SESIONES) {
      this.avisar('error', `En esta fase una clase puede tener como máximo ${MAXIMO_SESIONES} sesiones.`);
      return;
    }
    const numero = this.sesiones.length + 1;
    const grupo = this.grupoDeSesion({ titulo: `Sesión ${numero}` });
    this.sesiones.push(grupo);
  }

  quitarSesion(indice: number): void {
    if (this.sesiones.length <= 1) {
      this.avisar('error', 'La clase necesita al menos una sesión.');
      return;
    }
    this.sesiones.removeAt(indice);
  }

  mensajeDe(campo: string): string | null {
    return mensajeDeControl(this.form, campo, {
      required: 'Este campo es obligatorio',
      minlength: 'El texto es demasiado corto',
      maxlength: 'El texto es demasiado largo',
    });
  }

  submit(): void {
    if (this.guardando()) return;

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.avisar('error', 'Revisa los campos marcados antes de guardar.');
      return;
    }

    const dto = this.aDto();
    if (typeof dto === 'string') {
      this.avisar('error', dto);
      return;
    }

    this.guardando.set(true);
    const peticion = this.id == null
      ? this.service.crearClase(dto)
      : this.service.guardarClase(this.id, dto);

    peticion.subscribe({
      next: (clase) => {
        this.guardando.set(false);
        if (this.id == null) {
          this.router.navigate(['/clases', clase.id], {
            queryParams: { creada: '1' },
          });
          return;
        }
        this.clase.set(clase);
        this.avisar('ok', 'Cambios guardados.');
      },
      error: (err: HttpErrorResponse) => {
        this.guardando.set(false);
        this.avisar('error', extraerMensajeError(err, 'No se pudo guardar la clase'));
      },
    });
  }

  /** Convierte el formulario al DTO, o devuelve el problema como texto. */
  private aDto(): ClaseSolitariaDto | string {
    const v = this.form.value;
    const pais = PAISES.find((p) => p.codigo === v.paisCodigo);

    const sesiones = this.sesiones.controls.map((grupo, indice) => {
      const valor = grupo.value;
      const instante = instanteDesdeLocal(valor.fecha ?? '');
      return {
        titulo: (valor.titulo ?? '').trim() || `Sesión ${indice + 1}`,
        fechaHora: instante,
        duracionMinutos: Number(valor.duracionMinutos ?? 60),
        enlaceVirtual: (valor.enlaceVirtual ?? '').trim(),
      };
    });

    if (sesiones.some((s) => !s.fechaHora)) {
      return 'Cada sesión necesita su fecha y hora.';
    }
    if (sesiones.some((s) => new Date(s.fechaHora).getTime() <= Date.now())) {
      return 'Todas las sesiones tienen que ser en el futuro.';
    }

    return {
      titulo: (v.titulo ?? '').trim(),
      materia: (v.materia ?? '').trim(),
      objetivo: (v.objetivo ?? '').trim(),
      pais: pais?.nombre ?? '',
      nivelEducativo: v.nivelEducativo ?? '',
      fechaInicio: v.fechaInicio ?? '',
      fechaFin: v.fechaFin ?? '',
      enlaceVirtual: (v.enlaceVirtual ?? '').trim(),
      requisitos: (v.requisitos ?? '').trim(),
      alumnosAproximados: Number(v.alumnosAproximados ?? 0),
      docentesMaximo: Number(v.docentesMaximo ?? 2),
      zonaHoraria: this.zonaHoraria(),
      sesiones,
    };
  }

  private zonaHoraria(): string {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
    } catch {
      return '';
    }
  }

  // --- Publicación (solo en una clase ya guardada) ---

  publicar(): void {
    const clase = this.clase();
    if (!clase || this.guardando()) return;
    this.guardando.set(true);
    this.service.publicar(clase.id).subscribe({
      next: (publicada) => {
        this.guardando.set(false);
        this.clase.set(publicada);
        this.avisar(
          'ok',
          publicada.url
            ? `Enlace privado de la clase: ${publicada.url} (guárdalo: no se puede volver a mostrar).`
            : 'Clase publicada.',
        );
      },
      error: (err: HttpErrorResponse) => {
        this.guardando.set(false);
        this.avisar('error', extraerMensajeError(err, 'No se pudo publicar la clase'));
      },
    });
  }

  revocar(): void {
    const clase = this.clase();
    if (!clase || this.guardando()) return;
    this.guardando.set(true);
    this.service.revocar(clase.id).subscribe({
      next: (actualizada) => {
        this.guardando.set(false);
        this.clase.set(actualizada);
        this.avisar('ok', 'Enlace revocado: ya no sirve para nadie.');
      },
      error: (err: HttpErrorResponse) => {
        this.guardando.set(false);
        this.avisar('error', extraerMensajeError(err, 'No se pudo revocar el enlace'));
      },
    });
  }

  cancelarClase(): void {
    const clase = this.clase();
    if (!clase || this.guardando()) return;
    this.guardando.set(true);
    this.service.cancelar(clase.id).subscribe({
      next: (res) => {
        this.guardando.set(false);
        this.router.navigate(['/panel/docente-solitario'], {
          queryParams: { aviso: res.mensaje },
        });
      },
      error: (err: HttpErrorResponse) => {
        this.guardando.set(false);
        this.avisar('error', extraerMensajeError(err, 'No se pudo cancelar la clase'));
      },
    });
  }

  // --- Presentación ---

  fechaSesion(fechaHora: string): string {
    return fechaHoraLarga(fechaHora);
  }

  etiquetaEstado(clase: ClaseSolitaria): string {
    switch (clase.estado) {
      case 'BORRADOR':
        return 'Borrador sin publicar';
      case 'ACTIVA':
        return 'Publicada, esperando al otro docente';
      case 'USADA':
        return 'Clase formada con los dos docentes';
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

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }

  avisar(tipo: 'ok' | 'error', texto: string): void {
    this.aviso.set({ tipo, texto });
  }

  cerrarAviso(): void {
    this.aviso.set(null);
  }
}
