import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../core/services/auth.service';
import { extraerMensajeError } from '../../core/utils/http-error.util';
import {
  AgentesService,
  HistorialClase,
  HistorialDocente,
  InvitacionPendiente,
} from '../../core/services/agentes.service';
import { MateriasService } from '../../core/services/materias.service';
import { InstitucionesService } from '../../core/services/instituciones.service';
import {
  AvisoSolicitudDirecta,
  SolicitudesColaboracionService,
} from '../../core/services/solicitudes-colaboracion.service';
import { SolicitudesService } from '../../core/services/solicitudes.service';
import { ProyectosService } from '../../core/services/proyectos.service';
import { ParticipantesService } from '../../core/services/participantes.service';
import { IdentidadCaceService } from '../../core/services/identidad-cace.service';
import { Institucion, InviteDocenteDto, AltaPendiente } from '../../core/models/auth.models';
import { RevisarSolicitudDto, SolicitudEntrante } from '../../core/models/solicitud.models';
import { ParticipacionPendiente } from '../../core/models/proyecto.models';
import {
  PAISES,
  PERIODOS_ESCOLARES,
  PROGRAMAS_EDUCATIVOS,
  estadoProyectoLabel as etiquetaEstadoProyecto,
} from '../../core/constants/catalogos';
import { Asignacion, DocenteInstitucion, Materia } from '../../core/models/materia.models';
import { Proyecto } from '../../core/models/proyecto.models';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { LayoutComponent } from '../../shared/components/layout/layout.component';
import { InvitarSecretariaComponent } from './invitar-secretaria.component';
import { DesempenoComponent } from '../../shared/components/desempeno/desempeno.component';
import { PendienteUi, UiStateService } from '../../core/services/ui-state.service';
import { RecordatoriosService } from '../../core/services/recordatorios.service';
import { Agenda, Urgencia } from '../../core/models/recordatorio.models';
import { CalendarioComponent } from '../../shared/components/calendario/calendario.component';
import { AgendaComponent } from '../../shared/components/agenda/agenda.component';
import { claseUrgencia, etiquetaUrgencia } from '../../core/utils/urgencia.util';
import { fechaTexto } from '../../core/utils/fecha.util';
import { urlDeArchivo } from '../../core/utils/url-archivo.util';
import { prepararLogo } from '../../core/utils/imagen.util';
import { CarruselComponent } from '../../shared/components/carrusel/carrusel.component';
import { PremioTarjetaComponent } from '../../shared/components/premio-tarjeta/premio-tarjeta.component';

