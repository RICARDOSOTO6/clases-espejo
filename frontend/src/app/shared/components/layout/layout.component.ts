import {
  Component,
  DestroyRef,
  EventEmitter,
  HostListener,
  Input,
  OnInit,
  Output,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';
import { IdentidadCaceService } from '../../../core/services/identidad-cace.service';
import { UiStateService } from '../../../core/services/ui-state.service';
import { Perfil } from '../../../core/models/auth.models';
import { extraerMensajeError } from '../../../core/utils/http-error.util';
import { urlDeArchivo } from '../../../core/utils/url-archivo.util';
import { prepararFotoPerfil } from '../../../core/utils/imagen.util';
import {
  GUIA_AGENTE,
  GUIA_CACE,
  GUIA_DOCENTE,
  GUIA_SECRETARIA,
  GuiaSeccion,
  PasoGuia,
  buscarGuia,
  guiaProyecto,
} from '../../../core/constants/guia';
import { PreguntaAyuda, preguntasDeAyuda } from '../../../core/constants/ayuda-pantalla';
import { GuiaComponent } from '../guia/guia.component';
import { ModalComponent } from '../modal/modal.component';
import { AnuncioBandaComponent } from '../anuncio-banda/anuncio-banda.component';
import { MateriasPanelComponent } from '../materias-panel/materias-panel.component';
import { LogoCaceComponent } from '../logo-cace/logo-cace.component';
/**
 * Iconos del esqueleto (trazo, misma familia Lucide que ya usa la aplicación).
 * Cada entrada es la lista de `d` que se pintan dentro del mismo `<svg>`.
 */
const ICONOS: Record<string, string[]> = {
  inicio: ['m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', 'M9 22V12h6v10'],
  clases: [
    'M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z',
    'M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z',
  ],
  solicitudes: [
    'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2',
    'M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z',
    'M12 11h4',
    'M12 16h4',
    'M8 11h.01',
    'M8 16h.01',
  ],
  comunidad: [
    'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
    'M2 12h20',
    'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z',
  ],
  personalizar: [
    'M21 4h-7',
    'M10 4H3',
    'M21 12h-9',
    'M8 12H3',
    'M21 20h-5',
    'M12 20H3',
    'M14 2v4',
    'M8 10v4',
    'M16 18v4',
  ],
  premio: [
    'M6 9H4.5a2.5 2.5 0 0 1 0-5H6',
    'M18 9h1.5a2.5 2.5 0 0 0 0-5H18',
    'M4 22h16',
    'M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22',
    'M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22',
    'M18 2H6v7a6 6 0 0 0 12 0V2z',
  ],
  // Medalla del certificado (la misma familia Lucide que el resto).
  certificado: ['M18 8a6 6 0 1 1-12 0 6 6 0 0 1 12 0', 'M15.477 12.89 17 22l-5-3-5 3 1.523-9.11'],
  // Megáfono: el tablón de anuncios de la CACE (fase 3).
  anuncios: ['m3 11 18-5v12L3 14v-3z', 'M11.6 16.8a3 3 0 1 1-5.8-1.6'],
  institucion: [
    'M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18z',
    'M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2',
    'M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2',
    'M10 6h4',
    'M10 10h4',
    'M10 14h4',
    'M10 18h4',
  ],
  docentes: [
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
    'M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    'M22 21v-2a4 4 0 0 0-3-3.87',
    'M16 3.13a4 4 0 0 1 0 7.75',
  ],
  materias: [
    'M4 19.5A2.5 2.5 0 0 1 6.5 17H20',
    'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z',
  ],
  perfil: ['M19 21a7 7 0 0 0-14 0', 'M12 3a5 5 0 1 1 0 10 5 5 0 0 1 0-10z'],
  ayuda: [
    'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
    'M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3',
    'M12 17h.01',
  ],
  salir: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'm16 17 5-5-5-5', 'M21 12H9'],
  campana: ['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a1.94 1.94 0 0 0 3.4 0'],
  mensajes: [
    'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z',
  ],
  buscar: ['M11 3a8 8 0 1 1 0 16 8 8 0 0 1 0-16z', 'm21 21-4.35-4.35'],
  calendario: [
    'M8 2v4',
    'M16 2v4',
    'M3 10h18',
    'M21 6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z',
  ],
  cerrar: ['M18 6 6 18', 'm6 6 12 12'],
};

/**
 * Roles que usan este esqueleto. La presidencia y la secretaría de la CACE
 * comparten la misma pantalla, así que comparten también su menú.
 */
type RolLayout =
  | 'DOCENTE'
  | 'DOCENTE_SOLITARIO'
  | 'AGENTE'
  | 'SECRETARIA_INSTITUCION'
  | 'PRESIDENTE_CACE'
  | 'SECRETARIA_CACE';

/** Un elemento del menú lateral. */
interface ItemNav {
  id: string;
  etiqueta: string;
  icono: string;
  /** Ruta a la que navega (para el inicio). */
  ruta?: string;
  /** Ancla de la sección de la pantalla a la que baja. */
  ancla?: string;
  /** Acción especial que no es navegar ni bajar: calendario, perfil o ayuda. */
  accion?: 'calendario' | 'perfil' | 'ayuda';
  /** Clave del contador que se muestra a la derecha. */
  contador?: string;
  /**
   * Capacidades con las que se enseña esta entrada: basta tener **una**. Sin
   * lista cargada no se esconde nada (el servidor sigue mandando), pero en
   * cuanto llegan las capacidades del usuario, el menú de la CACE deja de
   * ofrecer lo que su rol no puede hacer.
   */
  capacidades?: string[];
}

/** Panel desplegable abierto en la barra superior. */
type PanelAbierto = 'notificaciones' | 'mensajes' | 'usuario' | null;

