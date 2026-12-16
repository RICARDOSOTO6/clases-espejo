import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../core/services/auth.service';
import { SolicitudesService } from '../../core/services/solicitudes.service';
import { SolicitudesColaboracionService } from '../../core/services/solicitudes-colaboracion.service';
import { DirectorioService, DocenteDelDirectorio } from '../../core/services/directorio.service';
import { InstitucionesService } from '../../core/services/instituciones.service';
import { ProyectosService } from '../../core/services/proyectos.service';
import { IdentidadCaceService } from '../../core/services/identidad-cace.service';
import { extraerMensajeError } from '../../core/utils/http-error.util';
import { Institucion, Perfil } from '../../core/models/auth.models';
import {
  PAISES,
  estadoProyectoLabel as etiquetaEstadoProyecto,
} from '../../core/constants/catalogos';
import { Materia } from '../../core/models/materia.models';
import { AsignacionMia, CreateSolicitudDto, Solicitud } from '../../core/models/solicitud.models';
import { Proyecto } from '../../core/models/proyecto.models';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { LayoutComponent } from '../../shared/components/layout/layout.component';
import { PendienteUi, UiStateService } from '../../core/services/ui-state.service';
import { RecordatoriosService } from '../../core/services/recordatorios.service';
import { Agenda, Urgencia } from '../../core/models/recordatorio.models';
import { CalendarioComponent } from '../../shared/components/calendario/calendario.component';
import { AgendaComponent } from '../../shared/components/agenda/agenda.component';
import { CarruselComponent } from '../../shared/components/carrusel/carrusel.component';
import { PremioTarjetaComponent } from '../../shared/components/premio-tarjeta/premio-tarjeta.component';
import { AsistenteEntrevistaComponent } from '../../shared/components/asistente-reglas/asistente-entrevista.component';
import type { ParcheAsistente } from '../../core/utils/asistente-reglas';
import {
  AsistenteReglasService,
  type RespuestaEntrevista,
} from '../../core/services/asistente-reglas.service';
import { LogoCaceComponent } from '../../shared/components/logo-cace/logo-cace.component';
import {
  afiliacionesActivas,
  etiquetaAfiliacion,
  type AfiliacionActual,
} from '../../core/utils/afiliaciones';
import { urlDeArchivo } from '../../core/utils/url-archivo.util';
import { claseUrgencia, etiquetaUrgencia } from '../../core/utils/urgencia.util';
import { fechaLarga, fechaTexto, hoyTexto } from '../../core/utils/fecha.util';

