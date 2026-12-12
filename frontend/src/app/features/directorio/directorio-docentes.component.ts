import { Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import {
  DirectorioService,
  DocenteDelDirectorio,
  etiquetaDeAfinidad,
} from '../../core/services/directorio.service';
import {
  NuevaSolicitud,
  SolicitudesColaboracionService,
} from '../../core/services/solicitudes-colaboracion.service';
import { extraerMensajeError } from '../../core/utils/http-error.util';
import {
  afiliacionesActivas,
  afiliacionPorDefecto,
  etiquetaAfiliacion,
  type AfiliacionActual,
} from '../../core/utils/afiliaciones';
import { LayoutComponent } from '../../shared/components/layout/layout.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';

/** El formulario ya no pregunta el nivel: se conserva el campo con este valor. */
const NIVEL_NO_ESPECIFICADO = 'No especificado';

/**
 * Directorio de docentes de «Buscar par».
 *
 * La pantalla sirve para descubrir a una persona y pedirle una colaboración
 * dirigida. No crea un segundo flujo: la tarjeta solo lleva al formulario de
 * solicitudes con el destinatario ya elegido.
 */
@Component({
  selector: 'app-directorio-docentes',
  imports: [ReactiveFormsModule, RouterLink, LayoutComponent, ModalComponent],
  templateUrl: './directorio-docentes.component.html',
  styleUrl: './directorio-docentes.component.css',
})
export class DirectorioDocentesComponent {
  private readonly auth = inject(AuthService);
  private readonly directorio = inject(DirectorioService);
  private readonly colaboracion = inject(SolicitudesColaboracionService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  readonly filtros = this.fb.group({
    texto: [''],
    materia: [''],
  });

  readonly formulario = this.fb.group({
    docenteInstitucionOrigenId: [null as number | null],
    titulo: ['', [Validators.required, Validators.maxLength(120)]],
    materia: ['', [Validators.required, Validators.maxLength(160)]],
    objetivo: ['', [Validators.required, Validators.maxLength(2000)]],
    fechaInicio: [''],
    fechaFin: [''],
    mensaje: ['', [Validators.required, Validators.minLength(20), Validators.maxLength(1000)]],
  });

  readonly destino = signal<DocenteDelDirectorio | null>(null);
  readonly mostrarFormulario = signal(false);
  readonly enviando = signal(false);
  readonly errorFormulario = signal<string | null>(null);
  /** Afiliaciones activas con las que se puede enviar la solicitud. */
  readonly afiliaciones = signal<AfiliacionActual[]>([]);
  readonly etiquetaAfiliacion = etiquetaAfiliacion;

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

  readonly rolLayout = computed(() => {
    const usuario = this.auth.currentUser();
    const tieneInstitucion = usuario?.perteneceAInstitucion ?? !usuario?.perteneceALaComunidad;
    return usuario?.perteneceALaComunidad && !tieneInstitucion ? 'DOCENTE_SOLITARIO' : 'DOCENTE';
  });

  readonly homeRoute = computed(() => '/panel');
  readonly hayAnterior = computed(() => this.pagina() > 1);
  readonly haySiguiente = computed(() => this.pagina() * this.tamanoPagina < this.total());

  constructor() {
    this.cargarAfiliaciones();
    this.cargar();
  }

  private cargarAfiliaciones(): void {
    this.auth.getPerfil().subscribe({
      next: (perfil) => {
        const activas = afiliacionesActivas(perfil);
        this.afiliaciones.set(activas);
        this.formulario.patchValue({
          docenteInstitucionOrigenId: afiliacionPorDefecto(activas),
        });
      },
      error: () => this.afiliaciones.set([]),
    });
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

  /** Abre el formulario en modal con el destinatario elegido. */
  solicitar(docente: DocenteDelDirectorio): void {
    this.destino.set(docente);
    this.formulario.reset({
      docenteInstitucionOrigenId: afiliacionPorDefecto(this.afiliaciones()),
      titulo: '',
      materia: docente.materias[0] ?? '',
      objetivo: '',
      fechaInicio: '',
      fechaFin: '',
      mensaje: '',
    });
    this.errorFormulario.set(null);
    this.mostrarFormulario.set(true);
  }

  cerrarFormulario(): void {
    if (this.enviando()) return;
    this.mostrarFormulario.set(false);
    this.destino.set(null);
    this.errorFormulario.set(null);
  }

  enviar(): void {
    if (this.enviando()) return;
    const destino = this.destino();
    if (!destino) {
      this.errorFormulario.set('No hay un docente seleccionado.');
      return;
    }
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      this.errorFormulario.set('Revisa los campos obligatorios de la solicitud.');
      return;
    }

    const v = this.formulario.value;
    const afiliacionId = Number(v.docenteInstitucionOrigenId ?? 0);
    if (this.afiliaciones().length > 1 && afiliacionId <= 0) {
      this.errorFormulario.set('Elige desde qué afiliación envías la solicitud.');
      return;
    }
    const dto: NuevaSolicitud = {
      destinoTipo: 'DOCENTE',
      docenteDestinoUsuarioId: destino.usuarioId,
      docenteInstitucionOrigenId: afiliacionId > 0 ? afiliacionId : undefined,
      titulo: (v.titulo ?? '').trim(),
      materia: (v.materia ?? '').trim(),
      nivelEducativo: NIVEL_NO_ESPECIFICADO,
      objetivo: (v.objetivo ?? '').trim(),
      fechaInicio: v.fechaInicio || undefined,
      fechaFin: v.fechaFin || undefined,
      mensaje: (v.mensaje ?? '').trim(),
    };

    this.enviando.set(true);
    this.errorFormulario.set(null);
    this.colaboracion.crear(dto).subscribe({
      next: () => {
        this.enviando.set(false);
        this.mostrarFormulario.set(false);
        void this.router.navigate(['/solicitudes'], {
          queryParams: { enviada: '1' },
        });
      },
      error: (err: HttpErrorResponse) => {
        this.enviando.set(false);
        this.errorFormulario.set(extraerMensajeError(err, 'No se pudo enviar la solicitud'));
      },
    });
  }

  iniciales(nombre: string): string {
    const partes = nombre.trim().split(/\s+/).filter(Boolean);
    return `${partes[0]?.charAt(0) ?? ''}${partes[1]?.charAt(0) ?? ''}`.toUpperCase();
  }

  pertenencia(docente: DocenteDelDirectorio): string {
    if (docente.tipoPertenencia === 'COMUNIDAD') {
      return 'Comunidad de Apoyo para Clases Espejo';
    }
    return docente.institucion?.nombre ?? 'Institución';
  }
}
