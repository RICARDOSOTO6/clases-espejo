import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ConvocatoriasService } from '../../../core/services/convocatorias.service';
import { LayoutComponent } from '../../../shared/components/layout/layout.component';
import { AsistenteReglasComponent } from '../../../shared/components/asistente-reglas/asistente-reglas.component';
import { AsistenteReglasService } from '../../../core/services/asistente-reglas.service';
import type { ContextoAsistentePublicacion } from '../../../core/utils/asistente-reglas';
import type { SugerenciaAsistente } from '../../../core/utils/asistente-reglas';
import {
  MODALIDADES_PUBLICACION,
  NIVELES_PUBLICACION,
  Publicacion,
  PublicacionDto,
} from '../../../core/models/convocatoria.models';
import { PAISES } from '../../../core/constants/catalogos';
import { extraerMensajeError } from '../../../core/utils/http-error.util';
import { claveLocal, hoyTexto, instanteDesdeLocal } from '../../../core/utils/fecha.util';
import {
  afiliacionesActivas,
  afiliacionPorDefecto,
  etiquetaAfiliacion,
  type AfiliacionActual,
} from '../../../core/utils/afiliaciones';
import { inicioDe } from '../apoyo';

/** Mínimo y máximo del objetivo (lo mismo que valida la API). */
const OBJETIVO_MINIMO = 40;
const OBJETIVO_MAXIMO = 2000;

/**
 * Alta y edición de una publicación de «Buscar par».
 *
 * La publicación nace en borrador y se puede publicar en el mismo paso: el
 * formulario guarda y, si se eligió publicar, llama a `/publicar` justo después.
 * La vigencia (cuántos días estará en el tablero) se elige aquí.
 */
