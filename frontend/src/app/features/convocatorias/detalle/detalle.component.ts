import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ConvocatoriasService } from '../../../core/services/convocatorias.service';
import { LayoutComponent } from '../../../shared/components/layout/layout.component';
import { AsistenteReglasComponent } from '../../../shared/components/asistente-reglas/asistente-reglas.component';
import { AsistenteReglasService } from '../../../core/services/asistente-reglas.service';
import type { ContextoAsistentePostulacion } from '../../../core/utils/asistente-reglas';
import type { SugerenciaAsistente } from '../../../core/utils/asistente-reglas';
import { Publicacion } from '../../../core/models/convocatoria.models';
import { extraerMensajeError } from '../../../core/utils/http-error.util';
import { fechaHoraLarga, fechaLarga, fechaTexto } from '../../../core/utils/fecha.util';
import {
  afiliacionesActivas,
  afiliacionPorDefecto,
  etiquetaAfiliacion,
  type AfiliacionActual,
} from '../../../core/utils/afiliaciones';
import {
  claseDeEstadoPublicacion,
  claseDePostulacion,
  etiquetaPostulacion,
  etiquetaPublicacion,
  inicioDe,
} from '../apoyo';

/** Mínimo y máximo del mensaje de la postulación (lo mismo que valida la API). */
const MENSAJE_MINIMO = 40;
const MENSAJE_MAXIMO = 1000;

/**
 * Detalle de una publicación de «Buscar par».
 *
 * Enseña lo que hace falta para decidir (materia, objetivo, fechas, sesiones) y
 * **nada de contacto**: la conversación empieza con el mensaje de la postulación.
 * Si la publicación es del docente que mira, la pantalla lleva a responder las
 * postulaciones en lugar de ofrecer postularse.
 */
