import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../core/services/auth.service';
import {
  BandejaSolicitudes,
  SolicitudColaboracion,
  SolicitudesColaboracionService,
} from '../../core/services/solicitudes-colaboracion.service';
import { InstitucionesService } from '../../core/services/instituciones.service';
import {
  DirectorioService,
  DocenteDelDirectorio,
  etiquetaDeAfinidad,
} from '../../core/services/directorio.service';
import { LayoutComponent } from '../../shared/components/layout/layout.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import {
  afiliacionesActivas,
  etiquetaAfiliacion,
  type AfiliacionActual,
} from '../../core/utils/afiliaciones';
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
  imports: [ReactiveFormsModule, RouterLink, LayoutComponent, ModalComponent],
  templateUrl: './solicitudes.component.html',
  styleUrl: './solicitudes.component.css',
  // Estilos del buscador de docentes (fase 6.3). Van con el componente para no
  // tocar la hoja compartida.
  styles: [
    `
      .resultados-docente {
        list-style: none;
        margin: 0.4rem 0 0;
        padding: 0;
        border: 1px solid var(--borde, #d7dbe0);
        border-radius: 8px;
        max-height: 18rem;
        overflow-y: auto;
      }
      .resultados-docente li + li {
        border-top: 1px solid var(--borde, #d7dbe0);
      }
      .resultados-docente button {
        display: flex;
        flex-direction: column;
        gap: 0.15rem;
        width: 100%;
        text-align: left;
        padding: 0.55rem 0.7rem;
        background: transparent;
        border: 0;
        cursor: pointer;
      }
      .resultados-docente button:hover,
      .resultados-docente button:focus-visible {
        background: var(--fondo-suave, #f2f5f8);
      }
      .resultado-nombre {
        font-weight: 600;
      }
      .etiqueta-afinidad {
        font-size: 0.78rem;
        color: var(--texto-suave, #5a6672);
      }
      .docente-elegido {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        flex-wrap: wrap;
      }
    `,
  ],
})
export class SolicitudesColaboracionComponent {
  private readonly auth = inject(AuthService);
  private readonly service = inject(SolicitudesColaboracionService);
  private readonly instituciones = inject(InstitucionesService);
  private readonly directorio = inject(DirectorioService);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);

  readonly bandeja = signal<BandejaSolicitudes | null>(null);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly exito = signal<string | null>(null);
  readonly trabajando = signal<number | null>(null);
  readonly pestana = signal<Pestana>('recibidas');

  /** Instituciones reales a las que se les puede pedir colaboración. */
  readonly institucionesDisponibles = signal<{ id: number; nombre: string; pais: string }[]>([]);

  readonly niveles = NIVELES_EDUCATIVOS;

  /** Búsqueda del docente destino (fase 6.3): ya no se escribe un número. */
  readonly busquedaDocente = signal('');
  readonly resultadosDocente = signal<DocenteDelDirectorio[]>([]);
  readonly buscandoDocente = signal(false);
  readonly docenteElegido = signal<DocenteDelDirectorio | null>(null);
  readonly etiquetaDeAfinidad = etiquetaDeAfinidad;
  readonly paises = PAISES;
  /** Afiliaciones activas con las que puedo aceptar una clase. */
  readonly afiliaciones = signal<AfiliacionActual[]>([]);
  readonly etiquetaAfiliacion = etiquetaAfiliacion;
  readonly solicitudParaAceptar = signal<SolicitudColaboracion | null>(null);
  readonly afiliacionAceptar = signal<number | null>(null);
  readonly errorAfiliacion = signal<string | null>(null);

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
    this.cargarAfiliaciones();
    const params = this.route.snapshot.queryParamMap;
    const usuarioId = Number(params.get('docente'));
    if (Number.isFinite(usuarioId) && usuarioId > 0) {
      const nombre = params.get('nombre')?.trim() || 'Docente seleccionado';
      const tipo = params.get('tipo') === 'INSTITUCION' ? 'INSTITUCION' : 'COMUNIDAD';
      const institucionNombre = params.get('institucion')?.trim() || '';
      this.formulario.patchValue({
        destinoTipo: 'DOCENTE',
        docenteDestinoUsuarioId: usuarioId,
      });
      this.docenteElegido.set({
        usuarioId,
        nombre,
        tipoPertenencia: tipo,
        institucion:
          tipo === 'INSTITUCION'
            ? {
                id: 0,
                nombre: institucionNombre || 'Institución',
                tipo: 'INSTITUCION',
              }
            : null,
        materias: [],
        afinidad: 'SIN_DATO',
      });
      this.busquedaDocente.set(nombre);
    }
    if (params.get('enviada') === '1') {
      this.exito.set(
        'Solicitud enviada. La verás en Enviadas y el docente la recibirá en su bandeja.',
      );
    }
    this.cargar();
  }

  private cargarAfiliaciones(): void {
    this.auth.getPerfil().subscribe({
      next: (perfil) => this.afiliaciones.set(afiliacionesActivas(perfil)),
      error: () => this.afiliaciones.set([]),
    });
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

  /** Busca docentes por nombre, materia o institución (fase 6.3). */
  buscarDocente(texto: string): void {
    this.busquedaDocente.set(texto);
    this.buscandoDocente.set(true);
    this.directorio.buscar({ texto }).subscribe({
      next: (pagina) => {
        this.resultadosDocente.set(pagina.items);
        this.buscandoDocente.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.resultadosDocente.set([]);
        this.buscandoDocente.set(false);
        this.error.set(extraerMensajeError(err, 'No se pudo buscar en el directorio'));
      },
    });
  }

  /** Elige el destinatario de la lista: nunca se escribe un id a mano. */
  elegirDocente(docente: DocenteDelDirectorio): void {
    this.docenteElegido.set(docente);
    this.formulario.patchValue({ docenteDestinoUsuarioId: docente.usuarioId });
    this.resultadosDocente.set([]);
  }

  quitarDocente(): void {
    this.docenteElegido.set(null);
    this.formulario.patchValue({ docenteDestinoUsuarioId: null });
    this.busquedaDocente.set('');
    this.resultadosDocente.set([]);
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
    if (!esInstitucion && !this.docenteElegido()) {
      this.error.set('Busca y elige al docente al que le pides colaboración.');
      return;
    }

    this.trabajando.set(-1);
    this.error.set(null);
    this.exito.set(null);
    this.service
      .crear({
        destinoTipo: esInstitucion ? 'INSTITUCION' : 'DOCENTE',
        institucionDestinoId: esInstitucion ? Number(v.institucionDestinoId) : undefined,
        docenteDestinoUsuarioId: !esInstitucion ? Number(v.docenteDestinoUsuarioId) : undefined,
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

  iniciales(nombre: string): string {
    const partes = nombre.trim().split(/\s+/).filter(Boolean);
    return `${partes[0]?.charAt(0) ?? ''}${partes[1]?.charAt(0) ?? ''}`.toUpperCase();
  }

  codigoSolicitud(id: number): string {
    return `SOL-${String(id).padStart(4, '0')}`;
  }

  fechaVencimiento(valor: string | null): string {
    if (!valor) return 'sin fecha';
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return 'sin fecha';
    return fecha.toLocaleDateString('es-MX', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }

  claseEstado(solicitud: SolicitudColaboracion): string {
    if (solicitud.estado === 'CLASE_CREADA' || solicitud.estado === 'ACEPTADA') {
      return 'aprobada';
    }
    if (solicitud.estado === 'RECHAZADA') return 'rechazada';
    if (solicitud.estado === 'VENCIDA') return 'vencida';
    return 'pendiente';
  }

  aceptar(solicitud: SolicitudColaboracion): void {
    // Con una sola afiliación no hay nada que preguntar. Con varias, la clase
    // necesita un contexto explícito y el backend no debe adivinarlo.
    if (this.afiliaciones().length > 1) {
      this.solicitudParaAceptar.set(solicitud);
      this.afiliacionAceptar.set(null);
      this.errorAfiliacion.set(null);
      return;
    }
    this.responder(solicitud, this.service.aceptar(solicitud.id, this.afiliaciones()[0]?.id));
  }

  confirmarAceptacion(): void {
    const solicitud = this.solicitudParaAceptar();
    const afiliacionId = this.afiliacionAceptar();
    if (!solicitud || afiliacionId == null) {
      this.errorAfiliacion.set('Elige con qué afiliación vas a dar esta clase.');
      return;
    }
    this.solicitudParaAceptar.set(null);
    this.errorAfiliacion.set(null);
    this.responder(solicitud, this.service.aceptar(solicitud.id, afiliacionId));
  }

  elegirAfiliacionAceptar(event: Event): void {
    const valor = Number((event.target as HTMLSelectElement).value);
    this.afiliacionAceptar.set(Number.isFinite(valor) && valor > 0 ? valor : null);
  }

  cerrarAceptacion(): void {
    if (this.trabajando()) return;
    this.solicitudParaAceptar.set(null);
    this.afiliacionAceptar.set(null);
    this.errorAfiliacion.set(null);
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