@Component({
  selector: 'app-docente',
  imports: [
    ReactiveFormsModule,
    ModalComponent,
    RouterLink,
    LayoutComponent,
    CalendarioComponent,
    AgendaComponent,
    CarruselComponent,
    PremioTarjetaComponent,
    LogoCaceComponent,
    AsistenteEntrevistaComponent,
  ],
  templateUrl: './docente.component.html',
  // Fase 7: el buscador de docentes de la red (en el formulario) y las filas de las
  // solicitudes directas, que tienen su propia tarjeta en el panel.
  styles: [
    `
      .modal-subtitulo {
        margin: -4px 0 16px;
        color: var(--text-muted);
        font-size: 14px;
        line-height: 1.45;
      }

      .solicitud-form .form-field {
        margin-bottom: 18px;
      }

      .solicitud-form label {
        color: var(--text);
        font-size: 13px;
        font-weight: 600;
      }

      .solicitud-form input,
      .solicitud-form select,
      .solicitud-form textarea {
        width: 100%;
        min-height: 44px;
        padding: 10px 12px;
        border: 1px solid var(--border);
        border-radius: 8px;
        background: var(--surface-2, var(--primary-50));
        color: var(--text);
        font: inherit;
        font-size: 14px;
      }

      .solicitud-form input:focus,
      .solicitud-form select:focus,
      .solicitud-form textarea:focus {
        border-color: var(--accent);
        outline: 2px solid var(--accent-soft);
        outline-offset: 1px;
      }

      .solicitud-form .field-hint {
        margin: 5px 0 0;
        color: var(--text-muted);
        font-size: 12px;
        line-height: 1.4;
      }

      .solicitud-form .modal-acciones {
        justify-content: flex-end;
        gap: 10px;
        margin-top: 4px;
        padding-top: 16px;
        border-top: 1px solid var(--border);
      }

      .solicitud-form .modal-acciones .btn {
        flex: 0 0 auto;
        min-width: 120px;
        min-height: 40px;
        border-radius: 8px;
        white-space: nowrap;
      }

      .solicitud-form .modal-acciones .btn-primary {
        background: var(--accent);
        color: #ffffff;
        box-shadow: 0 2px 4px rgba(15, 23, 42, 0.12);
      }

      .solicitud-form .modal-acciones .btn-primary:hover {
        background: var(--accent-hover);
      }

      .solicitud-form .modal-acciones .btn-secondary {
        border-color: var(--border);
        color: var(--text-muted);
        background: var(--surface);
      }

      .selector-docentes {
        padding: 14px;
        border: 1px solid var(--border);
        border-radius: 10px;
        background: var(--surface-2, var(--primary-50));
      }

      .selector-cabecera {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 8px;
      }

      .selector-cuenta {
        color: var(--text-muted);
        font-size: 12px;
        font-weight: 600;
        white-space: nowrap;
      }

      .input-busqueda {
        position: relative;
      }

      .input-busqueda svg {
        position: absolute;
        top: 50%;
        left: 12px;
        color: var(--text-muted);
        transform: translateY(-50%);
        pointer-events: none;
      }

      .input-busqueda input {
        padding-left: 40px;
      }

      .resultados-docente {
        display: grid;
        gap: 8px;
        max-height: 18rem;
        margin: 12px 0 0;
        padding: 0 2px 0 0;
        overflow-y: auto;
      }

      .docente-opcion {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px;
        border: 1px solid var(--border);
        border-radius: 8px;
        background: var(--surface);
      }

      .docente-opcion.elegido {
        border-color: var(--accent);
        outline: 2px solid var(--accent-soft);
      }

      .docente-opcion-avatar {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: 0 0 38px;
        width: 38px;
        height: 38px;
        border-radius: 50%;
        background: linear-gradient(135deg, var(--accent-soft) 0%, var(--primary-100) 100%);
        color: var(--accent-texto);
        font-size: 12px;
        font-weight: 700;
      }

      .docente-opcion-info {
        display: grid;
        flex: 1;
        gap: 2px;
        min-width: 0;
      }

      .docente-opcion-info strong {
        color: var(--text);
        font-size: 14px;
        overflow-wrap: anywhere;
      }

      .docente-opcion-info .muted {
        font-size: 12px;
        line-height: 1.35;
      }

      .docente-opcion-btn {
        flex: 0 0 auto;
        white-space: nowrap;
      }

      .cargar-mas-docentes {
        width: 100%;
        margin-top: 10px;
      }

      /* Solicitudes directas: una fila por solicitud, con el botón a la derecha y
         sin romper el ritmo de las demás tarjetas del panel. */
      .directas-nota {
        margin: 0 0 0.6rem;
        font-size: 0.85rem;
      }
      .directas-lista {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        gap: 0.4rem;
      }
      .directas-fila {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        padding: 0.55rem 0.7rem;
        border: 1px solid #e5e7eb;
        border-radius: 8px;
        background: #fafbfc;
      }
      .directas-texto {
        display: grid;
        gap: 0.15rem;
        min-width: 0;
      }
      .directas-titulo {
        font-size: 0.95rem;
        overflow-wrap: anywhere;
      }
      .directas-meta {
        font-size: 0.8rem;
        color: #6b7280;
      }
      .directas-accion {
        flex: 0 0 auto;
        white-space: nowrap;
      }
      @media (max-width: 520px) {
        .directas-fila {
          flex-direction: column;
          align-items: stretch;
        }
        .directas-accion {
          width: 100%;
          text-align: center;
        }
        .docente-opcion {
          align-items: flex-start;
          flex-wrap: wrap;
        }
        .docente-opcion-btn {
          width: 100%;
        }
        .solicitud-form .modal-acciones {
          flex-direction: column;
        }
        .solicitud-form .modal-acciones .btn {
          width: 100%;
          min-width: 0;
        }
      }
    `,
  ],
})
export class DocenteComponent implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly asistente = inject(AsistenteReglasService);

  /**
   * El armazón que se usa. Un miembro de la Comunidad entra con el menú de la red
   * (sin secciones de institución); cualquier otro docente, con el de siempre.
   */
  readonly rolLayout = computed<'DOCENTE' | 'DOCENTE_SOLITARIO'>(() => {
    const usuario = this.auth.currentUser();
    // La Comunidad y una institución pueden convivir. Solo se usa el armazón
    // de la red cuando no hay ninguna institución real activa.
    const tieneInstitucion = usuario?.perteneceAInstitucion ?? !usuario?.perteneceALaComunidad;
    return usuario?.perteneceALaComunidad && !tieneInstitucion ? 'DOCENTE_SOLITARIO' : 'DOCENTE';
  });
  private readonly solicitudesService = inject(SolicitudesService);
  private readonly directorio = inject(DirectorioService);
  private readonly colaboracion = inject(SolicitudesColaboracionService);
  private readonly institucionesService = inject(InstitucionesService);
  private readonly proyectosService = inject(ProyectosService);
  private readonly recordatoriosService = inject(RecordatoriosService);
  /**
   * Identidad de la CACE: de aquí salen las banderas de la comunidad y los
   * premios publicados de la sección «Comunidad». El tema ya lo aplica el
   * componente raíz.
   */
  private readonly identidad = inject(IdentidadCaceService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  /** Estado compartido con el esqueleto (buscador, campana y contadores). */
  readonly ui = inject(UiStateService);

  /** El calendario vive en su propia ventana emergente. */
  readonly calendarioAbierto = signal(false);

  constructor() {
    // El menú lateral pide abrir el calendario a través del estado compartido,
    // porque el layout proyecta el contenido y no puede llamarnos directamente.
    effect(() => {
      if (this.ui.abrirCalendario()) {
        this.calendarioAbierto.set(true);
        this.ui.atenderCalendario();
      }
    });

    // La guía interactiva necesita el formulario abierto para señalarlo paso a
    // paso, así que también lo pide por el estado compartido.
    effect(() => {
      const accion = this.ui.formularioSolicitud();
      if (!accion) return;
      if (accion === 'abrir') this.openNueva();
      else this.closeSolicitudModal();
      this.ui.atenderFormularioSolicitud();
    });
  }

  abrirCalendario(): void {
    this.calendarioAbierto.set(true);
  }

  cerrarCalendario(): void {
    this.calendarioAbierto.set(false);
  }

  irAPanelAgente(): void {
    void this.router.navigate(['/panel/agente']);
  }

  usuario = this.auth.currentUser();

  /**
   * Banderas de la comunidad: las mantiene la presidencia de la CACE y salen del
   * API, ya ordenadas y solo las activas. Si la tabla estuviera vacía, el
   * servicio devuelve la lista que antes estaba fija aquí.
   */
  readonly paisesComunidad = this.identidad.paises;
  /** Premios publicados, para la sección «Comunidad». */
  readonly premiosComunidad = this.identidad.premios;
  /** Lema de la CACE, con el de siempre como respaldo. */
  readonly lemaComunidad = this.identidad.lema;

  /** Nombre completo para la navbar. */
  get nombreUsuario(): string {
    const u = this.usuario;
    return u ? `${u.nombres} ${u.apellidoPaterno} ${u.apellidoMaterno}` : '';
  }

  /** Bandera del país del usuario para la navbar. */
  get banderaUrl(): string | null {
    const p = this.paisUsuario();
    return p ? this.flagUrl(p.codigo) : null;
  }

  get banderaAlt(): string {
    return this.paisUsuario()?.nombre ?? '';
  }

  asignaciones = signal<AsignacionMia[]>([]);
  instituciones = signal<Institucion[]>([]);
  materiasDestino = signal<Materia[]>([]);
  solicitudes = signal<Solicitud[]>([]);
  proyectos = signal<Proyecto[]>([]);
  paisUsuario = signal<{ codigo: string; nombre: string } | null>(null);

  /** Agenda de recordatorios: vencimientos, clases próximas y tareas. */
  readonly agenda = signal<Agenda | null>(null);

  /** Solicitudes que pasan el filtro del buscador de la barra superior. */
  readonly solicitudesFiltradas = computed(() =>
    this.solicitudes().filter((s) =>
      this.ui.coincide(
        s.titulo,
        s.objetivo,
        s.institucionDestino?.nombre,
        s.asignacionOrigen?.materia?.nombre,
      ),
    ),
  );

  /** Clases espejo que pasan el filtro del buscador. */
  readonly proyectosFiltrados = computed(() =>
    this.proyectos().filter((p) =>
      this.ui.coincide(
        p.solicitud?.titulo,
        p.solicitud?.institucionDestino?.nombre,
        p.solicitud?.asignacionOrigen?.docenteInstitucion?.institucion?.nombre,
        p.solicitud?.asignacionOrigen?.materia?.nombre,
        this.estadoProyectoLabel(p.estado),
      ),
    ),
  );

  /** Avisos y confirmaciones con el mismo estilo que el resto de la aplicación. */
  avisoPanel = signal<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  confirmacion = signal<{
    titulo: string;
    mensaje: string;
    accion: () => void;
  } | null>(null);

  // --- Modal solicitud ---
  readonly showSolicitudModal = signal(false);
  editandoSolicitud: Solicitud | null = null;
  solicitudLoading = signal(false);
  solicitudError = signal<string | null>(null);
  /** Asistente conversacional del formulario de solicitud. */
  readonly modoAsistenteSolicitud = signal(false);
  readonly respuestaEntrevista = signal<RespuestaEntrevista | null>(null);
  readonly cargandoEntrevista = signal(false);
  readonly errorEntrevista = signal<string | null>(null);
  private entrevistaSeq = 0;

  solicitudForm = this.fb.group({
    asignacionOrigenId: this.fb.control<number | null>(null, Validators.required),
    institucionDestinoId: this.fb.control<number | null>(null, Validators.required),
    /** Fase 7: solo cuando el destino es la red hay que decir a qué docente va. */
    docenteDestinoUsuarioId: this.fb.control<number | null>(null),
    materiaDestinoId: this.fb.control<number | null>(null),
    titulo: ['', Validators.required],
    objetivo: ['', Validators.required],
    fechaPropuesta: ['', Validators.required],
  });

  ngOnInit(): void {
    this.cargarDatos();
  }

  cargarDatos(): void {
    this.cargarAgenda();
    // Los premios de la sección «Comunidad». Si fallan, la sección se queda sin
    // esa lista pero las banderas y el resto de la pantalla siguen funcionando.
    this.identidad.cargarPremios().subscribe({ error: () => {} });
    this.auth.getPerfil().subscribe({
      next: (perfil) => {
        this.establecerPaisDesdePerfil(perfil);
        this.afiliacionesDocente.set(afiliacionesActivas(perfil));
      },
      error: () => {},
    });
    this.solicitudesService.misAsignaciones().subscribe({
      next: (r) => {
        this.asignaciones.set(r);
        if (!this.paisUsuario()) {
          this.establecerPais(r[0]?.docenteInstitucion?.institucion?.codigoPais);
        }
      },
      error: () => this.asignaciones.set([]),
    });
    // Fase 7: el formulario de solicitud ofrece la red además de las
    // instituciones reales.
    this.institucionesService.listar({ conRed: true }).subscribe({
      next: (r) => this.instituciones.set(r),
      error: () => this.instituciones.set([]),
    });
    // Fase 7: además de las que propongo, las que me llegan a mí.
    this.colaboracion.bandeja().subscribe({
      next: (r) => {
        this.solicitudesDirectas.set(
          (r.recibidas ?? []).map((s) => ({
            id: s.id,
            titulo: s.titulo,
            materia: s.materia,
            solicitante: s.solicitante?.nombre ?? 'Un docente',
            institucionSolicitante: s.solicitante?.institucion ?? undefined,
          })),
        );
        this.publicarEnLayout();
      },
      error: () => this.solicitudesDirectas.set([]),
    });
    this.solicitudesService.listarMias().subscribe({
      next: (r) => {
        this.solicitudes.set(r);
        this.publicarEnLayout();
      },
      error: (err: HttpErrorResponse) => {
        this.solicitudes.set([]);
        this.publicarEnLayout();
        this.avisar(
          'error',
          `No se pudieron cargar tus solicitudes: ${extraerMensajeError(err, 'error de conexión')}`,
        );
      },
    });
    this.proyectosService.listarMios().subscribe({
      next: (r) => {
        this.proyectos.set(r);
        this.publicarEnLayout();
      },
      error: (err: HttpErrorResponse) => {
        this.proyectos.set([]);
        this.publicarEnLayout();
        this.avisar(
          'error',
          `No se pudieron cargar tus proyectos: ${extraerMensajeError(err, 'error de conexión')}`,
        );
      },
    });
  }

  /** Carga la agenda de recordatorios (vencimientos, clases y tareas). */
  cargarAgenda(): void {
    this.recordatoriosService.obtener().subscribe({
      next: (agenda) => {
        this.agenda.set(agenda);
        // Los vencimientos urgentes también alimentan la campana.
        this.publicarEnLayout();
      },
      error: () => this.agenda.set(null),
    });
  }

  /** Marca de urgencia de una solicitud, o null si ya no espera respuesta. */
  marcaUrgencia(s: {
    urgencia?: Urgencia;
    diasRestantes?: number;
    enRevision?: boolean;
  }): string | null {
    if (!s.enRevision || !s.urgencia) return null;
    return etiquetaUrgencia(s.urgencia, s.diasRestantes ?? 0);
  }

  claseMarcaUrgencia(s: { urgencia?: Urgencia }): string {
    return claseUrgencia(s.urgencia ?? 'NORMAL');
  }

  reintentarCarga(): void {
    this.cerrarAviso();
    this.cargarDatos();
  }

  ngOnDestroy(): void {
    // Al salir de la pantalla no se dejan pendientes ni búsqueda de otro panel.
    this.ui.limpiarPantalla();
  }

  /**
   * Publica en el esqueleto lo que el usuario tiene pendiente: contadores del
   * menú lateral, avisos de la campana y clases espejo con chat.
   */
  private publicarEnLayout(): void {
    const proyectos = this.proyectos();
    const activos = proyectos.filter(
      (p) => p.estado === 'EN_PLANIFICACION' || p.estado === 'EN_CURSO',
    );
    const urgentes = (this.agenda()?.solicitudes ?? []).filter(
      (s) => s.urgencia === 'CRITICA' || s.urgencia === 'VENCIDA',
    );

    this.ui.publicarContadores({
      solicitudes: this.pendientes(),
      proyectos: activos.length,
      urgencias: urgentes.length,
    });

    const avisos: PendienteUi[] = [];
    // Lo más urgente primero: propuestas a punto de caducar.
    for (const s of urgentes.slice(0, 3)) {
      avisos.push({
        codigo: this.codigoSolicitud(s.id),
        titulo: `«${s.titulo}»: ${etiquetaUrgencia(s.urgencia, s.diasRestantes)}`,
        detalle: 'Si nadie responde, la solicitud se cancela sola.',
        ancla: 'solicitudes',
        tono: s.urgencia === 'VENCIDA' ? 'error' : 'aviso',
      });
    }
    for (const s of this.solicitudesDirectas().slice(0, 3)) {
      avisos.push({
        codigo: `DIR-${String(s.id).padStart(4, '0')}`,
        titulo: `Solicitud directa: «${s.titulo}»`,
        detalle: `De ${s.solicitante}${s.institucionSolicitante ? ` (${s.institucionSolicitante})` : ''}. Revísala en la bandeja.`,
        ancla: 'solicitudes-directas',
        tono: 'aviso',
      });
    }
    if (this.pendientes() > 0) {
      avisos.push({
        titulo: `${this.pendientes()} solicitud(es) sin resolver`,
        detalle: 'Están pendientes de revisión por las instituciones.',
        ancla: 'solicitudes',
        tono: 'aviso',
      });
    }
    for (const s of this.solicitudes()
      .filter((solicitud) => solicitud.estado === 'APROBADA')
      .slice(0, 3)) {
      avisos.push({
        codigo: this.codigoSolicitud(s.id),
        titulo: `Clase aprobada: «${s.titulo}»`,
        detalle: 'Completa la planificación conjunta.',
        ancla: 'proyectos',
        tono: 'ok',
      });
    }
    for (const p of proyectos.filter((p) => p.estado === 'EN_PLANIFICACION').slice(0, 3)) {
      avisos.push({
        codigo: `CLASE-${String(p.id).padStart(4, '0')}`,
        titulo: `Clase por planificar: «${p.solicitud?.titulo ?? 'Clase espejo'}»`,
        detalle: 'Completa la planificación conjunta con el otro docente.',
        ancla: 'proyectos',
        tono: 'aviso',
      });
    }
    for (const p of proyectos.filter((p) => p.estado === 'EN_CURSO').slice(0, 3)) {
      avisos.push({
        codigo: `CLASE-${String(p.id).padStart(4, '0')}`,
        titulo: `Clase en curso: «${p.solicitud?.titulo ?? 'Clase espejo'}»`,
        detalle: 'Registra la sesión y firma su reporte de clase.',
        ancla: 'proyectos',
        tono: 'ok',
      });
    }
    this.ui.publicarPendientes(avisos);

    this.ui.publicarChats(
      activos.map((p) => ({
        id: p.id,
        titulo: p.solicitud?.titulo ?? `Clase espejo #${p.id}`,
        detalle: `${p.solicitud?.asignacionOrigen?.docenteInstitucion?.institucion?.nombre ?? ''} → ${p.solicitud?.institucionDestino?.nombre ?? ''}`,
      })),
    );
  }

  codigoSolicitud(id: number): string {
    return `SOL-${String(id).padStart(4, '0')}`;
  }

  codigoDirecta(id: number): string {
    return `DIR-${String(id).padStart(4, '0')}`;
  }

  private establecerPaisDesdePerfil(perfil: Perfil): void {
    const entradas = perfil.docente?.instituciones ?? [];
    const entrada = entradas.find((i) => i.activo) ?? entradas[0];
    this.establecerPais(entrada?.institucion?.codigoPais);
  }

  private establecerPais(codigo: string | undefined): void {
    if (!codigo || this.paisUsuario()) return;
    const pais = PAISES.find((p) => p.codigo === codigo);
    if (pais) {
      this.paisUsuario.set({ codigo: pais.codigo, nombre: pais.nombre });
    }
  }

  flagUrl(codigo: string): string {
    return `https://flagcdn.com/w40/${codigo.toLowerCase()}.png`;
  }

  pendientes(): number {
    return this.solicitudes().filter(
      (s) => s.estado === 'PENDIENTE' || s.estado === 'APROBADA_POR_ORIGEN',
    ).length;
  }

  aprobadas(): number {
    return this.solicitudes().filter((s) => s.estado === 'APROBADA').length;
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }

  onDestinoChange(): void {
    this.cargarMateriasDestino(
      this.solicitudForm.get('institucionDestinoId')?.value ?? null,
      false,
    );
  }

  /**
   * Recarga las materias de la institución destino. Con `conservarSeleccion`
   * (al editar) NO borra la materia ya elegida: antes, cualquier edición
   * eliminaba la materia destino sin avisar.
   */
  private cargarMateriasDestino(destinoId: number | null, conservarSeleccion: boolean): void {
    const seleccionada = this.solicitudForm.get('materiaDestinoId')?.value ?? null;
    this.materiasDestino.set([]);
    if (!conservarSeleccion) {
      this.solicitudForm.patchValue({ materiaDestinoId: null });
    }
    if (destinoId == null) return;

    this.institucionesService.listarMaterias(destinoId).subscribe({
      next: (r) => {
        this.materiasDestino.set(r);
        // Si la materia guardada ya no pertenece a esta institución, se limpia.
        if (conservarSeleccion && seleccionada != null && !r.some((m) => m.id === seleccionada)) {
          this.solicitudForm.patchValue({ materiaDestinoId: null });
        }
      },
      error: () => this.materiasDestino.set([]),
    });
  }

  /**
   * ¿El destino elegido es la red de la CACE?
   *
   * Es un **método** y no un computed: el valor del formulario no es una señal,
   * así que un computed se quedaría con la primera respuesta y el buscador de
   * docentes no aparecería al cambiar el destino.
   */
  destinoEsLaRed(): boolean {
    const id = this.solicitudForm.controls.institucionDestinoId.value;
    const institucion = this.instituciones().find((i) => i.id === id);
    return institucion?.tipo === 'COMUNIDAD';
  }

  /**
   * Solicitudes **directas** que le llegan a esta persona (fase 7). Un docente de
   * la red no tiene institución que las reciba: si el panel no las mostrara, no
   * las vería en ningún sitio.
   */
  readonly solicitudesDirectas = signal<
    {
      id: number;
      titulo: string;
      materia: string;
      solicitante: string;
      institucionSolicitante?: string;
    }[]
  >([]);
  /** Afiliaciones activas para mostrar sus logos en el inicio. */
  readonly afiliacionesDocente = signal<AfiliacionActual[]>([]);
  readonly etiquetaAfiliacion = etiquetaAfiliacion;
  readonly urlDeArchivo = urlDeArchivo;

  /** Docentes de la red que coinciden con la búsqueda (para elegir el destino). */
  readonly docentesDeLaRed = signal<DocenteDelDirectorio[]>([]);
  readonly buscandoDocente = signal(false);
  readonly totalDocentesRed = signal(0);
  readonly paginaDocentesRed = signal(1);
  readonly textoBusquedaRed = signal('');
  readonly cargandoMasDocentesRed = signal(false);
  readonly hayMasDocentesRed = computed(
    () => this.docentesDeLaRed().length < this.totalDocentesRed(),
  );

  /** Busca dentro de la red: aquí sí se elige a la persona. */
  buscarDocenteDeLaRed(texto: string, pagina = 1): void {
    const institucion = this.instituciones().find((i) => i.tipo === 'COMUNIDAD');
    if (!institucion) return;
    this.textoBusquedaRed.set(texto);
    if (pagina === 1) this.buscandoDocente.set(true);
    else this.cargandoMasDocentesRed.set(true);
    this.directorio.buscar({ texto, institucionId: institucion.id, pagina }).subscribe({
      next: (r) => {
        const propios = this.auth.currentUser()?.id;
        const filtrados = r.items.filter((d) => d.usuarioId !== propios);
        this.docentesDeLaRed.set(
          pagina === 1 ? filtrados : [...this.docentesDeLaRed(), ...filtrados],
        );
        this.totalDocentesRed.set(Math.max(0, r.total - (propios != null ? 1 : 0)));
        this.paginaDocentesRed.set(r.pagina);
        this.buscandoDocente.set(false);
        this.cargandoMasDocentesRed.set(false);
      },
      error: () => {
        if (pagina === 1) this.docentesDeLaRed.set([]);
        this.buscandoDocente.set(false);
        this.cargandoMasDocentesRed.set(false);
      },
    });
  }

  cargarMasDocentesRed(): void {
    if (!this.hayMasDocentesRed() || this.cargandoMasDocentesRed()) return;
    this.buscarDocenteDeLaRed(this.textoBusquedaRed(), this.paginaDocentesRed() + 1);
  }

  iniciales(nombre: string): string {
    const partes = nombre.trim().split(/\s+/).filter(Boolean);
    return `${partes[0]?.charAt(0) ?? ''}${partes[1]?.charAt(0) ?? ''}`.toUpperCase();
  }

  elegirDocenteDeLaRed(docente: DocenteDelDirectorio): void {
    this.solicitudForm.patchValue({ docenteDestinoUsuarioId: docente.usuarioId });
  }

  openNueva(): void {
    this.editandoSolicitud = null;
    this.solicitudForm.reset({
      asignacionOrigenId: null,
      institucionDestinoId: null,
      materiaDestinoId: null,
      titulo: '',
      objetivo: '',
      fechaPropuesta: '',
    });
    this.materiasDestino.set([]);
    this.docentesDeLaRed.set([]);
    this.solicitudError.set(null);
    this.modoAsistenteSolicitud.set(false);
    this.respuestaEntrevista.set(null);
    this.errorEntrevista.set(null);
    this.showSolicitudModal.set(true);
    // La red primero en la lista de docentes posibles.
    this.buscarDocenteDeLaRed('');
  }

  openEditar(s: Solicitud): void {
    this.editandoSolicitud = s;
    this.solicitudForm.patchValue({
      asignacionOrigenId: s.asignacionOrigen.id,
      institucionDestinoId: s.institucionDestino.id,
      materiaDestinoId: s.materiaDestino?.id ?? null,
      titulo: s.titulo,
      objetivo: s.objetivo,
      fechaPropuesta: this.formatearFecha(s.fechaPropuesta),
    });
    this.solicitudError.set(null);
    this.modoAsistenteSolicitud.set(false);
    this.respuestaEntrevista.set(null);
    this.errorEntrevista.set(null);
    this.showSolicitudModal.set(true);
    // Recarga las materias destino conservando la que la solicitud ya tenía.
    this.cargarMateriasDestino(s.institucionDestino.id, true);
  }

  closeSolicitudModal(): void {
    this.modoAsistenteSolicitud.set(false);
    this.respuestaEntrevista.set(null);
    this.errorEntrevista.set(null);
    this.showSolicitudModal.set(false);
  }

  tituloModalSolicitud(): string {
    if (this.modoAsistenteSolicitud()) return 'Asistente de reglas';
    return this.editandoSolicitud ? 'Editar solicitud' : 'Nueva solicitud';
  }

  abrirAsistenteSolicitud(): void {
    if (
      this.asignaciones().length === 1 &&
      this.solicitudForm.controls.asignacionOrigenId.value == null
    ) {
      this.solicitudForm.patchValue({ asignacionOrigenId: this.asignaciones()[0].id });
    }
    this.modoAsistenteSolicitud.set(true);
    this.respuestaEntrevista.set(null);
    this.errorEntrevista.set(null);
    this.solicitarSiguientePasoEntrevista();
  }

  salirEntrevistaSolicitud(): void {
    this.modoAsistenteSolicitud.set(false);
    this.respuestaEntrevista.set(null);
    this.errorEntrevista.set(null);
    this.cargandoEntrevista.set(false);
  }

  aplicarRespuestaEntrevista(parche: ParcheAsistente): void {
    for (const [campo, valor] of Object.entries(parche)) {
      const control = this.solicitudForm.get(campo);
      if (!control) continue;
      control.setValue(valor);
      control.markAsDirty();
    }
    if ('institucionDestinoId' in parche) {
      this.onDestinoChange();
      if (this.destinoEsLaRed()) this.buscarDocenteDeLaRed('');
    }
    this.solicitarSiguientePasoEntrevista();
  }

  private solicitarSiguientePasoEntrevista(): void {
    const secuencia = ++this.entrevistaSeq;
    this.cargandoEntrevista.set(true);
    this.errorEntrevista.set(null);
    this.asistente.entrevistaSolicitud(this.contextoEntrevistaSolicitud()).subscribe({
      next: (respuesta) => {
        if (secuencia !== this.entrevistaSeq) return;
        this.respuestaEntrevista.set(respuesta);
        this.cargandoEntrevista.set(false);
      },
      error: (err: HttpErrorResponse) => {
        if (secuencia !== this.entrevistaSeq) return;
        this.cargandoEntrevista.set(false);
        this.errorEntrevista.set(
          extraerMensajeError(err, 'No se pudo preparar la siguiente pregunta.'),
        );
      },
    });
  }

  private contextoEntrevistaSolicitud(): Record<string, unknown> {
    const v = this.solicitudForm.getRawValue();
    const nombreInstitucion = (i: { nombre?: string; tipo?: string } | undefined) =>
      i?.tipo === 'COMUNIDAD' ? 'Comunidad de Apoyo para Clases Espejo' : (i?.nombre ?? '');

    return {
      asignaciones: this.asignaciones().map((a) => ({
        id: a.id,
        etiqueta: this.nombreAsignacion(a),
        institucion: nombreInstitucion(a.docenteInstitucion.institucion),
        materia: a.materia.nombre,
      })),
      instituciones: this.instituciones().map((i) => ({
        id: i.id,
        etiqueta:
          i.tipo === 'COMUNIDAD'
            ? `${nombreInstitucion(i)} — elegir docente`
            : `${i.nombre} (${i.pais})`,
        tipo: i.tipo ?? 'INSTITUCION',
      })),
      docentesRed: this.docentesDeLaRed().map((d) => ({
        usuarioId: d.usuarioId,
        etiqueta: d.institucion ? `${d.nombre} — ${nombreInstitucion(d.institucion)}` : d.nombre,
      })),
      valores: {
        asignacionOrigenId: v.asignacionOrigenId ?? null,
        institucionDestinoId: v.institucionDestinoId ?? null,
        docenteDestinoUsuarioId: v.docenteDestinoUsuarioId ?? null,
        fechaPropuesta: v.fechaPropuesta ?? '',
        titulo: v.titulo ?? '',
        objetivo: v.objetivo ?? '',
      },
      fechaHoy: hoyTexto(),
      fechaMinima: this.fechaMinimaPropuesta(),
      diasMinimos: this.diasMinimosPropuesta(),
    };
  }

  submitSolicitud(): void {
    if (this.solicitudLoading()) return;
    if (this.solicitudForm.invalid) return;

    const v = this.solicitudForm.value;
    if (v.asignacionOrigenId == null || v.institucionDestinoId == null) return;
    // Fase 7: pedirle una clase a la red es pedírsela a una persona concreta.
    if (this.destinoEsLaRed() && v.docenteDestinoUsuarioId == null) {
      this.solicitudError.set(
        'Elige al docente de la Comunidad con el que quieres la clase: la red no asigna a nadie.',
      );
      return;
    }

    if ((v.fechaPropuesta ?? '') < hoyTexto()) {
      this.solicitudError.set('La fecha propuesta no puede estar en el pasado');
      return;
    }

    // La propuesta debe respetar la antelación con la que se puede responder.
    if ((v.fechaPropuesta ?? '') < this.fechaMinimaPropuesta()) {
      this.solicitudError.set(
        `Propón la clase con al menos ${this.diasMinimosPropuesta()} días de antelación (desde el ${fechaLarga(this.fechaMinimaPropuesta())})`,
      );
      return;
    }

    const dto: CreateSolicitudDto = {
      asignacionOrigenId: v.asignacionOrigenId,
      institucionDestinoId: v.institucionDestinoId,
      docenteDestinoUsuarioId: this.destinoEsLaRed()
        ? (v.docenteDestinoUsuarioId ?? undefined)
        : undefined,
      materiaDestinoId: v.materiaDestinoId ?? null,
      titulo: (v.titulo ?? '').trim(),
      objetivo: (v.objetivo ?? '').trim(),
      fechaPropuesta: v.fechaPropuesta ?? '',
    };

    this.solicitudLoading.set(true);
    this.solicitudError.set(null);

    const req = this.editandoSolicitud
      ? this.solicitudesService.actualizar(this.editandoSolicitud.id, dto)
      : this.solicitudesService.crear(dto);

    req.subscribe({
      next: () => {
        this.solicitudLoading.set(false);
        this.showSolicitudModal.set(false);
        this.cargarDatos();
      },
      error: (err: HttpErrorResponse) => {
        this.solicitudLoading.set(false);
        this.solicitudError.set(extraerMensajeError(err, 'Error al guardar la solicitud'));
      },
    });
  }

  cancelarSolicitud(s: Solicitud): void {
    this.confirmarAccion('Cancelar solicitud', `¿Cancelar la solicitud "${s.titulo}"?`, () =>
      this.solicitudesService.cancelar(s.id).subscribe({
        next: () => {
          this.avisar('ok', 'Solicitud cancelada');
          this.cargarDatos();
        },
        error: (err: HttpErrorResponse) =>
          this.avisar('error', extraerMensajeError(err, 'Error al cancelar la solicitud')),
      }),
    );
  }

  avisar(tipo: 'ok' | 'error', texto: string): void {
    this.avisoPanel.set({ tipo, texto });
  }

  cerrarAviso(): void {
    this.avisoPanel.set(null);
  }

  confirmarAccion(titulo: string, mensaje: string, accion: () => void): void {
    this.confirmacion.set({ titulo, mensaje, accion });
  }

  cerrarConfirmacion(): void {
    this.confirmacion.set(null);
  }

  ejecutarConfirmacion(): void {
    const c = this.confirmacion();
    this.confirmacion.set(null);
    c?.accion();
  }

  // --- Helpers ---
  /**
   * Cómo se nombra una asignación en el selector de origen. Con la clave a la vista
   * se distingue una **materia** de cualquier otra cosa que se llame parecido.
   */
  nombreAsignacion(a: AsignacionMia): string {
    const clave = a.materia.clave ? ` (${a.materia.clave})` : '';
    const institucion =
      a.docenteInstitucion.institucion.tipo === 'COMUNIDAD'
        ? 'Comunidad CACE'
        : a.docenteInstitucion.institucion.nombre;
    return `${institucion} · ${a.materia.nombre}${clave} · ${a.periodoEscolar}`;
  }

  estadoLabel(s: Solicitud): string {
    switch (s.estado) {
      case 'PENDIENTE':
        return 'Pendiente';
      case 'APROBADA_POR_ORIGEN':
        return 'Aprobada por origen';
      case 'APROBADA':
        return 'Aprobada';
      case 'RECHAZADA':
        return 'Rechazada';
      case 'CADUCADA':
        return 'Caducada';
      default:
        return s.estado;
    }
  }

  /** Día de calendario tal como lo guarda el backend. Se toma el texto para no
   * restar un día en husos negativos ni degradar el dato al guardar. */
  formatearFecha(fecha: string): string {
    return fechaTexto(fecha);
  }

  /** Antelación mínima para proponer (la manda el backend; 8 por defecto). */
  diasMinimosPropuesta(): number {
    return this.agenda()?.configuracion?.diasMinimosPropuesta ?? 8;
  }

  /** Primera fecha que se puede proponer, como texto `YYYY-MM-DD`. */
  fechaMinimaPropuesta(): string {
    const minimo = new Date();
    minimo.setDate(minimo.getDate() + this.diasMinimosPropuesta());
    return hoyTexto(minimo);
  }

  /** Etiqueta del estado de una clase espejo (catálogo compartido). */
  readonly estadoProyectoLabel = etiquetaEstadoProyecto;
}
