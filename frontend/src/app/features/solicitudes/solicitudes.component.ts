import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../core/services/auth.service';
import {
  BandejaSolicitudes,
  SolicitudColaboracion,
  SolicitudesColaboracionService,
} from '../../core/services/solicitudes-colaboracion.service';
import { InstitucionesService } from '../../core/services/instituciones.service';
import { LayoutComponent } from '../../shared/components/layout/layout.component';
import { PAISES } from '../../core/constants/catalogos';
import { NIVELES_EDUCATIVOS } from '../../core/models/docente-solitario.models';
import { extraerMensajeError } from '../../core/utils/http-error.util';

type Pestana = 'recibidas' | 'enviadas' | 'asignadas';

/**
 * Bandeja de solicitudes directas de colaboración (fase 5).
 *
 * El canal directo de la plataforma: pedir una clase a una institución o a un
 * docente concreto. Aquí se ve lo que llegó, lo que se envió y lo que una
 * institución asignó, y se acepta, se rechaza o se retira. Nunca se muestra un
 * correo ni un teléfono.
 */
@Component({
  selector: 'app-solicitudes-colaboracion',
  imports: [ReactiveFormsModule, RouterLink, LayoutComponent],
  templateUrl: './solicitudes.component.html',
})
export class SolicitudesColaboracionComponent {
  private readonly auth = inject(AuthService);
  private readonly service = inject(SolicitudesColaboracionService);
  private readonly instituciones = inject(InstitucionesService);
  private readonly fb = inject(FormBuilder);

  readonly bandeja = signal<BandejaSolicitudes | null>(null);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly exito = signal<string | null>(null);
  readonly trabajando = signal<number | null>(null);
  readonly pestana = signal<Pestana>('recibidas');

  /** Instituciones reales a las que se les puede pedir colaboración. */
  readonly institucionesDisponibles = signal<
    { id: number; nombre: string; pais: string }[]
  >([]);

  readonly niveles = NIVELES_EDUCATIVOS;
  readonly paises = PAISES;

  readonly nombreUsuario = computed(() => {
    const u = this.auth.currentUser();
    return u ? `${u.nombres} ${u.apellidoPaterno}`.trim() : '';
  });

  readonly rolLayout = computed(() =>
    this.auth.currentUser()?.docenteIndependiente
      ? 'DOCENTE_SOLITARIO'
      : 'DOCENTE',
  );

  readonly homeRoute = computed(() => '/panel');

  readonly pendientes = computed(() => {
    const c = this.bandeja()?.contadores;
    return (c?.recibidasPendientes ?? 0) + (c?.asignadasPorConfirmar ?? 0);
  });

  formulario = this.fb.group({
    destinoTipo: ['INSTITUCION'],
    institucionDestinoId: [null as number | null],
    docenteDestinoUsuarioId: [null as number | null],
    titulo: ['', [Validators.required, Validators.maxLength(120)]],
    materia: ['', [Validators.required, Validators.maxLength(160)]],
    nivelEducativo: ['', [Validators.required]],
    objetivo: ['', [Validators.required, Validators.maxLength(2000)]],
    fechaInicio: [''],
    fechaFin: [''],
    mensaje: ['', [Validators.required, Validators.minLength(20), Validators.maxLength(1000)]],
  });

  motivo = this.fb.group({ texto: [''] });

  readonly minimoMensaje = 20;

  constructor() {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.service.bandeja().subscribe({
      next: (bandeja) => {
        this.bandeja.set(bandeja);
        this.cargando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.cargando.set(false);
        this.error.set(extraerMensajeError(err, 'No se pudo abrir la bandeja'));
      },
    });
    // El catálogo de instituciones ya deja fuera las técnicas temporales.
    this.instituciones.listar().subscribe({
      next: (lista) =>
        this.institucionesDisponibles.set(
          (lista ?? []).map((fila) => ({
            id: fila.id,
            nombre: fila.nombre,
            pais: fila.pais ?? '',
          })),
        ),
      error: () => this.institucionesDisponibles.set([]),
    });
  }