@Component({
  selector: 'app-agente',
  imports: [
    ReactiveFormsModule,
    ModalComponent,
    RouterLink,
    LayoutComponent,
    CalendarioComponent,
    AgendaComponent,
    CarruselComponent,
    PremioTarjetaComponent,
    InvitarSecretariaComponent,
    DesempenoComponent,
  ],
  templateUrl: './agente.component.html',
})
export class AgenteComponent implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly agentes = inject(AgentesService);
  private readonly materiasService = inject(MateriasService);
  private readonly institucionesService = inject(InstitucionesService);
  private readonly solicitudesService = inject(SolicitudesService);
  private readonly colaboracion = inject(SolicitudesColaboracionService);
  private readonly proyectosService = inject(ProyectosService);
  private readonly participantesService = inject(ParticipantesService);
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

    // La guía interactiva abre el formulario de invitación para señalarlo paso a
    // paso; también lo pide por el estado compartido. Es el mismo mecanismo que
    // usa la pantalla del docente con «Nueva solicitud».
    effect(() => {
      const accion = this.ui.formularioInvitacion();
      if (!accion) return;
      if (accion === 'abrir') this.openInvite();
      else this.closeInvite();
      this.ui.atenderFormularioInvitacion();
    });
  }

  abrirCalendario(): void {
    this.calendarioAbierto.set(true);
  }

  cerrarCalendario(): void {
    this.calendarioAbierto.set(false);
  }

  usuario = this.auth.currentUser();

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

  // --- Invitar docente ---
  showInviteModal = false;
  inviteLoading = signal(false);
  inviteError = signal<string | null>(null);
  inviteSuccess = signal<string | null>(null);
  inviteLink = signal<string | null>(null);
  inviteCopiado = signal(false);

  inviteForm = this.fb.group({
    correo: ['', [Validators.required, Validators.email]],
    numeroEmpleado: ['', Validators.required],
  });

  // --- Perfil docente sobre la misma cuenta ---
  readonly tieneDocente = computed(() => {
    const usuario = this.auth.currentUser();
    return usuario?.tieneDocente === true || usuario?.roles?.includes('DOCENTE') === true;
  });
  showPerfilDocenteModal = false;
  perfilDocenteLoading = signal(false);
  perfilDocenteError = signal<string | null>(null);
  perfilDocenteSuccess = signal<string | null>(null);
  perfilDocenteForm = this.fb.group({
    gradoAcademico: ['', Validators.required],
    especialidad: ['', Validators.required],
    numeroEmpleado: ['', Validators.required],
    materiaId: [null as number | null, Validators.required],
    periodoEscolar: [PERIODOS_ESCOLARES[PERIODOS_ESCOLARES.length - 1], Validators.required],
  });

  // --- Datos ---
  docentes = signal<DocenteInstitucion[]>([]);
  /** Invitaciones que aún no se han activado (incluidas las caducadas). */
  invitacionesPendientes = signal<InvitacionPendiente[]>([]);
  participacionesPendientes = signal<ParticipacionPendiente[]>([]);
  reenviandoId = signal<number | null>(null);
  materias = signal<Materia[]>([]);
  asignaciones = signal<Asignacion[]>([]);
  institucion = signal<Institucion | null>(null);
  institucionCargada = signal(false);

  /**
   * ¿Está el agente todavía sin habilitar? Pasa cuando su institución no está
   * aprobada por la CACE o cuando su alta aún no la ha confirmado un agente de
   * esa institución. Mientras tanto solo puede completar los datos.
   */
  readonly bloqueado = computed(
    () => this.institucionCargada() && this.institucion()?.puedeOperar === false,
  );
  readonly motivoBloqueo = computed(() => this.institucion()?.motivoBloqueo ?? null);

  // --- Logo de la institución ---
  readonly logoSubiendo = signal(false);
  readonly logoError = signal<string | null>(null);

  // --- Altas pendientes de confirmar (mi institución) ---
  readonly altasPendientes = signal<AltaPendiente[]>([]);
  readonly cargandoAltas = signal(false);
  readonly errorAltas = signal<string | null>(null);
  readonly avisoAltas = signal<string | null>(null);
  /** Alta cuya confirmación o rechazo está en curso. */
  readonly altaEnProceso = signal<number | null>(null);
  /** Alta que se está rechazando (pide motivo antes de enviar). */
  readonly altaARechazar = signal<AltaPendiente | null>(null);
  readonly motivoRechazo = signal('');

  readonly paises = PAISES;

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
  readonly programas = PROGRAMAS_EDUCATIVOS;
  readonly periodos = PERIODOS_ESCOLARES;
  prefijoTelefono = signal('');

  // --- Historial de docentes (archivero digital) ---
  showHistorialModal = false;
  historialLoading = signal(false);
  historialError = signal<string | null>(null);
  historial = signal<HistorialDocente | null>(null);
  historialDocenteActual: DocenteInstitucion | null = null;

  // --- Modal institución ---
  showInstitucionModal = false;
  institucionLoading = signal(false);
  institucionError = signal<string | null>(null);

  institucionForm = this.fb.group({
    nombre: ['', Validators.required],
    paisCodigo: ['', Validators.required],
    estado: ['', Validators.required],
    ciudad: ['', Validators.required],
    telefono: ['', Validators.required],
    direccion: ['', Validators.required],
  });

  // --- Modal materia ---
  showMateriaModal = false;
  editandoMateria: Materia | null = null;
  materiaLoading = signal(false);
  materiaError = signal<string | null>(null);

  materiaForm = this.fb.group({
    clave: ['', Validators.required],
    nombre: ['', Validators.required],
    programaEducativo: ['', Validators.required],
    descripcion: ['', Validators.required],
  });

  // --- Modal asignar ---
  showAsignarModal = false;
  materiaAsignar: Materia | null = null;
  asignarLoading = signal(false);
  asignarError = signal<string | null>(null);

  asignarForm = this.fb.group({
    docenteInstitucionId: this.fb.control<number | null>(null, Validators.required),
    periodoEscolar: this.fb.control<string>('', Validators.required),
  });

  // --- Solicitudes recibidas (Semana 4) ---
  solicitudesEntrantes = signal<SolicitudEntrante[]>([]);

  /**
   * Avisos de **solo lectura** (fase 6.4): solicitudes dirigidas a los docentes
   * de la institución. La institución queda informada y no puede decidirlas, por
   * eso aquí no hay botones de aceptar, rechazar ni asignar.
   */
  solicitudesDirectas = signal<AvisoSolicitudDirecta[]>([]);
  proyectos = signal<Proyecto[]>([]);

  /** Agenda de recordatorios: vencimientos, clases próximas y tareas. */
  readonly agenda = signal<Agenda | null>(null);

  // Secciones colapsables (materias empieza plegada).
  mostrarDocentes = signal(true);
  mostrarMaterias = signal(false);

  /** Texto del contador de una tarjeta: "X de Y" con la búsqueda activa. */
  contador(visibles: number, total: number): string {
    return this.ui.busqueda() ? `${visibles} de ${total}` : `${total}`;
  }

  /** Docentes que pasan el filtro del buscador de la barra superior. */
  readonly docentesFiltrados = computed(() =>
    this.docentes().filter((d) =>
      this.ui.coincide(
        this.nombreDocente(d),
        d.numeroEmpleado,
        d.docente?.usuario?.correo,
        d.docente?.especialidad,
        d.activo ? 'activo' : 'desactivado',
      ),
    ),
  );

  /** Materias que pasan el filtro del buscador. */
  readonly materiasFiltradas = computed(() =>
    this.materias().filter((m) =>
      this.ui.coincide(m.nombre, m.clave, m.programaEducativo, m.descripcion),
    ),
  );

  /** ¿La solicitud coincide con lo escrito en el buscador? */
  private coincideSolicitud(s: SolicitudEntrante): boolean {
    return this.ui.coincide(
      s.titulo,
      s.objetivo,
      s.institucionDestino?.nombre,
      s.asignacionOrigen?.docenteInstitucion?.institucion?.nombre,
      s.asignacionOrigen?.materia?.nombre,
      this.nombreDocenteEntrante(s),
      this.estadoLabelSolicitud(s),
    );
  }

  /** ¿La clase espejo coincide con lo escrito en el buscador? */
  private coincideProyecto(p: Proyecto): boolean {
    return this.ui.coincide(
      p.solicitud?.titulo,
      p.solicitud?.asignacionOrigen?.docenteInstitucion?.institucion?.nombre,
      p.solicitud?.institucionDestino?.nombre,
      this.estadoProyectoLabel(p.estado),
    );
  }

  /** Avisos y confirmaciones con el mismo estilo que el resto de la aplicación. */
  avisoPanel = signal<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  confirmacion = signal<{
    titulo: string;
    mensaje: string;
    accion: () => void;
  } | null>(null);

  showRevisionModal = false;
  solicitudARevisar: SolicitudEntrante | null = null;
  revisionLoading = signal(false);
  revisionError = signal<string | null>(null);

  revisionForm = this.fb.group({
    decision: ['APROBADA', Validators.required],
    comentario: [''],
    asignacionDestinoId: this.fb.control<number | null>(null),
  });

  ngOnInit(): void {
    this.cargarDatos();
  }

  cargarDatos(): void {
    this.cargarAgenda();
    this.cargarDocentes();
    this.cargarInvitaciones();
    this.cargarMaterias();
    this.cargarAsignaciones();
    this.cargarSolicitudes();
    this.cargarProyectos();
    this.cargarParticipacionesPendientes();
    this.cargarInstitucion();
    // Los premios de la sección «Comunidad». Si fallan, la sección se queda sin
    // esa lista pero las banderas y el resto de la pantalla siguen funcionando.
    this.identidad.cargarPremios().subscribe({ error: () => {} });
  }

  cargarParticipacionesPendientes(): void {
    this.participantesService.pendientes().subscribe({
      next: (pendientes) => this.participacionesPendientes.set(pendientes),
      error: () => this.participacionesPendientes.set([]),
    });
  }

  ngOnDestroy(): void {
    // Al salir de la pantalla no se dejan pendientes ni búsqueda de otro panel.
    this.ui.limpiarPantalla();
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

  /** Docentes a los que todavía no se les asignó ninguna materia. */
  private docentesSinMateria(): number {
    const conMateria = new Set(this.asignaciones().map((a) => a.docenteInstitucion.id));
    return this.docentes().filter((d) => !conMateria.has(d.id)).length;
  }

  /**
   * Publica en el esqueleto lo que el agente tiene pendiente: contadores del
   * menú lateral, avisos de la campana y clases espejo con chat.
   */
  private publicarEnLayout(): void {
    const porRevisar = this.pendientesEntrantes();
    const activos = this.proyectosActivos();
    const urgentes = (this.agenda()?.solicitudes ?? []).filter(
      (s) => s.urgencia === 'CRITICA' || s.urgencia === 'VENCIDA',
    );

    this.ui.publicarContadores({
      docentes: this.docentes().length,
      materias: this.materias().length,
      solicitudes: porRevisar,
      proyectos: activos.length,
      urgencias: urgentes.length,
    });

    const avisos: PendienteUi[] = [];
    // Lo más urgente primero: solicitudes a punto de caducar.
    for (const s of urgentes.slice(0, 3)) {
      avisos.push({
        titulo: `«${s.titulo}»: ${etiquetaUrgencia(s.urgencia, s.diasRestantes)}`,
        detalle: s.meToca
          ? 'Sin respuesta de tu institución, la solicitud se cancela sola.'
          : `Espera respuesta de ${s.contraparte}.`,
        ancla: 'solicitudes',
        tono: s.urgencia === 'VENCIDA' ? 'error' : 'aviso',
      });
    }
    if (this.institucionCargada() && this.bloqueado()) {
      avisos.push({
        titulo: 'Tu institución aún no puede operar',
        detalle: this.motivoBloqueo() ?? 'Completa los datos de tu institución para poder operar.',
        ancla: 'institucion',
        tono: 'error',
      });
    } else if (this.institucionCargada() && !this.institucionCompleta()) {
      avisos.push({
        titulo: 'Completa el registro de tu institución',
        detalle: 'Sin esos datos, otras instituciones no pueden colaborar contigo.',
        ancla: 'institucion',
        tono: 'error',
      });
    }
    if (this.altasPendientes().length > 0) {
      const cuantas = this.altasPendientes().length;
      avisos.push({
        titulo: `${cuantas} alta(s) esperan tu confirmación`,
        detalle: 'Alguien se registró eligiendo tu institución: confírmalo o recházalo.',
        ancla: 'confirmaciones',
        tono: 'aviso',
      });
    }
    if (porRevisar > 0) {
      avisos.push({
        titulo: `${porRevisar} solicitud(es) esperan tu revisión`,
        detalle: 'Revisa y responde para no detener a los docentes.',
        ancla: 'solicitudes',
        tono: 'aviso',
      });
    }
    if (this.docentesSinMateria() > 0) {
      avisos.push({
        titulo: `${this.docentesSinMateria()} docente(s) sin materia asignada`,
        detalle: 'Sin asignación no pueden proponer una clase espejo.',
        ancla: 'docentes',
        tono: 'aviso',
      });
    }
    if (activos.length > 0) {
      avisos.push({
        titulo: `${activos.length} clase(s) espejo activa(s)`,
        detalle: 'Puedes consultar su avance cuando quieras.',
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

  /**
   * Recargas por recurso: antes, cada acción puntual recargaba las seis fuentes,
   * lo que hacía parpadear los contadores y podía pisar el formulario de
   * institución mientras se escribía.
   */
  cargarDocentes(): void {
    this.materiasService.listarDocentes().subscribe({
      next: (r) => {
        this.docentes.set(r);
        this.publicarEnLayout();
      },
      error: (err: HttpErrorResponse) => {
        this.docentes.set([]);
        this.publicarEnLayout();
        this.avisarErrorCarga(err);
      },
    });
  }

  /**
   * Invitaciones todavía sin activar. Se muestran también las caducadas: son
   * justo las que el agente necesita reenviar.
   */
  cargarInvitaciones(): void {
    this.agentes.listarInvitaciones().subscribe({
      next: (lista) => this.invitacionesPendientes.set(lista),
      error: () => this.invitacionesPendientes.set([]),
    });
  }

  /** Reenvía una invitación pendiente con un enlace nuevo. */
  reenviarInvitacion(invitacion: InvitacionPendiente): void {
    if (this.reenviandoId() !== null) return;
    this.reenviandoId.set(invitacion.id);

    this.agentes.reenviarInvitacion(invitacion.id).subscribe({
      next: (res) => {
        this.reenviandoId.set(null);
        this.showInviteModal = true;
        this.inviteError.set(null);
        this.inviteLink.set(res.enlace);
        this.inviteCopiado.set(false);
        this.inviteSuccess.set([res.mensaje, res.avisoCorreo].filter(Boolean).join(' '));
        this.cargarInvitaciones();
      },
      error: (err: HttpErrorResponse) => {
        this.reenviandoId.set(null);
        this.avisar('error', extraerMensajeError(err, 'No se pudo reenviar la invitación'));
      },
    });
  }

  cargarMaterias(): void {
    this.materiasService.listarMaterias().subscribe({
      next: (r) => {
        this.materias.set(r);
        this.publicarEnLayout();
      },
      error: (err: HttpErrorResponse) => {
        this.materias.set([]);
        this.publicarEnLayout();
        this.avisarErrorCarga(err);
      },
    });
  }

  cargarAsignaciones(): void {
    this.materiasService.listarAsignaciones().subscribe({
      next: (r) => {
        this.asignaciones.set(r);
        this.publicarEnLayout();
      },
      error: (err: HttpErrorResponse) => {
        this.asignaciones.set([]);
        this.publicarEnLayout();
        this.avisarErrorCarga(err);
      },
    });
  }

  cargarSolicitudes(): void {
    this.solicitudesService.listarEntrantes().subscribe({
      next: (r) => {
        this.solicitudesEntrantes.set(r);
        this.publicarEnLayout();
      },
      error: (err: HttpErrorResponse) => {
        this.solicitudesEntrantes.set([]);
        this.publicarEnLayout();
        this.avisarErrorCarga(err);
      },
    });
  }

  cargarProyectos(): void {
    this.proyectosService.listarInstitucion().subscribe({
      next: (r) => {
        this.proyectos.set(r);
        this.publicarEnLayout();
      },
      error: (err: HttpErrorResponse) => {
        this.proyectos.set([]);
        this.publicarEnLayout();
        this.avisarErrorCarga(err);
      },
    });
  }

  /**
   * Carga los avisos de solo lectura para una institución. Si falla, la sección
   * queda vacía y el resto del panel sigue funcionando: es informativa.
   */
  cargarSolicitudesDirectas(institucionId: number): void {
    this.colaboracion.directasDeLaInstitucion(institucionId).subscribe({
      next: (filas) => this.solicitudesDirectas.set(filas ?? []),
      error: () => this.solicitudesDirectas.set([]),
    });
  }

  cargarInstitucion(): void {
    this.institucionesService.obtenerMia().subscribe({
      next: (r) => {
        this.institucion.set(r);
        this.institucionCargada.set(true);
        this.publicarEnLayout();
        // La bandeja informativa necesita el id de la institución.
        this.cargarSolicitudesDirectas(r.id);
        // Solo tiene sentido pedir las altas si el agente ya puede operar.
        if (r.puedeOperar) {
          this.cargarAltasPendientes();
        }
        if (!r.registroCompleto) {
          this.institucionForm.patchValue({
            nombre: r.nombre,
            paisCodigo: r.codigoPais,
            estado: r.estado,
            ciudad: r.ciudad,
            telefono: r.telefono,
            direccion: r.direccion,
          });
          this.prefijoTelefono.set(this.prefijoDe(r.codigoPais));
        }
      },
      error: (err: HttpErrorResponse) => {
        this.institucion.set(null);
        this.institucionCargada.set(true);
        this.avisarErrorCarga(err);
      },
    });
  }

  private avisarErrorCarga(err: HttpErrorResponse): void {
    this.avisar(
      'error',
      `No se pudieron cargar los datos: ${extraerMensajeError(err, 'error de conexión')}`,
    );
  }

  reintentarCarga(): void {
    this.cerrarAviso();
    this.cargarDatos();
  }

  // --- Invitar docente ---
  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }

  // --- Institución ---
  openEditarInstitucion(): void {
    const inst = this.institucion();
    this.institucionForm.patchValue({
      nombre: inst?.nombre ?? '',
      paisCodigo: inst?.codigoPais ?? '',
      estado: inst?.estado ?? '',
      ciudad: inst?.ciudad ?? '',
      telefono: inst?.telefono ?? '',
      direccion: inst?.direccion ?? '',
    });
    this.prefijoTelefono.set(this.prefijoDe(inst?.codigoPais ?? ''));
    this.institucionError.set(null);
    this.showInstitucionModal = true;
  }

  closeInstitucionModal(): void {
    this.showInstitucionModal = false;
  }

  submitInstitucion(): void {
    if (this.institucionLoading()) return;
    if (this.institucionForm.invalid) return;

    this.institucionLoading.set(true);
    this.institucionError.set(null);

    const v = this.institucionForm.value;
    const pais = PAISES.find((p) => p.codigo === (v.paisCodigo ?? ''));

    this.institucionesService
      .actualizarMia({
        nombre: v.nombre ?? '',
        pais: pais?.nombre ?? '',
        codigoPais: v.paisCodigo ?? '',
        estado: v.estado ?? '',
        ciudad: v.ciudad ?? '',
        telefono: `${this.prefijoTelefono()} ${v.telefono ?? ''}`.trim(),
        direccion: v.direccion ?? '',
      })
      .subscribe({
        next: (r) => {
          this.institucionLoading.set(false);
          this.showInstitucionModal = false;
          this.institucion.set(r);
        },
        error: (err: HttpErrorResponse) => {
          this.institucionLoading.set(false);
          this.institucionError.set(extraerMensajeError(err, 'Error al guardar la institución'));
        },
      });
  }

  // --- Logo de la institución ---

  /** Prepara la imagen (reduce y conserva transparencia) y la sube. */
  async subirLogo(evento: Event): Promise<void> {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0];
    // Se vacía el input para que elegir el mismo archivo dos veces vuelva a
    // disparar el evento.
    input.value = '';
    if (!archivo || this.logoSubiendo()) return;

    this.logoError.set(null);
    this.logoSubiendo.set(true);

    let preparado: File;
    try {
      preparado = await prepararLogo(archivo);
    } catch {
      this.logoSubiendo.set(false);
      this.logoError.set('No se pudo leer la imagen: el logo debe ser PNG, JPG o WEBP.');
      return;
    }

    this.institucionesService.subirLogo(preparado).subscribe({
      next: (r) => {
        this.logoSubiendo.set(false);
        this.institucion.set(r);
        this.publicarEnLayout();
      },
      error: (err: HttpErrorResponse) => {
        this.logoSubiendo.set(false);
        this.logoError.set(extraerMensajeError(err, 'No se pudo subir el logo'));
      },
    });
  }

  quitarLogo(): void {
    if (this.logoSubiendo()) return;
    this.logoError.set(null);
    this.logoSubiendo.set(true);
    this.institucionesService.quitarLogo().subscribe({
      next: () => {
        this.logoSubiendo.set(false);
        // El endpoint devuelve el logo quitado: se recarga la institución para
        // no quedarse con datos a medias.
        this.cargarInstitucion();
      },
      error: (err: HttpErrorResponse) => {
        this.logoSubiendo.set(false);
        this.logoError.set(extraerMensajeError(err, 'No se pudo quitar el logo'));
      },
    });
  }

  /** URL del logo lista para un `<img>` (con el host del backend en desarrollo). */
  logoUrl(): string | null {
    return urlDeArchivo(this.institucion()?.logoUrl);
  }

  // --- Altas pendientes de confirmar ---

  /**
   * Altas de mi institución que esperan confirmación: son las personas que se
   * registraron eligiendo una institución ya aprobada.
   */
  cargarAltasPendientes(): void {
    this.cargandoAltas.set(true);
    this.errorAltas.set(null);
    this.agentes.listarAltasPendientes().subscribe({
      next: (altas) => {
        this.altasPendientes.set(altas);
        this.cargandoAltas.set(false);
        this.publicarEnLayout();
      },
      error: (err: HttpErrorResponse) => {
        this.altasPendientes.set([]);
        this.cargandoAltas.set(false);
        this.errorAltas.set(extraerMensajeError(err, 'No se pudieron cargar las altas pendientes'));
        this.publicarEnLayout();
      },
    });
  }

  confirmarAlta(alta: AltaPendiente): void {
    if (this.altaEnProceso() !== null) return;
    this.altaEnProceso.set(alta.id);
    this.avisoAltas.set(null);
    this.errorAltas.set(null);
    this.agentes.confirmarAlta(alta.id).subscribe({
      next: (r) => {
        this.altaEnProceso.set(null);
        this.avisoAltas.set(r.mensaje);
        this.cargarAltasPendientes();
      },
      error: (err: HttpErrorResponse) => {
        this.altaEnProceso.set(null);
        this.errorAltas.set(extraerMensajeError(err, 'No se pudo confirmar el alta'));
      },
    });
  }

  /** Rechazar el alta pide motivo antes de enviar nada (es opcional). */
  pedirRechazo(alta: AltaPendiente): void {
    this.motivoRechazo.set('');
    this.avisoAltas.set(null);
    this.errorAltas.set(null);
    this.altaARechazar.set(alta);
  }

  cancelarRechazo(): void {
    this.altaARechazar.set(null);
    this.motivoRechazo.set('');
  }

  confirmarRechazo(): void {
    const alta = this.altaARechazar();
    if (!alta || this.altaEnProceso() !== null) return;

    this.altaEnProceso.set(alta.id);
    this.errorAltas.set(null);
    this.agentes.rechazarAlta(alta.id, this.motivoRechazo().trim()).subscribe({
      next: (r) => {
        this.altaEnProceso.set(null);
        this.altaARechazar.set(null);
        this.motivoRechazo.set('');
        this.avisoAltas.set(r.mensaje);
        this.cargarAltasPendientes();
      },
      error: (err: HttpErrorResponse) => {
        this.altaEnProceso.set(null);
        this.errorAltas.set(extraerMensajeError(err, 'No se pudo rechazar el alta'));
      },
    });
  }

  institucionCompleta(): boolean {
    return this.institucion()?.registroCompleto === true;
  }

  paisUsuario(): { codigo: string; nombre: string } | null {
    const codigo = this.institucion()?.codigoPais;
    if (!codigo) return null;
    const pais = PAISES.find((p) => p.codigo === codigo);
    return pais ? { codigo: pais.codigo, nombre: pais.nombre } : null;
  }

  flagUrl(codigo: string): string {
    return `https://flagcdn.com/w40/${codigo.toLowerCase()}.png`;
  }

  // --- Doble revisión ---

  /** La institución del agente frente a la solicitud. */
  esInstitucionOrigen(s: SolicitudEntrante): boolean {
    return s.asignacionOrigen.docenteInstitucion.institucion.id === this.institucion()?.id;
  }

  esInstitucionDestino(s: SolicitudEntrante): boolean {
    return s.institucionDestino.id === this.institucion()?.id;
  }

  /**
   * Etapa que le toca al agente: origen (1.ª) si la solicitud está pendiente,
   * destino (2.ª) si el origen ya la aprobó.
   */
  etapaRevision(s: SolicitudEntrante): 'ORIGEN' | 'DESTINO' | null {
    if (this.esInstitucionOrigen(s) && s.estado === 'PENDIENTE') {
      return 'ORIGEN';
    }
    if (this.esInstitucionDestino(s) && s.estado === 'APROBADA_POR_ORIGEN') {
      return 'DESTINO';
    }
    return null;
  }

  puedeRevisar(s: SolicitudEntrante): boolean {
    return this.etapaRevision(s) !== null;
  }

  etapaSolicitudARevisar(): 'ORIGEN' | 'DESTINO' | null {
    return this.solicitudARevisar ? this.etapaRevision(this.solicitudARevisar) : null;
  }

  pendientesEntrantes(): number {
    return this.solicitudesEntrantes().filter((s) => this.puedeRevisar(s)).length;
  }

  // --- Agrupación de solicitudes y proyectos por estado ---
  solicitudesPendientes(): SolicitudEntrante[] {
    return this.solicitudesEntrantes().filter(
      (s) => ['PENDIENTE', 'APROBADA_POR_ORIGEN'].includes(s.estado) && this.coincideSolicitud(s),
    );
  }

  solicitudesAceptadas(): SolicitudEntrante[] {
    return this.solicitudesEntrantes().filter(
      (s) => s.estado === 'APROBADA' && this.coincideSolicitud(s),
    );
  }

  solicitudesRechazadas(): SolicitudEntrante[] {
    return this.solicitudesEntrantes().filter(
      (s) => (s.estado === 'RECHAZADA' || s.estado === 'CADUCADA') && this.coincideSolicitud(s),
    );
  }

  proyectosActivos(): Proyecto[] {
    return this.proyectos().filter(
      (p) => ['EN_PLANIFICACION', 'EN_CURSO'].includes(p.estado) && this.coincideProyecto(p),
    );
  }

  proyectosFinalizados(): Proyecto[] {
    return this.proyectos().filter((p) => p.estado === 'FINALIZADO' && this.coincideProyecto(p));
  }

  proyectosCancelados(): Proyecto[] {
    return this.proyectos().filter((p) => p.estado === 'CANCELADO' && this.coincideProyecto(p));
  }

  onPaisChange(): void {
    const codigo = this.institucionForm.get('paisCodigo')?.value;
    this.prefijoTelefono.set(this.prefijoDe(codigo ?? ''));
  }

  prefijoDe(codigo: string): string {
    return PAISES.find((p) => p.codigo === codigo)?.prefijo ?? '';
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

  irAPanelDocente(): void {
    void this.router.navigate(['/panel/docente']);
  }

  openPerfilDocente(): void {
    this.showPerfilDocenteModal = true;
    this.perfilDocenteError.set(null);
    this.perfilDocenteSuccess.set(null);
    this.perfilDocenteForm.reset({
      gradoAcademico: '',
      especialidad: '',
      numeroEmpleado: '',
      materiaId: null,
      periodoEscolar: PERIODOS_ESCOLARES[PERIODOS_ESCOLARES.length - 1],
    });
  }

  closePerfilDocente(): void {
    this.showPerfilDocenteModal = false;
  }

  guardarPerfilDocente(): void {
    if (this.perfilDocenteLoading() || this.perfilDocenteForm.invalid) return;
    const valor = this.perfilDocenteForm.getRawValue();
    if (!valor.materiaId) return;
    this.perfilDocenteLoading.set(true);
    this.perfilDocenteError.set(null);
    this.agentes
      .activarPerfilDocente({
        gradoAcademico: valor.gradoAcademico ?? '',
        especialidad: valor.especialidad ?? '',
        numeroEmpleado: valor.numeroEmpleado ?? '',
        materiaId: valor.materiaId,
        periodoEscolar: valor.periodoEscolar ?? '',
      })
      .subscribe({
        next: (res) => {
          this.perfilDocenteLoading.set(false);
          this.auth.actualizarUsuario({
            roles: ['AGENTE', 'DOCENTE'],
            tieneAgente: true,
            tieneDocente: true,
          });
          this.usuario = this.auth.currentUser();
          this.showPerfilDocenteModal = false;
          this.avisar('ok', res.mensaje);
          this.cargarDocentes();
          this.cargarMaterias();
        },
        error: (err: HttpErrorResponse) => {
          this.perfilDocenteLoading.set(false);
          this.perfilDocenteError.set(
            extraerMensajeError(err, 'No se pudo activar el perfil docente'),
          );
        },
      });
  }

  openInvite(): void {
    this.showInviteModal = true;
    this.inviteError.set(null);
    this.inviteSuccess.set(null);
    this.inviteLink.set(null);
    this.inviteCopiado.set(false);
    this.inviteForm.reset();
  }

  closeInvite(): void {
    this.showInviteModal = false;
    this.inviteLink.set(null);
    this.inviteCopiado.set(false);
  }

  copiarInvitacion(): void {
    const enlace = this.inviteLink();
    if (!enlace) return;
    navigator.clipboard
      .writeText(enlace)
      .then(() => this.inviteCopiado.set(true))
      .catch(() => this.inviteError.set('Selecciona el enlace y cópialo manualmente.'));
  }

  submitInvite(): void {
    if (this.inviteLoading()) return;
    if (this.inviteForm.invalid) return;

    this.inviteLoading.set(true);
    this.inviteError.set(null);
    this.inviteSuccess.set(null);
    this.inviteCopiado.set(false);

    this.agentes.invitarDocente(this.inviteForm.value as InviteDocenteDto).subscribe({
      next: (res) => {
        this.inviteLoading.set(false);
        this.inviteLink.set(res.enlace);
        this.inviteSuccess.set([res.mensaje, res.avisoCorreo].filter(Boolean).join(' '));
        this.inviteForm.reset();
        this.cargarDocentes();
        this.cargarInvitaciones();
      },
      error: (err: HttpErrorResponse) => {
        this.inviteLoading.set(false);
        this.inviteError.set(extraerMensajeError(err, 'Error al invitar docente'));
      },
    });
  }

  // --- Estado y eliminación de docentes ---
  cambiarEstadoDocente(d: DocenteInstitucion): void {
    this.materiasService.cambiarEstadoDocente(d.id, !d.activo).subscribe({
      next: () => this.cargarDocentes(),
      error: (err: HttpErrorResponse) =>
        this.avisar('error', extraerMensajeError(err, 'Error al cambiar el estado del docente')),
    });
  }

  eliminarDocente(d: DocenteInstitucion): void {
    this.confirmarAccion(
      'Eliminar docente',
      `¿Eliminar al docente "${this.nombreDocente(d)}"?`,
      () =>
        this.materiasService.eliminarDocente(d.id).subscribe({
          next: () => this.cargarDocentes(),
          error: (err: HttpErrorResponse) =>
            this.avisar('error', extraerMensajeError(err, 'Error al eliminar el docente')),
        }),
    );
  }

  // --- Historial de docentes (archivero digital) ---
  abrirHistorial(d: DocenteInstitucion): void {
    this.historialDocenteActual = d;
    this.historial.set(null);
    this.historialError.set(null);
    this.showHistorialModal = true;
    this.historialLoading.set(true);

    this.agentes.historialDocente(d.id).subscribe({
      next: (r) => {
        this.historial.set(r);
        this.historialLoading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.historial.set(null);
        this.historialLoading.set(false);
        this.historialError.set(extraerMensajeError(err, 'No se pudo cargar el historial'));
      },
    });
  }

  cerrarHistorial(): void {
    this.showHistorialModal = false;
    this.historialDocenteActual = null;
    this.historial.set(null);
  }

  /** Cómo le fue en una clase: los resultados de las evaluaciones. */
  resultadoClase(c: HistorialClase): string {
    if (!c.evaluaciones.length) return 'Sin evaluación';
    return c.evaluaciones.map((e) => e.resultado).join(' · ');
  }

  // --- Materias ---
  openNuevaMateria(): void {
    this.editandoMateria = null;
    this.materiaForm.reset();
    this.materiaError.set(null);
    this.showMateriaModal = true;
  }

  openEditarMateria(m: Materia): void {
    this.editandoMateria = m;
    this.materiaForm.patchValue({
      clave: m.clave,
      nombre: m.nombre,
      programaEducativo: m.programaEducativo,
      descripcion: m.descripcion,
    });
    this.materiaError.set(null);
    this.showMateriaModal = true;
  }

  closeMateriaModal(): void {
    this.showMateriaModal = false;
  }

  submitMateria(): void {
    if (this.materiaLoading()) return;
    if (this.materiaForm.invalid) return;

    this.materiaLoading.set(true);
    this.materiaError.set(null);

    const data = this.materiaForm.value as {
      clave: string;
      nombre: string;
      programaEducativo: string;
      descripcion: string;
    };

    const req = this.editandoMateria
      ? this.materiasService.actualizarMateria(this.editandoMateria.id, data)
      : this.materiasService.crearMateria(data);

    req.subscribe({
      next: () => {
        this.materiaLoading.set(false);
        this.showMateriaModal = false;
        this.materiaForm.reset();
        this.cargarMaterias();
      },
      error: (err: HttpErrorResponse) => {
        this.materiaLoading.set(false);
        this.materiaError.set(extraerMensajeError(err, 'Error al guardar la materia'));
      },
    });
  }

  eliminarMateria(m: Materia): void {
    this.confirmarAccion('Eliminar materia', `¿Eliminar la materia "${m.nombre}"?`, () =>
      this.materiasService.eliminarMateria(m.id).subscribe({
        next: () => this.cargarMaterias(),
        error: (err: HttpErrorResponse) =>
          this.avisar('error', extraerMensajeError(err, 'Error al eliminar la materia')),
      }),
    );
  }

  // --- Asignar docente ---
  openAsignar(m: Materia): void {
    this.materiaAsignar = m;
    this.asignarForm.reset({ docenteInstitucionId: null, periodoEscolar: '' });
    this.asignarError.set(null);
    this.showAsignarModal = true;
  }

  closeAsignarModal(): void {
    this.showAsignarModal = false;
  }

  submitAsignar(): void {
    if (this.asignarLoading()) return;
    if (this.asignarForm.invalid || !this.materiaAsignar) return;

    this.asignarLoading.set(true);
    this.asignarError.set(null);

    const { docenteInstitucionId, periodoEscolar } = this.asignarForm.value;
    if (docenteInstitucionId == null || !periodoEscolar) return;

    this.materiasService
      .asignarDocente({
        docenteInstitucionId,
        materiaId: this.materiaAsignar.id,
        periodoEscolar,
      })
      .subscribe({
        next: () => {
          this.asignarLoading.set(false);
          this.showAsignarModal = false;
          this.cargarAsignaciones();
        },
        error: (err: HttpErrorResponse) => {
          this.asignarLoading.set(false);
          this.asignarError.set(extraerMensajeError(err, 'Error al asignar docente'));
        },
      });
  }

  quitarAsignacion(a: Asignacion): void {
    this.confirmarAccion('Quitar asignación', '¿Quitar esta asignación?', () =>
      this.materiasService.quitarAsignacion(a.id).subscribe({
        next: () => this.cargarAsignaciones(),
        error: (err: HttpErrorResponse) =>
          this.avisar('error', extraerMensajeError(err, 'Error al quitar la asignación')),
      }),
    );
  }

  // --- Revisión de solicitudes (Semana 4) ---
  openRevision(s: SolicitudEntrante): void {
    this.solicitudARevisar = s;
    this.revisionForm.reset({
      decision: 'APROBADA',
      comentario: '',
      asignacionDestinoId: null,
    });
    this.revisionError.set(null);
    this.showRevisionModal = true;
  }

  closeRevision(): void {
    this.showRevisionModal = false;
  }

  submitRevision(): void {
    if (this.revisionLoading() || !this.solicitudARevisar) return;

    const { decision, comentario, asignacionDestinoId } = this.revisionForm.value;

    // El docente de destino solo se elige en la 2.ª revisión al aprobar.
    const esDestino = this.etapaRevision(this.solicitudARevisar) === 'DESTINO';
    const aprueba = decision === 'APROBADA';

    if (esDestino && aprueba && asignacionDestinoId == null) {
      this.revisionError.set('Selecciona el docente que impartirá la clase espejo');
      return;
    }

    // El backend lo exige: se avisa aquí para no gastar un viaje al servidor.
    if (decision === 'RECHAZADA' && !(comentario ?? '').trim()) {
      this.revisionError.set('Indica el motivo del rechazo en el comentario');
      return;
    }

    this.revisionLoading.set(true);
    this.revisionError.set(null);

    this.solicitudesService
      .revisar(this.solicitudARevisar.id, {
        decision: decision ?? 'APROBADA',
        comentario: comentario ?? '',
        ...(esDestino && aprueba ? { asignacionDestinoId: asignacionDestinoId! } : {}),
      } as RevisarSolicitudDto)
      .subscribe({
        next: () => {
          this.revisionLoading.set(false);
          this.showRevisionModal = false;
          this.cargarSolicitudes();
          this.cargarProyectos();
        },
        error: (err: HttpErrorResponse) => {
          this.revisionLoading.set(false);
          this.revisionError.set(extraerMensajeError(err, 'Error al revisar la solicitud'));
        },
      });
  }

  // --- Helpers ---
  nombreDocente(di: DocenteInstitucion): string {
    const u = di.docente?.usuario;
    return u ? `${u.nombres} ${u.apellidoPaterno} ${u.apellidoMaterno}` : 'Docente';
  }

  asignacionesDeMateria(materiaId: number): Asignacion[] {
    return this.asignaciones().filter((a) => a.materia.id === materiaId);
  }

  nombreDocenteEntrante(s: SolicitudEntrante): string {
    const u = s.asignacionOrigen?.docenteInstitucion?.docente?.usuario;
    return u ? `${u.nombres} ${u.apellidoPaterno} ${u.apellidoMaterno}` : 'Docente';
  }

  estadoLabelSolicitud(s: SolicitudEntrante): string {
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

  /** Día de calendario tal como lo guarda el backend (sin desfase de zona). */
  formatearFecha(fecha: string): string {
    return fechaTexto(fecha);
  }

  /** Etiqueta del estado de una clase espejo (catálogo compartido). */
  readonly estadoProyectoLabel = etiquetaEstadoProyecto;
}