@Component({
  selector: 'app-convocatorias-formulario',
  imports: [ReactiveFormsModule, RouterLink, LayoutComponent, AsistenteReglasComponent],
  templateUrl: './formulario.component.html',
  styleUrl: '../convocatorias.css',
})
export class FormularioConvocatoriaComponent implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly asistente = inject(AsistenteReglasService);
  private readonly service = inject(ConvocatoriasService);
  private readonly fb = inject(FormBuilder);
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly paises = PAISES;
  readonly niveles = NIVELES_PUBLICACION;
  readonly modalidades = MODALIDADES_PUBLICACION;
  readonly minimoObjetivo = OBJETIVO_MINIMO;
  readonly hoy = hoyTexto();

  readonly id = this.numeroDeRuta();
  readonly editando = signal(false);
  readonly guardando = signal(false);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly afiliaciones = signal<AfiliacionActual[]>([]);
  readonly etiquetaAfiliacion = etiquetaAfiliacion;
  readonly asistentePublicacionAbierto = signal(false);
  readonly sugerenciasPublicacion = signal<SugerenciaAsistente[]>([]);
  private asistentePublicacionSub?: Subscription;
  private asistentePublicacionSeq = 0;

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

  formulario = this.fb.group({
    docenteInstitucionId: [null as number | null],
    titulo: ['', [Validators.required, Validators.maxLength(120)]],
    materia: ['', [Validators.required, Validators.maxLength(160)]],
    nivelEducativo: ['', [Validators.required]],
    objetivo: [
      '',
      [
        Validators.required,
        Validators.minLength(OBJETIVO_MINIMO),
        Validators.maxLength(OBJETIVO_MAXIMO),
      ],
    ],
    paisCodigo: ['MX', [Validators.required]],
    idioma: ['Español'],
    modalidad: ['Virtual'],
    fechaInicio: ['', [Validators.required]],
    fechaFin: ['', [Validators.required]],
    alumnosAproximados: [30],
    requisitos: [''],
    // Cupo de la clase (fase 4): 2, 3 o 4 docentes contando al creador.
    docentesMaximo: [2],
    vigenciaDias: [30, [Validators.min(1), Validators.max(90)]],
    sesiones: this.fb.array([this.sesionNueva()]),
  });

  constructor() {
    this.cargarAfiliaciones();
    this.asistentePublicacionSub = this.formulario.valueChanges.subscribe(() => {
      if (this.asistentePublicacionAbierto()) this.actualizarAsistentePublicacion();
      else if (this.sugerenciasPublicacion().length > 0) this.sugerenciasPublicacion.set([]);
    });
    if (this.id !== null) {
      this.editando.set(true);
      this.cargar(this.id);
    }
  }

  ngOnDestroy(): void {
    this.asistentePublicacionSub?.unsubscribe();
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

  get sesiones(): FormArray<FormGroup> {
    return this.formulario.controls.sesiones;
  }

  private numeroDeRuta(): number | null {
    const valor = this.ruta.snapshot.paramMap.get('id');
    if (!valor) return null;
    const numero = Number(valor);
    return Number.isFinite(numero) && numero > 0 ? numero : null;
  }

  private sesionNueva(titulo = 'Sesión 1'): FormGroup {
    return this.fb.group({
      titulo: [titulo],
      fecha: ['', [Validators.required]],
      duracionMinutos: [60],
      enlaceVirtual: [''],
    });
  }

  agregarSesion(): void {
    this.sesiones.push(this.sesionNueva(`Sesión ${this.sesiones.length + 1}`));
  }

  quitarSesion(indice: number): void {
    if (this.sesiones.length === 1) return;
    this.sesiones.removeAt(indice);
  }

  private cargar(id: number): void {
    this.cargando.set(true);
    this.service.detalle(id).subscribe({
      next: (publicacion) => {
        this.rellenar(publicacion);
        this.cargando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.cargando.set(false);
        this.error.set(extraerMensajeError(err, 'No se pudo abrir el borrador'));
      },
    });
  }

  private rellenar(publicacion: Publicacion): void {
    const pais = PAISES.find((p) => p.nombre === publicacion.pais);
    this.formulario.patchValue({
      titulo: publicacion.titulo,
      materia: publicacion.materia,
      nivelEducativo: publicacion.nivelEducativo,
      objetivo: publicacion.objetivo,
      paisCodigo: pais?.codigo ?? 'MX',
      idioma: publicacion.idioma,
      modalidad: publicacion.modalidad,
      fechaInicio: publicacion.fechaInicio.slice(0, 10),
      fechaFin: publicacion.fechaFin.slice(0, 10),
      alumnosAproximados: publicacion.alumnosAproximados,
      requisitos: publicacion.requisitos,
      docentesMaximo: publicacion.docentesMaximo,
    });

    this.sesiones.clear();
    for (const sesion of publicacion.sesiones) {
      this.sesiones.push(
        this.fb.group({
          titulo: [sesion.titulo, [Validators.required]],
          fecha: [claveLocal(sesion.fechaHora), [Validators.required]],
          duracionMinutos: [sesion.duracionMinutos || 60],
          enlaceVirtual: [sesion.enlaceVirtual ?? ''],
        }),
      );
    }
    if (this.sesiones.length === 0) this.agregarSesion();
    this.editando.set(true);
  }

  alternarAsistentePublicacion(): void {
    if (this.asistentePublicacionAbierto()) {
      this.asistentePublicacionAbierto.set(false);
      return;
    }
    this.asistentePublicacionAbierto.set(true);
    this.actualizarAsistentePublicacion();
  }

  cerrarAsistentePublicacion(): void {
    this.asistentePublicacionAbierto.set(false);
  }

  aplicarSugerenciaPublicacion(sugerencia: SugerenciaAsistente): void {
    if (!sugerencia.parche) return;
    for (const [campo, valor] of Object.entries(sugerencia.parche)) {
      const control = this.formulario.get(campo);
      if (!control) continue;
      control.setValue(valor);
      control.markAsDirty();
    }
    this.actualizarAsistentePublicacion();
  }

  private actualizarAsistentePublicacion(): void {
    const v = this.formulario.getRawValue();
    const sesiones = (v.sesiones ?? []).map((sesion) => ({
      titulo: sesion?.['titulo'] ?? '',
      fecha: sesion?.['fecha'] ?? '',
      enlaceVirtual: sesion?.['enlaceVirtual'] ?? '',
    }));
    const contexto: ContextoAsistentePublicacion = {
      afiliaciones: this.afiliaciones().map((a) => ({
        id: a.id,
        nombre: etiquetaAfiliacion(a),
      })),
      afiliacionSeleccionadaId: v.docenteInstitucionId ?? null,
      titulo: v.titulo ?? '',
      materia: v.materia ?? '',
      nivelEducativo: v.nivelEducativo ?? '',
      objetivo: v.objetivo ?? '',
      fechaInicio: v.fechaInicio ?? '',
      fechaFin: v.fechaFin ?? '',
      fechaHoy: hoyTexto(),
      sesiones,
    };
    const secuencia = ++this.asistentePublicacionSeq;
    this.asistente
      .evaluar('PUBLICACION', contexto as unknown as Record<string, unknown>)
      .subscribe({
        next: (respuesta) => {
          if (secuencia === this.asistentePublicacionSeq) {
            this.sugerenciasPublicacion.set(respuesta.sugerencias);
          }
        },
        error: () => {
          if (secuencia === this.asistentePublicacionSeq) {
            this.sugerenciasPublicacion.set([]);
          }
        },
      });
  }

  guardar(publicar: boolean): void {
    this.error.set(null);
    this.aviso.set(null);
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      this.error.set(
        'Revisa los campos marcados: el objetivo necesita al menos ' +
          OBJETIVO_MINIMO +
          ' caracteres y las sesiones necesitan fecha.',
      );
      return;
    }

    if (this.afiliaciones().length > 1 && this.formulario.value.docenteInstitucionId == null) {
      this.error.set('Elige desde qué afiliación publicas la clase.');
      return;
    }

    this.guardando.set(true);
    const dto = this.aDto();
    const peticion =
      this.id !== null ? this.service.actualizar(this.id, dto) : this.service.crear(dto);

    peticion.subscribe({
      next: (guardada) => {
        if (!publicar) {
          this.guardando.set(false);
          this.aviso.set('Borrador guardado. Todavía no lo ve nadie.');
          void this.router.navigate(['/buscar-par/mias']);
          return;
        }
        this.service.publicar(guardada.id, this.formulario.value.vigenciaDias ?? 30).subscribe({
          next: () => {
            this.guardando.set(false);
            void this.router.navigate(['/buscar-par/mias']);
          },
          error: (err: HttpErrorResponse) => {
            this.guardando.set(false);
            this.error.set(extraerMensajeError(err, 'No se pudo publicar la clase'));
          },
        });
      },
      error: (err: HttpErrorResponse) => {
        this.guardando.set(false);
        this.error.set(extraerMensajeError(err, 'No se pudo guardar'));
      },
    });
  }

  private aDto(): PublicacionDto {
    const v = this.formulario.value;
    const pais = PAISES.find((p) => p.codigo === v.paisCodigo);
    return {
      docenteInstitucionId: v.docenteInstitucionId ?? undefined,
      titulo: (v.titulo ?? '').trim(),
      materia: (v.materia ?? '').trim(),
      nivelEducativo: v.nivelEducativo ?? '',
      objetivo: (v.objetivo ?? '').trim(),
      pais: pais?.nombre ?? '',
      idioma: v.idioma ?? '',
      modalidad: v.modalidad ?? '',
      fechaInicio: v.fechaInicio ?? '',
      fechaFin: v.fechaFin ?? '',
      alumnosAproximados: Number(v.alumnosAproximados ?? 0),
      requisitos: (v.requisitos ?? '').trim(),
      docentesMaximo: Number(v.docentesMaximo ?? 2),
      vigenciaDias: Number(v.vigenciaDias ?? 30),
      zonaHoraria: Intl.DateTimeFormat().resolvedOptions().timeZone,
      sesiones: this.sesiones.controls.map((grupo) => ({
        titulo: (grupo.value.titulo ?? '').trim(),
        fechaHora: instanteDesdeLocal(grupo.value.fecha ?? ''),
        duracionMinutos: Number(grupo.value.duracionMinutos ?? 60),
        enlaceVirtual: (grupo.value.enlaceVirtual ?? '').trim(),
      })),
    };
  }

  logout(): void {
    this.auth.logout();
    location.assign('/login');
  }
}