/**
 * Esqueleto compartido de la aplicación: barra superior, menú lateral y el
 * contenido de cada pantalla proyectado con `<ng-content>`.
 */
@Component({
  selector: 'app-layout',
  // `AnuncioBandaComponent` se incluye **una sola vez aquí**, en el inicio de
  // todos los paneles: el componente decide por su cuenta si se ve (solo en el
  // inicio y solo con un anuncio de prioridad ALTA vigente).
  imports: [
    RouterLink,
    ModalComponent,
    GuiaComponent,
    AnuncioBandaComponent,
    MateriasPanelComponent,
    LogoCaceComponent,
  ],
  templateUrl: './layout.component.html',
})
export class LayoutComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  readonly ui = inject(UiStateService);

  /**
   * Identidad de la CACE: de aquí sale el logo de la barra superior, que es el
   * que configura la presidencia (con el logo del proyecto como respaldo).
   */
  private readonly identidad = inject(IdentidadCaceService);
  readonly logo = this.identidad.logo;
  readonly logoPersonalizado = this.identidad.logoPersonalizado;

  /** Nombre completo del usuario mostrado en la barra superior. */
  @Input() userName = '';
  /** Rol del usuario: condiciona el menú lateral y los recorridos de la ayuda. */
  @Input() rol: RolLayout = 'DOCENTE';
  /** URL opcional de la bandera del país del usuario. */
  @Input() flagUrl: string | null = null;
  /** Texto alternativo de la bandera. */
  @Input() flagAlt = '';
  /** Ruta del panel, usada por el logo y por el elemento "Inicio". */
  @Input() homeRoute = '/panel';

  /**
   * Oculta la banda compartida cuando la pantalla la coloca dentro de su propio
   * contenido (el panel de la CACE la pone debajo de su cabecera).
   */
  @Input() sinBanda = false;

  /**
   * Capacidades del usuario, tal como las devuelve `/cace/capacidades`. Es lo
   * que permite que el menú de la CACE no ofrezca lo que el rol no puede hacer
   * (la secretaría no aprueba instituciones ni firma certificados). Va en una
   * señal porque el menú es un `computed` y tiene que reaccionar a que la lista
   * llegue después.
   */
  private readonly capacidadesSenal = signal<string[] | null>(null);

  @Input() set capacidades(valor: string[] | null) {
    this.capacidadesSenal.set(valor);
  }

  /** Se emite cuando el usuario pulsa "Cerrar sesión". */
  @Output() logout = new EventEmitter<void>();

  /** Estado del cajón lateral en pantallas pequeñas. */
  readonly sidebarOpen = signal(false);
  /** Desplegable abierto de la barra superior. */
  readonly panelAbierto = signal<PanelAbierto>(null);
  /** Último elemento del menú pulsado, para marcarlo como activo. */
  readonly seccionActiva = signal(this.seccionDeUrl(this.router.url));

  readonly perfilAbierto = signal(false);

  readonly ayudaAbierta = signal(false);
  /** Guía interactiva: `true` mientras hay un recorrido en pantalla. */
  readonly guiaActiva = signal(false);
  /** Apartado cuyo recorrido se está mostrando. */
  private readonly guiaPedida = signal<string | null>(null);

  /**
   * La clase espejo es una ruta propia, así que el esqueleto se crea de nuevo al
   * entrar: basta con mirar la URL actual una vez.
   */
  private readonly esDetalleDeProyecto = this.router.url.startsWith('/proyectos/');

  constructor() {
    // La sección no solo cambia cuando se pulsa el menú: también al recargar la
    // página, al abrir un enlace con ancla o al usar atrás/adelante. Sin esto, la
    // ayuda ofrecía el recorrido de «Inicio» estando en otra sección.
    this.router.events
      .pipe(
        filter((evento): evento is NavigationEnd => evento instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((evento) => {
        if (this.esDetalleDeProyecto) return;
        this.seccionActiva.set(this.seccionDeUrl(evento.urlAfterRedirects));
        this.cambiarRecorrido(this.seccionActiva());
        this.recogerGuiaPendiente();
      });
  }

  ngOnInit(): void {
    // Si la guía se pidió desde otra sección, el esqueleto nuevo la recoge aquí.
    this.recogerGuiaPendiente();
  }

  /** Arranca la guía que otra pantalla dejó pendiente, si hay alguna. */
  private recogerGuiaPendiente(): void {
    const pendiente = this.ui.guiaPendiente();
    if (!pendiente) return;
    this.ui.guiaPendiente.set(null);
    this.guiaPedida.set(pendiente);
    // La sección nueva (por ejemplo Certificado) tarda un instante en pintarse;
    // si la guía arranca antes, su primer paso no encuentra el elemento.
    setTimeout(() => this.guiaActiva.set(true), 350);
  }

  /**
   * Sección del panel que corresponde a una URL: la ruta (`/panel/personalizacion`,
   * `/panel/certificado`) o el ancla (`/panel#miembros`). Si no hay ninguna, Inicio.
   */
  private seccionDeUrl(url: string): string {
    const arbol = this.router.parseUrl(url);
    const segmentos = arbol.root.children['primary']?.segments ?? [];
    const ruta = `/${segmentos.map((segmento) => segmento.path).join('/')}`;
    const ultimo = segmentos[segmentos.length - 1]?.path ?? '';

    // Pantallas propias que no viven dentro de `/panel`.
    if (ruta.startsWith('/buscar-par')) return 'buscar-par';
    if (ruta === '/solicitudes') return 'solicitudes-colaboracion';
    if (ruta === '/clases/nueva') return 'nueva';
    if (ruta === '/anuncios') return 'anuncios';

    // Secciones propias de la CACE.
    if (ruta === '/panel/cace/anuncios') return 'anuncios';
    if (ruta === '/panel/cace/convocatorias') return 'convocatorias';
    if (ruta === '/panel/personalizacion' || ruta === '/panel/cace/personalizacion') {
      return 'personalizacion';
    }
    if (ruta === '/panel/certificado' || ruta === '/panel/cace/certificado') {
      return 'certificado';
    }
    if (ruta === '/cace/personalizacion') return 'personalizacion';
    if (ruta === '/cace/certificado') return 'certificado';

    // Los apartados del panel se marcan con el ancla (`#miembros`, `#docentes`).
    return arbol.fragment || (ultimo === 'nueva' ? 'nueva' : 'inicio');
  }

  /** Apartado en el que está el usuario (la clase espejo cuenta como apartado). */
  readonly apartadoActual = computed(() =>
    this.esDetalleDeProyecto ? 'proyecto' : this.seccionActiva(),
  );

  /** Recorridos que existen en esta pantalla. */
  readonly guiasDisponibles = computed<GuiaSeccion[]>(() => {
    if (this.esDetalleDeProyecto) {
      // La clase espejo solo la abren docentes y agentes.
      return [guiaProyecto(this.rol === 'AGENTE' ? 'AGENTE' : 'DOCENTE')];
    }
    if (this.esCace) {
      // Solo se ofrecen los recorridos de las secciones que este rol ve en el
      // menú: la secretaría no tiene «Miembros» ni «Certificado».
      const visibles = new Set(this.items().map((item) => item.id));
      return GUIA_CACE.filter((guia) => guia.id === 'completo' || visibles.has(guia.id));
    }
    if (this.rol === 'SECRETARIA_INSTITUCION') return GUIA_SECRETARIA;
    return this.rol === 'AGENTE' ? GUIA_AGENTE : GUIA_DOCENTE;
  });

  /** Recorrido del apartado actual: el que ofrece el botón de la ayuda. */
  readonly guiaDelApartado = computed<GuiaSeccion>(() => {
    const guias = this.guiasDisponibles();
    const especifica = buscarGuia(guias, this.apartadoActual());
    return especifica ?? this.guiaGenerica(this.apartadoActual());
  });

  /**
   * Ninguna pantalla se queda sin ayuda. Si el apartado todavía no tiene un
   * recorrido propio, se explica dónde está y se señalan los controles comunes
   * del esqueleto; así el botón nunca abre una guía de otra sección.
   */
  private guiaGenerica(apartado: string): GuiaSeccion {
    const titulo = this.etiquetaDeApartado(apartado);

    return {
      id: apartado,
      titulo,
      resumen: 'Una explicación rápida de esta pantalla y de los controles que tienes a mano.',
      pasos: [
        {
          titulo: `Estás en ${titulo}`,
          texto:
            'Esta pantalla todavía no tiene un recorrido detallado. Te explico los controles comunes para que puedas orientarte sin salir de aquí.',
        },
        {
          selector: '.navbar-search',
          titulo: 'Busca dentro de esta pantalla',
          texto:
            'El buscador de la barra superior filtra la lista o la tabla que estés viendo. No cambia de pantalla.',
        },
        {
          selector: '.navbar-icon[aria-label^="Notificaciones"]',
          titulo: 'Lo que está pendiente',
          texto:
            'La campana reúne los avisos de esta pantalla. Si hay algo esperando por ti, aparecerá aquí.',
        },
        {
          selector: '.sidebar',
          titulo: 'El menú lateral',
          texto:
            'Desde el menú puedes cambiar de apartado. Los elementos que ves dependen de tu rol y de los permisos de tu cuenta.',
        },
        {
          titulo: 'Sigue explorando',
          texto:
            'Puedes cerrar esta ayuda con Esc y volver a abrirla cuando quieras. Si una sección tiene recorrido propio, aparecerá en la lista de la ventana de ayuda.',
        },
      ],
    };
  }

  /** Nombre legible para la ayuda cuando la pantalla no tiene entrada de menú. */
  private etiquetaDeApartado(apartado: string): string {
    const item = this.items().find((entrada) => entrada.id === apartado);
    if (item) return item.etiqueta;

    switch (apartado) {
      case 'anuncios':
        return 'Anuncios';
      case 'convocatorias':
        return 'Convocatorias';
      case 'nueva':
        return 'Nueva clase';
      case 'perfil':
        return 'Mi perfil';
      case 'solicitudes-colaboracion':
        return 'Solicitudes';
      default:
        return 'Esta pantalla';
    }
  }

  /** Recorrido que se está mostrando (el pedido o, si no, el del apartado). */
  readonly guiaEnCurso = computed<GuiaSeccion>(
    () => buscarGuia(this.guiasDisponibles(), this.guiaPedida()) ?? this.guiaDelApartado(),
  );

  /** Los demás recorridos de esta pantalla, para la lista de la ventana de ayuda. */
  readonly otrosRecorridos = computed<GuiaSeccion[]>(() =>
    this.guiasDisponibles().filter((guia) => guia.id !== this.guiaDelApartado().id),
  );

  readonly pasosGuia = computed<PasoGuia[]>(() => this.guiaEnCurso().pasos);
  /** Preguntas frecuentes de la pantalla actual, filtradas por rol. */
  readonly preguntasAyuda = computed(() => preguntasDeAyuda(this.apartadoActual(), this.rol));

  /** Ejecuta el acceso directo de una respuesta de ayuda. */
  responderPregunta(pregunta: PreguntaAyuda): void {
    const accion = pregunta.accion;
    if (!accion) return;

    this.cerrarAyuda();
    if (accion.guia === 'actual') {
      this.iniciarGuia();
      return;
    }
    if (accion.guia) {
      this.iniciarGuia(accion.guia);
      return;
    }
    if (accion.ruta) {
      void this.router.navigateByUrl(accion.ruta);
    }
  }
  readonly perfil = signal<Perfil | null>(null);
  readonly cargandoPerfil = signal(false);
  readonly errorPerfil = signal<string | null>(null);
  /** Afiliaciones activas del docente, para el perfil y la salida de institución. */
  readonly afiliacionesPerfil = computed(
    () => this.perfil()?.docente?.instituciones.filter((fila) => fila.activo) ?? [],
  );
  readonly puedeSalirDeAfiliacion = computed(() => this.afiliacionesPerfil().length > 1);
  readonly esMiembroDeLaComunidad = computed(() =>
    this.afiliacionesPerfil().some((fila) => fila.institucion.tipo === 'COMUNIDAD'),
  );
  readonly saliendoAfiliacion = signal<number | null>(null);
  readonly uniendoseComunidad = signal(false);
  readonly avisoAfiliacion = signal<string | null>(null);
  readonly errorAfiliacion = signal<string | null>(null);
  /** Cambio de correo desde «Mi perfil» (Fase 1). */
  readonly correoNuevo = signal('');
  readonly cambiandoCorreo = signal(false);
  readonly avisoCorreo = signal<string | null>(null);
  readonly errorCorreo = signal<string | null>(null);

  /**
   * La presidencia y la secretaría de la CACE usan la misma pantalla, así que
   * comparten menú, textos de ayuda y recorridos de la guía.
   */
  get esCace(): boolean {
    return this.rol === 'PRESIDENTE_CACE' || this.rol === 'SECRETARIA_CACE';
  }

  /** Elementos del menú lateral según el rol. */
  readonly items = computed<ItemNav[]>(() => {
    if (this.esCace) {
      const items: ItemNav[] = [
        { id: 'inicio', etiqueta: 'Inicio', icono: 'inicio', ruta: this.homeRoute },
        // Aprobar instituciones es de la presidencia: la secretaría no lo ve, y
        // así deja de abrir una sección que le respondía 403.
        {
          id: 'instituciones',
          etiqueta: 'Instituciones',
          icono: 'institucion',
          ancla: 'instituciones',
          contador: 'instituciones',
          capacidades: ['aprobarInstituciones'],
        },
        // Las secretarías: solo la presidencia reparte los cargos de la CACE.
        {
          id: 'miembros',
          etiqueta: 'Miembros',
          icono: 'docentes',
          ancla: 'miembros',
          capacidades: ['gestionarMiembrosCace'],
        },
        // El borrado con autorización: la secretaría pide, la presidencia
        // aprueba. Los dos ven la sección, cada uno con lo suyo.
        {
          id: 'solicitudes',
          etiqueta: 'Solicitudes de borrado',
          icono: 'solicitudes',
          ancla: 'solicitudes',
          contador: 'solicitudesBorrado',
          capacidades: ['solicitarBorradoInstitucion', 'resolverSolicitudesBorrado'],
        },
        // Las tres secciones de la identidad de la CACE (fase 3), en el orden en
        // que aparecen en la pantalla: primero la imagen, después la comunidad y
        // al final los premios.
        {
          id: 'personalizacion',
          etiqueta: 'Personalización',
          icono: 'personalizar',
          ruta: '/panel/personalizacion',
          capacidades: ['personalizarCace'],
        },
        {
          id: 'comunidad',
          etiqueta: 'Comunidad',
          icono: 'comunidad',
          ancla: 'comunidad',
          capacidades: ['personalizarCace'],
        },
        {
          id: 'premios',
          etiqueta: 'Premios',
          icono: 'premio',
          ancla: 'premios',
          contador: 'premios',
          capacidades: ['publicarPremios'],
        },
        // La plantilla del certificado (fase 4). Va después de los premios
        // porque es lo último de la pantalla y lo que menos se toca.
        {
          id: 'certificado',
          etiqueta: 'Certificado',
          icono: 'certificado',
          ruta: '/panel/certificado',
          capacidades: ['disenarCertificados', 'firmarCertificados'],
        },
        // El tablón de anuncios (fase 3): página propia del panel de la CACE.
        {
          id: 'anuncios',
          etiqueta: 'Anuncios',
          icono: 'anuncios',
          ruta: '/panel/cace/anuncios',
          capacidades: ['publicarAnuncios'],
        },
        // El perfil y la ayuda van aquí, y no en el bloque de cuenta, porque el
        // menú de la CACE es corto: así queda todo a la vista.
        { id: 'perfil', etiqueta: 'Mi perfil', icono: 'perfil', accion: 'perfil' },
        { id: 'ayuda', etiqueta: 'Ayuda', icono: 'ayuda', accion: 'ayuda' },
      ];

      return items.filter((item) => this.puedeVer(item));
    }

    if (this.rol === 'SECRETARIA_INSTITUCION') {
      return [
        { id: 'inicio', etiqueta: 'Inicio', icono: 'inicio', ruta: this.homeRoute },
        {
          id: 'institucion',
          etiqueta: 'Mi institución',
          icono: 'institucion',
          ancla: 'institucion',
        },
        {
          id: 'docentes',
          etiqueta: 'Docentes',
          icono: 'docentes',
          ancla: 'docentes',
          contador: 'docentes',
        },
        { id: 'perfil', etiqueta: 'Mi perfil', icono: 'perfil', accion: 'perfil' },
        { id: 'ayuda', etiqueta: 'Ayuda', icono: 'ayuda', accion: 'ayuda' },
      ];
    }

    if (this.rol === 'DOCENTE_SOLITARIO') {
      // Fase 6: un miembro de la Comunidad usa **el mismo panel** que cualquier
      // docente. Lo único que no ve son las secciones de institución («Mi
      // institución», docentes y materias institucionales), porque la red no es
      // una institución y no tiene agente. Lo demás es igual: sus clases, el
      // calendario, «Buscar par» y las solicitudes directas.
      return [
        { id: 'inicio', etiqueta: 'Inicio', icono: 'inicio', ruta: this.homeRoute },
        {
          id: 'calendario',
          etiqueta: 'Calendario',
          icono: 'calendario',
          accion: 'calendario',
          contador: 'urgencias',
        },
        {
          id: 'proyectos',
          etiqueta: 'Mis clases espejo',
          icono: 'clases',
          ancla: 'proyectos',
          contador: 'proyectos',
        },
        {
          id: 'buscar-par',
          etiqueta: 'Buscar par',
          icono: 'comunidad',
          ruta: '/buscar-par',
        },
        {
          // Solicitudes directas (fase 5): pedir colaboración a una institución
          // o a un docente concreto.
          id: 'solicitudes-colaboracion',
          etiqueta: 'Solicitudes',
          icono: 'solicitudes',
          ruta: '/solicitudes',
        },
        { id: 'perfil', etiqueta: 'Mi perfil', icono: 'perfil', accion: 'perfil' },
        { id: 'ayuda', etiqueta: 'Ayuda', icono: 'ayuda', accion: 'ayuda' },
      ];
    }

    if (this.rol === 'AGENTE') {
      return [
        { id: 'inicio', etiqueta: 'Inicio', icono: 'inicio', ruta: this.homeRoute },
        {
          id: 'calendario',
          etiqueta: 'Calendario',
          icono: 'calendario',
          accion: 'calendario',
          contador: 'urgencias',
        },
        {
          id: 'institucion',
          etiqueta: 'Mi institución',
          icono: 'institucion',
          ancla: 'institucion',
        },
        {
          id: 'docentes',
          etiqueta: 'Docentes',
          icono: 'docentes',
          ancla: 'docentes',
          contador: 'docentes',
        },
        {
          id: 'materias',
          etiqueta: 'Materias',
          icono: 'materias',
          ancla: 'materias',
          contador: 'materias',
        },
        {
          id: 'solicitudes',
          etiqueta: 'Solicitudes',
          icono: 'solicitudes',
          ancla: 'solicitudes',
          contador: 'solicitudes',
        },
        {
          id: 'proyectos',
          etiqueta: 'Clases espejo',
          icono: 'clases',
          ancla: 'proyectos',
          contador: 'proyectos',
        },
        { id: 'comunidad', etiqueta: 'Comunidad', icono: 'comunidad', ancla: 'comunidad' },
      ];
    }

    return [
      { id: 'inicio', etiqueta: 'Inicio', icono: 'inicio', ruta: this.homeRoute },
      {
        id: 'calendario',
        etiqueta: 'Calendario',
        icono: 'calendario',
        accion: 'calendario',
        contador: 'urgencias',
      },
      {
        id: 'solicitudes',
        etiqueta: 'Mis solicitudes',
        icono: 'solicitudes',
        ancla: 'solicitudes',
        contador: 'solicitudes',
      },
      {
        id: 'proyectos',
        etiqueta: 'Mis clases espejo',
        icono: 'clases',
        ancla: 'proyectos',
        contador: 'proyectos',
      },
      {
        // Publicar una clase y encontrar pareja (fase 2).
        id: 'buscar-par',
        etiqueta: 'Buscar par',
        icono: 'comunidad',
        ruta: '/buscar-par',
      },
      {
        // La bandeja: lo que llega y lo que envié.
        id: 'solicitudes-colaboracion',
        etiqueta: 'Solicitudes',
        icono: 'solicitudes',
        ruta: '/solicitudes',
      },
      { id: 'comunidad', etiqueta: 'Comunidad', icono: 'comunidad', ancla: 'comunidad' },
    ];
  });

  readonly iniciales = computed(() => {
    const partes = this.userName.trim().split(/\s+/).filter(Boolean);
    const nombre = partes[0]?.charAt(0) ?? '';
    const apellido = partes[1]?.charAt(0) ?? partes[2]?.charAt(0) ?? '';
    return (nombre + apellido).toUpperCase();
  });

  readonly rolEtiqueta = computed(() => {
    switch (this.rol) {
      case 'AGENTE':
        return 'Agente de internacionalización';
      case 'SECRETARIA_INSTITUCION':
        return 'Secretaría de institución';
      case 'PRESIDENTE_CACE':
        return 'Presidencia de la CACE';
      case 'SECRETARIA_CACE':
        return 'Secretaría de la CACE';
      // Fase 6: el rol es «Docente». La red se muestra aparte, como pertenencia,
      // no como país ni como bandera.
      case 'DOCENTE_SOLITARIO':
        return 'Docente';
      default:
        return 'Docente';
    }
  });

  /**
   * La **pertenencia** del docente: su institución o, si es de la red, el nombre
   * de la Comunidad. Es lo que se enseña en vez del país y la bandera, porque la
   * red no tiene ninguno de los dos.
   */
  readonly pertenenciaEtiqueta = computed(() => {
    const p = this.perfil();
    const activas = p?.docente?.instituciones?.filter((fila) => fila.activo) ?? [];
    if (activas.length > 1) {
      return activas.map((fila) => fila.institucion.nombre).join(' · ');
    }
    const institucion = activas[0]?.institucion;
    if (institucion?.tipo === 'COMUNIDAD') {
      return institucion.nombre || 'Comunidad de Apoyo para Clases Espejo';
    }
    if (this.rol === 'DOCENTE_SOLITARIO') return 'Comunidad de Apoyo para Clases Espejo';
    return institucion?.nombre ?? '';
  });

  /** ¿Es miembro de la red? La Comunidad puede convivir con una institución. */
  readonly esDeLaComunidad = computed(() => {
    if (this.rol === 'DOCENTE_SOLITARIO') return true;
    return (
      this.perfil()?.docente?.instituciones.some(
        (fila) => fila.activo && fila.institucion.tipo === 'COMUNIDAD',
      ) ?? false
    );
  });

  /** Cuántos pendientes hay: se muestra como insignia en la campana. */
  readonly totalPendientes = computed(() => this.ui.pendientes().length);

  /** Institución del usuario, cuando hay una sola o cuando es agente. */
  readonly institucionPerfil = computed(() => {
    const p = this.perfil();
    if (!p) return null;
    const deAgente = p.agente?.institucion.nombre;
    if (deAgente) return deAgente;
    const activas = p.docente?.instituciones.filter((fila) => fila.activo) ?? [];
    return activas.length === 1 ? activas[0].institucion.nombre : null;
  });

  /**
   * Filas del perfil. Cada rol trae lo suyo: un miembro de la CACE no es agente
   * ni docente, así que solo tiene su cargo en la CACE (y el correo, el
   * documento y el estado, que pinta la propia ventana).
   */
  readonly detallePerfil = computed<{ etiqueta: string; valor: string }[]>(() => {
    const p = this.perfil();
    if (!p) return [];
    const filas: { etiqueta: string; valor: string }[] = [];
    if (p.agente) {
      filas.push({ etiqueta: 'Cargo', valor: p.agente.cargo });
      filas.push({ etiqueta: 'Institución', valor: p.agente.institucion.nombre });
      filas.push({
        etiqueta: 'Ubicación',
        valor: [p.agente.institucion.ciudad, p.agente.institucion.pais].filter(Boolean).join(', '),
      });
    }
    if (p.miembroCace) {
      filas.push({ etiqueta: 'Cargo en la CACE', valor: p.miembroCace.cargo });
      filas.push({
        etiqueta: 'Membresía',
        valor: p.miembroCace.activo ? 'Activa' : 'Desactivada',
      });
    }
    if (p.docente) {
      filas.push({ etiqueta: 'Grado académico', valor: p.docente.gradoAcademico });
      filas.push({ etiqueta: 'Especialidad', valor: p.docente.especialidad });
      p.docente.instituciones.forEach((vinculo) => {
        // Fase 6: la red no es una institución y no da número de empleado; se
        // muestra como **pertenencia**.
        if (vinculo.institucion.tipo === 'COMUNIDAD') {
          filas.push({ etiqueta: 'Pertenencia', valor: vinculo.institucion.nombre });
          return;
        }
        filas.push({
          etiqueta: 'Institución',
          valor: `${vinculo.institucion.nombre} · No. empleado ${vinculo.numeroEmpleado}`,
        });
      });
    }
    return filas;
  });

  /** Trazos del icono, para pintarlos con `@for` dentro del `<svg>`. */
  trazos(nombre: string): string[] {
    return ICONOS[nombre] ?? ICONOS['inicio'];
  }

  /**
   * ¿Se enseña esta entrada del menú? Sin la lista de capacidades cargada
   * todavía no se esconde nada; en cuanto llega, se queda lo que el rol puede
   * hacer de verdad.
   */
  private puedeVer(item: ItemNav): boolean {
    if (!item.capacidades || item.capacidades.length === 0) return true;
    const capacidades = this.capacidadesSenal();
    if (!capacidades) return true;
    return item.capacidades.some((capacidad) => capacidades.includes(capacidad));
  }

  /** Contador de un elemento del menú (0 = no se muestra). */
  contadorDe(item: ItemNav): number {
    if (!item.contador) return 0;
    return this.ui.contadores()[item.contador] ?? 0;
  }

  // --- Menú lateral ---

  alternarSidebar(): void {
    this.sidebarOpen.update((abierto) => !abierto);
  }

  cerrarSidebar(): void {
    this.sidebarOpen.set(false);
  }

  /**
   * Baja a la sección pedida. Si el usuario está en otra pantalla (por ejemplo
   * dentro de una clase espejo), primero vuelve al panel y después baja.
   */
  irA(item: ItemNav): void {
    this.cerrarSidebar();
    this.panelAbierto.set(null);

    // Perfil y ayuda abren una ventana: no son apartados, así que no cambian la
    // sección activa (la guía debe seguir ofreciendo el recorrido de donde está).
    if (item.accion === 'perfil') {
      this.abrirPerfil();
      return;
    }
    if (item.accion === 'ayuda') {
      this.abrirAyuda();
      return;
    }

    this.seccionActiva.set(item.id);
    this.cambiarRecorrido(item.id);

    if (item.ruta) {
      void this.router.navigate([item.ruta]);
      return;
    }

    // El calendario es una ventana emergente: se le pide a la pantalla que la
    // abra, y si no estamos en el panel primero se vuelve a él.
    if (item.accion === 'calendario') {
      const enElPanel = this.router.url.split(/[?#]/)[0] === this.homeRoute;
      if (enElPanel) {
        this.ui.solicitarCalendario();
      } else {
        void this.router.navigate([this.homeRoute]).then(() => this.ui.solicitarCalendario());
      }
      return;
    }

    const ancla = item.ancla;
    if (!ancla) return;

    // Si la sección ya está en la pantalla actual (por ejemplo dentro de una
    // clase espejo), se baja directo; si no, se vuelve al panel y se baja.
    if (document.getElementById(ancla)) {
      this.bajarA(ancla);
      return;
    }
    void this.router.navigate([this.homeRoute], { fragment: ancla }).then(() => {
      // La pantalla puede tardar un instante en dibujarse: se reintenta.
      this.bajarA(ancla, 12);
    });
  }

  /** Baja a un ancla de la pantalla actual, esperando a que exista. */
  private bajarA(ancla: string, intentos = 4): void {
    const destino = document.getElementById(ancla);
    if (destino) {
      destino.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (intentos <= 0) return;
    setTimeout(() => this.bajarA(ancla, intentos - 1), 60);
  }

  /** Al pulsar un pendiente: cierra la campana y baja a su sección. */
  irAPendiente(pendiente: { ancla?: string }): void {
    this.panelAbierto.set(null);
    const ancla = pendiente.ancla;
    if (!ancla) return;
    this.seccionActiva.set(ancla);
    this.cambiarRecorrido(ancla);

    if (document.getElementById(ancla)) {
      this.bajarA(ancla);
      return;
    }
    void this.router.navigate([this.homeRoute], { fragment: ancla }).then(() => {
      this.bajarA(ancla, 12);
    });
  }

  /** Abre la clase espejo de una conversación (ahí vive el chat). */
  abrirChat(id: number): void {
    this.panelAbierto.set(null);
    this.cerrarSidebar();
    void this.router.navigate(['/proyectos', id]);
  }

  // --- Barra superior ---

  alternarPanel(panel: Exclude<PanelAbierto, null>): void {
    this.panelAbierto.update((actual) => (actual === panel ? null : panel));
  }

  cerrarPaneles(): void {
    this.panelAbierto.set(null);
  }

  alEscribirBusqueda(evento: Event): void {
    this.ui.busqueda.set((evento.target as HTMLInputElement).value);
  }

  limpiarBusqueda(): void {
    this.ui.limpiarBusqueda();
  }

  @HostListener('document:keydown.escape')
  alPulsarEscape(): void {
    this.panelAbierto.set(null);
    this.sidebarOpen.set(false);
  }

  // --- Perfil y ayuda ---

  /**
   * Foto de perfil: manda la de la sesión y, si no, la del perfil cargado.
   * Se devuelve la URL completa porque en desarrollo el archivo vive en el
   * backend y una ruta relativa la pediría el servidor del frontend.
   */
  readonly foto = computed(() =>
    urlDeArchivo(this.auth.currentUser()?.fotoUrl ?? this.perfil()?.fotoUrl),
  );

  readonly subiendoFoto = signal(false);
  readonly errorFoto = signal<string | null>(null);
  readonly okFoto = signal<string | null>(null);

  /** Peso máximo del archivo original; el recorte lo deja mucho más pequeño. */
  private static readonly PESO_MAXIMO_ORIGINAL = 12 * 1024 * 1024;

  /**
   * Valida la foto elegida, la recorta en cuadrado y la sube. Cualquier foto
   * sirve: se adapta antes de enviarla.
   */
  async alSeleccionarFoto(evento: Event): Promise<void> {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    // Permite volver a elegir el mismo archivo después de un error.
    entrada.value = '';
    if (!archivo) return;

    if (!archivo.type.startsWith('image/')) {
      this.errorFoto.set(
        'Elige una foto (JPG, PNG, WEBP…). Los documentos y los iconos .svg no sirven como foto de perfil.',
      );
      return;
    }
    if (archivo.size > LayoutComponent.PESO_MAXIMO_ORIGINAL) {
      this.errorFoto.set('La foto es demasiado grande (máximo 12 MB).');
      return;
    }

    this.subiendoFoto.set(true);
    this.errorFoto.set(null);
    this.okFoto.set(null);

    let preparada: File;
    try {
      preparada = await prepararFotoPerfil(archivo);
    } catch {
      this.subiendoFoto.set(false);
      this.errorFoto.set('No se pudo leer la imagen. Prueba con otra foto en JPG o PNG.');
      return;
    }

    this.auth.subirFotoPerfil(preparada).subscribe({
      next: () => {
        this.subiendoFoto.set(false);
        this.okFoto.set('Foto de perfil actualizada');
        this.refrescarPerfil();
      },
      error: (error: HttpErrorResponse) => {
        this.subiendoFoto.set(false);
        this.errorFoto.set(extraerMensajeError(error, 'No se pudo subir la foto'));
      },
    });
  }

  quitarFoto(): void {
    this.subiendoFoto.set(true);
    this.errorFoto.set(null);
    this.okFoto.set(null);
    this.auth.quitarFotoPerfil().subscribe({
      next: () => {
        this.subiendoFoto.set(false);
        this.okFoto.set('Foto de perfil eliminada');
        this.refrescarPerfil();
      },
      error: (error: HttpErrorResponse) => {
        this.subiendoFoto.set(false);
        this.errorFoto.set(extraerMensajeError(error, 'No se pudo quitar la foto'));
      },
    });
  }

  /** Vuelve a pedir el perfil para que la ventana muestre la foto al día. */
  private refrescarPerfil(): void {
    this.auth.getPerfil().subscribe({
      next: (perfil) => this.perfil.set(perfil),
      error: () => {},
    });
  }

  abrirPerfil(): void {
    this.panelAbierto.set(null);
    this.cerrarSidebar();
    this.perfilAbierto.set(true);
    this.errorFoto.set(null);
    this.okFoto.set(null);
    this.avisoCorreo.set(null);
    this.errorCorreo.set(null);
    this.avisoAfiliacion.set(null);
    this.errorAfiliacion.set(null);
    this.correoNuevo.set('');
    if (this.perfil() || this.cargandoPerfil()) return;

    this.cargandoPerfil.set(true);
    this.errorPerfil.set(null);
    this.auth.getPerfil().subscribe({
      next: (perfil) => {
        this.perfil.set(perfil);
        this.cargandoPerfil.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.errorPerfil.set(extraerMensajeError(error, 'No se pudo cargar tu perfil'));
        this.cargandoPerfil.set(false);
      },
    });
  }

  /** Pide el cambio de correo: se confirma desde la dirección nueva. */
  pedirCambioCorreo(): void {
    const nuevo = this.correoNuevo().trim();
    if (!nuevo) {
      this.errorCorreo.set('Escribe el correo nuevo.');
      return;
    }

    this.cambiandoCorreo.set(true);
    this.avisoCorreo.set(null);
    this.errorCorreo.set(null);
    this.auth.solicitarCambioCorreo(nuevo).subscribe({
      next: (res) => {
        this.cambiandoCorreo.set(false);
        this.avisoCorreo.set(res.mensaje);
        this.correoNuevo.set('');
      },
      error: (error: HttpErrorResponse) => {
        this.cambiandoCorreo.set(false);
        this.errorCorreo.set(extraerMensajeError(error, 'No se pudo pedir el cambio de correo'));
      },
    });
  }

  cerrarPerfil(): void {
    this.perfilAbierto.set(false);
  }

  /** Sale de una institución sin borrar clases ni certificados históricos. */
  salirDeAfiliacion(id: number): void {
    if (this.saliendoAfiliacion()) return;
    this.saliendoAfiliacion.set(id);
    this.avisoAfiliacion.set(null);
    this.errorAfiliacion.set(null);
    this.auth.salirDeAfiliacion(id).subscribe({
      next: (res) => {
        this.saliendoAfiliacion.set(null);
        this.avisoAfiliacion.set(res.mensaje);
        this.refrescarPerfil();
      },
      error: (error: HttpErrorResponse) => {
        this.saliendoAfiliacion.set(null);
        this.errorAfiliacion.set(extraerMensajeError(error, 'No se pudo salir de la institución'));
      },
    });
  }

  /** Añade la Comunidad a la cuenta sin perder la institución actual. */
  unirseALaComunidad(): void {
    if (this.uniendoseComunidad()) return;
    this.uniendoseComunidad.set(true);
    this.avisoAfiliacion.set(null);
    this.errorAfiliacion.set(null);
    this.auth.unirseALaComunidad().subscribe({
      next: (res) => {
        this.uniendoseComunidad.set(false);
        this.avisoAfiliacion.set(res.mensaje);
        this.auth.actualizarUsuario({ perteneceALaComunidad: true });
        this.refrescarPerfil();
      },
      error: (error: HttpErrorResponse) => {
        this.uniendoseComunidad.set(false);
        this.errorAfiliacion.set(extraerMensajeError(error, 'No se pudo unir a la Comunidad'));
      },
    });
  }

  abrirAyuda(): void {
    this.panelAbierto.set(null);
    this.cerrarSidebar();
    this.ayudaAbierta.set(true);
  }

  cerrarAyuda(): void {
    this.ayudaAbierta.set(false);
  }

  /**
   * Arranca el recorrido de un apartado. Sin argumento, el del apartado en el
   * que está el usuario.
   */
  iniciarGuia(apartado?: string): void {
    this.ayudaAbierta.set(false);
    this.perfilAbierto.set(false);
    this.panelAbierto.set(null);
    this.cerrarSidebar();

    const objetivo = apartado ?? this.apartadoActual();
    this.guiaPedida.set(objetivo);

    // Cada recorrido vive en su apartado: «Personalización» y «Certificado» son
    // páginas propias y los demás son anclas del panel. Antes de señalar nada
    // hay que estar en la sección, o la guía no encuentra sus elementos.
    const item = this.items().find((entrada) => entrada.id === objetivo);
    if (!item) {
      this.guiaActiva.set(true);
      return;
    }
    const rutaActual = this.router.url.split(/[?#]/)[0];
    if (item.ruta) {
      if (rutaActual !== item.ruta) {
        this.ui.guiaPendiente.set(objetivo);
        void this.router.navigateByUrl(item.ruta);
        return;
      }
      this.guiaActiva.set(true);
      return;
    }
    if (item.ancla) {
      const ancla = item.ancla;
      if (rutaActual !== this.homeRoute) {
        this.ui.guiaPendiente.set(objetivo);
        void this.router.navigate([this.homeRoute], { fragment: ancla });
        return;
      }
      this.bajarA(ancla);
    }
    this.guiaActiva.set(true);
  }

  terminarGuia(): void {
    this.guiaActiva.set(false);
  }

  /**
   * Si el usuario cambia de apartado con la guía abierta, la guía se pasa al
   * recorrido de ese apartado. Si no tiene uno propio, `guiaEnCurso` usa la
   * explicación contextual generada para la pantalla.
   */
  private cambiarRecorrido(apartado: string): void {
    if (!this.guiaActiva()) return;
    // Aunque el apartado no tenga recorrido propio, se actualiza la guía para
    // que el esqueleto caiga en la explicación contextual de la pantalla nueva.
    this.guiaPedida.set(apartado);
  }

  /** La guía pide abrir o cerrar algo que vive en la pantalla. */
  ejecutarAccionGuia(accion: NonNullable<PasoGuia['accion']>): void {
    if (accion === 'abrir-solicitud') {
      this.ui.solicitarFormularioSolicitud('abrir');
      return;
    }
    if (accion === 'cerrar-solicitud') {
      this.ui.solicitarFormularioSolicitud('cerrar');
      return;
    }
    if (accion === 'abrir-invitacion') {
      this.ui.solicitarFormularioInvitacion('abrir');
      return;
    }
    if (accion === 'abrir-calendario') {
      this.ui.solicitarCalendario();
      return;
    }
    if (accion === 'cerrar-invitacion') {
      this.ui.solicitarFormularioInvitacion('cerrar');
    }
  }

  cerrarSesion(): void {
    this.panelAbierto.set(null);
    this.logout.emit();
  }
}