  lista(): SolicitudColaboracion[] {
    const bandeja = this.bandeja();
    if (!bandeja) return [];
    if (this.pestana() === 'enviadas') return bandeja.enviadas;
    if (this.pestana() === 'asignadas') return bandeja.asignadas;
    return bandeja.recibidas;
  }

  enviar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }
    const v = this.formulario.value;
    const esInstitucion = v.destinoTipo === 'INSTITUCION';
    if (esInstitucion && !v.institucionDestinoId) {
      this.error.set('Elige la institución a la que le pides colaboración.');
      return;
    }
    if (!esInstitucion && !v.docenteDestinoUsuarioId) {
      this.error.set('Escribe el número de usuario del docente.');
      return;
    }

    this.trabajando.set(-1);
    this.error.set(null);
    this.exito.set(null);
    this.service
      .crear({
        destinoTipo: esInstitucion ? 'INSTITUCION' : 'DOCENTE',
        institucionDestinoId: esInstitucion
          ? Number(v.institucionDestinoId)
          : undefined,
        docenteDestinoUsuarioId: !esInstitucion
          ? Number(v.docenteDestinoUsuarioId)
          : undefined,
        titulo: (v.titulo ?? '').trim(),
        materia: (v.materia ?? '').trim(),
        nivelEducativo: v.nivelEducativo ?? '',
        objetivo: (v.objetivo ?? '').trim(),
        fechaInicio: v.fechaInicio || undefined,
        fechaFin: v.fechaFin || undefined,
        mensaje: (v.mensaje ?? '').trim(),
      })
      .subscribe({
        next: () => {
          this.trabajando.set(null);
          this.exito.set(
            'Solicitud enviada. Cuando la respondan, la verás aquí y en el contador de Solicitudes.',
          );
          this.formulario.reset({
            destinoTipo: 'INSTITUCION',
            institucionDestinoId: null,
            docenteDestinoUsuarioId: null,
            nivelEducativo: '',
          });
          this.pestana.set('enviadas');
          this.cargar();
        },
        error: (err: HttpErrorResponse) => {
          this.trabajando.set(null);
          this.error.set(extraerMensajeError(err, 'No se pudo enviar'));
        },
      });
  }

  aceptar(solicitud: SolicitudColaboracion): void {
    this.responder(solicitud, this.service.aceptar(solicitud.id));
  }

  confirmar(solicitud: SolicitudColaboracion): void {
    this.responder(solicitud, this.service.confirmar(solicitud.id));
  }

  private responder(
    solicitud: SolicitudColaboracion,
    peticion: ReturnType<SolicitudesColaboracionService['aceptar']>,
  ): void {
    this.trabajando.set(solicitud.id);
    this.error.set(null);
    peticion.subscribe({
      next: (respuesta) => {
        this.trabajando.set(null);
        this.exito.set(respuesta.mensaje);
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        this.trabajando.set(null);
        this.error.set(extraerMensajeError(err, 'No se pudo responder'));
      },
    });
  }

  rechazar(solicitud: SolicitudColaboracion): void {
    this.trabajando.set(solicitud.id);
    this.error.set(null);
    this.service.rechazar(solicitud.id, this.motivo.value.texto ?? '').subscribe({
      next: (respuesta) => {
        this.trabajando.set(null);
        this.exito.set(respuesta.mensaje);
        this.motivo.reset({ texto: '' });
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        this.trabajando.set(null);
        this.error.set(extraerMensajeError(err, 'No se pudo rechazar'));
      },
    });
  }

  retirar(solicitud: SolicitudColaboracion): void {
    this.trabajando.set(solicitud.id);
    this.service.retirar(solicitud.id).subscribe({
      next: (respuesta) => {
        this.trabajando.set(null);
        this.exito.set(respuesta.mensaje);
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        this.trabajando.set(null);
        this.error.set(extraerMensajeError(err, 'No se pudo retirar'));
      },
    });
  }

  logout(): void {
    this.auth.logout();
    location.assign('/login');
  }
}