@Component({
  selector: 'app-convocatorias-detalle',
  imports: [ReactiveFormsModule, RouterLink, LayoutComponent, AsistenteReglasComponent],
  templateUrl: './detalle.component.html',
  styleUrl: '../convocatorias.css',
})
export class DetalleConvocatoriaComponent implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly asistente = inject(AsistenteReglasService);
  private readonly service = inject(ConvocatoriasService);
  private readonly fb = inject(FormBuilder);
  private readonly ruta = inject(ActivatedRoute);

  readonly publicacion = signal<Publicacion | null>(null);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly errorAccion = signal<string | null>(null);
  readonly exito = signal<string | null>(null);
  readonly enviando = signal(false);
  readonly mostrarPostulacion = signal(false);
  readonly asistentePostulacionAbierto = signal(false);
  readonly sugerenciasPostulacion = signal<SugerenciaAsistente[]>([]);
  private asistentePostulacionSub?: Subscription;
  private asistentePostulacionSeq = 0;
  readonly afiliaciones = signal<AfiliacionActual[]>([]);
  readonly etiquetaAfiliacion = etiquetaAfiliacion;

  readonly minimoMensaje = MENSAJE_MINIMO;

  readonly nombreUsuario = computed(() => {
    const u = this.auth.currentUser();
    return u ? `${u.nombres} ${u.apellidoPaterno}`.trim() : '';
  });

  readonly rolLayout = computed(() => {
    const usuario = this.auth.currentUser();
    const tieneInstitucion = usuario?.perteneceAInstitucion ?? !usuario?.perteneceALaComunidad;
    return usuario?.perteneceALaComunidad && !tieneInstitucion ? 'DOCENTE_SOLITARIO' : 'DOCENTE';
  });

  readonly homeRoute = computed(() => inicioDe(this.rolLayout()));

  /** ¿Se puede postular? Abierta, vigente y de otra persona. */
  readonly puedePostularse = computed(() => {
    const p = this.publicacion();
    if (!p || p.soyElCreador) return false;
    if (p.estado !== 'PUBLICADA' && p.estado !== 'CON_POSTULACIONES') return false;
    return p.miPostulacion === null;
  });

  readonly puedeRetirar = computed(() => this.publicacion()?.miPostulacion?.estado === 'ENVIADA');

  formulario = this.fb.group({
    docenteInstitucionId: [null as number | null],
    mensaje: [
      '',
      [
        Validators.required,
        Validators.minLength(MENSAJE_MINIMO),
        Validators.maxLength(MENSAJE_MAXIMO),
      ],
    ],
  });

  constructor() {
    this.cargarAfiliaciones();
    this.asistentePostulacionSub = this.formulario.valueChanges.subscribe(() => {
      if (this.asistentePostulacionAbierto()) this.actualizarAsistentePostulacion();
      else if (this.sugerenciasPostulacion().length > 0) this.sugerenciasPostulacion.set([]);
    });
    const id = Number(this.ruta.snapshot.paramMap.get('id'));
    if (!Number.isFinite(id) || id <= 0) {
      this.cargando.set(false);
      this.error.set('Esa publicación no existe.');
      return;
    }
    this.cargar(id);
  }

  private cargarAfiliaciones(): void {
    this.auth.getPerfil().subscribe({
      next: (perfil) => {
        const activas = afiliacionesActivas(perfil);
        this.afiliaciones.set(activas);
        this.formulario.patchValue({
          docenteInstitucionId: afiliacionPorDefecto(activas),
        });
      },
      error: () => this.afiliaciones.set([]),
    });
  }

  cargar(id: number): void {
    this.cargando.set(true);
    this.service.detalle(id).subscribe({
      next: (publicacion) => {
        this.publicacion.set(publicacion);
        this.cargando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.cargando.set(false);
        this.error.set(extraerMensajeError(err, 'No se pudo abrir la publicación'));
      },
    });
  }

  fechas(): string {
    const p = this.publicacion();
    if (!p) return '';
    return `${fechaLarga(fechaTexto(p.fechaInicio))} – ${fechaLarga(fechaTexto(p.fechaFin))}`;
  }

  fechaDeSesion(instante: string): string {
    return fechaHoraLarga(instante);
  }

  etiquetaEstado(): string {
    return etiquetaPublicacion(this.publicacion()?.estado ?? '');
  }

  claseDeEstado(): string {
    return claseDeEstadoPublicacion(this.publicacion()?.estado ?? '');
  }

  etiquetaMiPostulacion(): string {
    return etiquetaPostulacion(this.publicacion()?.miPostulacion?.estado ?? '');
  }

  claseDeMiPostulacion(): string {
    return claseDePostulacion(this.publicacion()?.miPostulacion?.estado ?? '');
  }

  /** Abre el formulario de «me interesa» con el mensaje ya sugerido. */
  abrirPostulacion(): void {
    const p = this.publicacion();
    const u = this.auth.currentUser();
    const quien = u ? `${u.nombres} ${u.apellidoPaterno}`.trim() : 'Docente';
    this.formulario.setValue({
      docenteInstitucionId: afiliacionPorDefecto(this.afiliaciones()),
      mensaje:
        `Hola, soy ${quien}. Me interesa dar «${p?.titulo ?? ''}» contigo y ` +
        `podría aportar ${p?.materia ?? 'la materia'} desde mi grupo.`,
    });
    this.errorAccion.set(null);
    this.asistentePostulacionAbierto.set(false);
    this.mostrarPostulacion.set(true);
  }

  cerrarPostulacion(): void {
    this.asistentePostulacionAbierto.set(false);
    this.mostrarPostulacion.set(false);
    this.errorAccion.set(null);
  }

  ngOnDestroy(): void {
    this.asistentePostulacionSub?.unsubscribe();
  }

  alternarAsistentePostulacion(): void {
    if (this.asistentePostulacionAbierto()) {
      this.asistentePostulacionAbierto.set(false);
      return;
    }
    this.asistentePostulacionAbierto.set(true);
    this.actualizarAsistentePostulacion();
  }

  cerrarAsistentePostulacion(): void {
    this.asistentePostulacionAbierto.set(false);
  }

  aplicarSugerenciaPostulacion(sugerencia: SugerenciaAsistente): void {
    if (!sugerencia.parche) return;
    for (const [campo, valor] of Object.entries(sugerencia.parche)) {
      const control = this.formulario.get(campo);
      if (!control) continue;
      control.setValue(valor);
      control.markAsDirty();
    }
    this.actualizarAsistentePostulacion();
  }

  private actualizarAsistentePostulacion(): void {
    const v = this.formulario.getRawValue();
    const contexto: ContextoAsistentePostulacion = {
      tituloPublicacion: this.publicacion()?.titulo ?? '',
      mensaje: v.mensaje ?? '',
      afiliacionesIds: this.afiliaciones().map((a) => a.id),
      afiliacionSeleccionadaId: v.docenteInstitucionId ?? null,
      mensajeMinimo: MENSAJE_MINIMO,
      mensajeMaximo: MENSAJE_MAXIMO,
    };
    const secuencia = ++this.asistentePostulacionSeq;
    this.asistente
      .evaluar('POSTULACION', contexto as unknown as Record<string, unknown>)
      .subscribe({
        next: (respuesta) => {
          if (secuencia === this.asistentePostulacionSeq) {
            this.sugerenciasPostulacion.set(respuesta.sugerencias);
          }
        },
        error: () => {
          if (secuencia === this.asistentePostulacionSeq) {
            this.sugerenciasPostulacion.set([]);
          }
        },
      });
  }

  postularse(): void {
    const publicacion = this.publicacion();
    if (!publicacion) return;
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }
    if (this.afiliaciones().length > 1 && this.formulario.value.docenteInstitucionId == null) {
      this.errorAccion.set('Elige desde qué afiliación te postulas.');
      return;
    }
    this.enviando.set(true);
    this.errorAccion.set(null);
    this.service
      .postular(
        publicacion.id,
        this.formulario.value.mensaje ?? '',
        this.formulario.value.docenteInstitucionId ?? undefined,
      )
      .subscribe({
        next: (actualizada) => {
          this.publicacion.set(actualizada);
          this.enviando.set(false);
          this.mostrarPostulacion.set(false);
          this.asistentePostulacionAbierto.set(false);
          this.exito.set(
            'Tu postulación quedó enviada. Quien publicó la clase la verá en «Mis publicaciones» y te responderá.',
          );
        },
        error: (err: HttpErrorResponse) => {
          this.enviando.set(false);
          this.errorAccion.set(extraerMensajeError(err, 'No se pudo enviar la postulación'));
        },
      });
  }

  retirar(): void {
    const publicacion = this.publicacion();
    const postulacion = publicacion?.miPostulacion;
    if (!publicacion || !postulacion) return;
    this.enviando.set(true);
    this.errorAccion.set(null);
    this.service.retirar(publicacion.id, postulacion.id).subscribe({
      next: () => {
        this.enviando.set(false);
        this.exito.set('Retiraste tu postulación: la publicación sigue abierta.');
        this.cargar(publicacion.id);
      },
      error: (err: HttpErrorResponse) => {
        this.enviando.set(false);
        this.errorAccion.set(extraerMensajeError(err, 'No se pudo retirar la postulación'));
      },
    });
  }

  logout(): void {
    this.auth.logout();
    location.assign('/login');
  }
}
