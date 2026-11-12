import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { LayoutComponent } from '../../../shared/components/layout/layout.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { AnunciosService } from '../../../core/services/anuncios.service';
import { AuthService } from '../../../core/services/auth.service';
import { CaceService } from '../../../core/services/cace.service';
import {
  AnuncioAdmin,
  AnuncioDto,
  ETIQUETA_ESTADO_ANUNCIO,
  EstadoAnuncio,
  PRIORIDADES_ANUNCIO,
  PrioridadAnuncio,
  esDeHistorial,
} from '../../../core/models/anuncio.models';
import { extraerMensajeError } from '../../../core/utils/http-error.util';
import { fechaHoraLarga, instanteDesdeLocal } from '../../../core/utils/fecha.util';
import { mensajeDeControl } from '../../../core/utils/formulario.util';
import { urlDeArchivo } from '../../../core/utils/url-archivo.util';

type Aviso = { tipo: 'ok' | 'error'; texto: string };

/** Filtro de la lista: los estados de gestión o el historial completo. */
type Filtro = 'TODOS' | 'BORRADOR' | 'PUBLICADO' | 'PAUSADO' | 'HISTORIAL';

/** Lo que se pinta en la previsualización (venga del formulario o de la fila). */
interface VistaAnuncio {
  titulo: string;
  resumen: string;
  contenido: string;
  imagenUrl: string;
  imagenAlt: string;
  enlaceUrl: string;
  prioridad: PrioridadAnuncio;
  iniciaEn: string;
  terminaEn: string;
}

/** Peso y tipos de la imagen del anuncio: los mismos que acepta el servidor. */
const PESO_MAXIMO_IMAGEN = 2 * 1024 * 1024;
const TIPOS_IMAGEN = ['image/png', 'image/jpeg', 'image/webp'];

/** «2026-11-11T09:30» en la zona del navegador, que es lo que pinta el campo. */
function localDesdeInstante(iso: string | null): string {
  if (!iso) return '';
  const fecha = new Date(iso);
  if (isNaN(fecha.getTime())) return '';
  const dos = (valor: number) => String(valor).padStart(2, '0');
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}T${dos(
    fecha.getHours(),
  )}:${dos(fecha.getMinutes())}`;
}

/**
 * Tablón de anuncios visto desde la CACE (`/panel/cace/anuncios`).
 *
 * Aquí se hace todo lo que la guía pide para la fase 3: crear el anuncio como
 * borrador, subir su imagen, previsualizarlo **como se verá en la banda y en el
 * tablero**, publicarlo, pausarlo, editarlo y archivarlo (con confirmación). Lo
 * que ya no se gestiona —vencido y archivado— queda en el historial, que solo
 * ve la CACE.
 *
 * Un anuncio publicado **no se borra**: se archiva. Por eso no hay botón de
 * borrar en ninguna parte de esta pantalla.
 */
@Component({
  selector: 'app-panel-anuncios',
  imports: [LayoutComponent, ModalComponent, ReactiveFormsModule],
  templateUrl: './panel-anuncios.component.html',
  styleUrl: './panel-anuncios.component.css',
})
export class PanelAnunciosComponent implements OnInit {
  private readonly anunciosService = inject(AnunciosService);
  private readonly auth = inject(AuthService);
  private readonly cace = inject(CaceService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<Aviso | null>(null);
  readonly anuncios = signal<AnuncioAdmin[]>([]);
  readonly totales = signal<Record<EstadoAnuncio, number> | null>(null);
  readonly filtro = signal<Filtro>('TODOS');
  readonly capacidades = signal<string[] | null>(null);

  // --- Formulario (crear y editar) ---
  readonly formAbierto = signal(false);
  readonly enEdicion = signal<AnuncioAdmin | null>(null);
  readonly guardando = signal(false);
  readonly errorForm = signal<string | null>(null);
  readonly subiendoImagen = signal(false);
  /** Ruta de la imagen ya subida (la que se manda al guardar). */
  readonly imagenUrl = signal<string>('');
  /** La imagen no es 16:9: se avisa, no se bloquea. */
  readonly avisoProporcion = signal<string | null>(null);

  // --- Previsualización ---
  readonly vistaPrevia = signal<VistaAnuncio | null>(null);

  // --- Confirmación de archivar ---
  readonly porArchivar = signal<AnuncioAdmin | null>(null);
  /** Id de la fila cuya acción está en curso (para desactivar sus botones). */
  readonly ocupado = signal<number | null>(null);

  readonly prioridades = PRIORIDADES_ANUNCIO;
  readonly etiquetaEstado = ETIQUETA_ESTADO_ANUNCIO;

  readonly formulario = this.fb.group({
    titulo: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(120)]],
    resumen: ['', [Validators.required, Validators.minLength(20), Validators.maxLength(240)]],
    contenido: ['', [Validators.maxLength(5000), Validators.pattern(/^[^<>]*$/)]],
    imagenAlt: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(180)]],
    enlaceUrl: [
      '',
      [Validators.maxLength(500), Validators.pattern(/^https?:\/\/\S+$/i)],
    ],
    iniciaEn: ['', [Validators.required]],
    terminaEn: ['', [Validators.required]],
    prioridad: ['MEDIA' as PrioridadAnuncio, [Validators.required]],
  });

  readonly nombreUsuario = computed(() => {
    const usuario = this.auth.currentUser();
    return usuario
      ? `${usuario.nombres} ${usuario.apellidoPaterno} ${usuario.apellidoMaterno}`.trim()
      : '';
  });

  readonly rol = computed(() => this.auth.currentUser()?.rol ?? 'PRESIDENTE_CACE');

  /** Los anuncios en gestión (ni vencidos ni archivados), filtrados. */
  readonly enGestion = computed(() => {
    const filtro = this.filtro();
    const anuncios = this.anuncios().filter((anuncio) => !esDeHistorial(anuncio.estado));
    if (filtro === 'TODOS' || filtro === 'HISTORIAL') return anuncios;
    return anuncios.filter((anuncio) => anuncio.estado === filtro);
  });

  /** El historial: lo vencido y lo archivado, que solo ve la CACE. */
  readonly historial = computed(() =>
    this.anuncios().filter((anuncio) => esDeHistorial(anuncio.estado)),
  );

  readonly verHistorial = computed(() => this.filtro() === 'HISTORIAL');

  ngOnInit(): void {
    this.cace.obtenerCapacidades().subscribe({
      next: (datos) => this.capacidades.set(datos.capacidades),
      // Sin capacidades el menú se pinta completo; el servidor sigue mandando.
      error: () => this.capacidades.set(null),
    });
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.anunciosService.listarPanel().subscribe({
      next: ({ anuncios, resumen }) => {
        this.anuncios.set(anuncios);
        this.totales.set(resumen);
        this.cargando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(
          extraerMensajeError(err, 'No se pudieron cargar los anuncios.'),
        );
        this.cargando.set(false);
      },
    });
  }

  // --- Filtros ---

  cambiarFiltro(valor: Filtro): void {
    this.filtro.set(valor);
  }

  cuentaDe(estado: EstadoAnuncio): number {
    return this.totales()?.[estado] ?? 0;
  }

  // --- Formulario ---

  nuevo(): void {
    this.enEdicion.set(null);
    this.imagenUrl.set('');
    this.avisoProporcion.set(null);
    this.errorForm.set(null);
    this.formulario.reset({
      titulo: '',
      resumen: '',
      contenido: '',
      imagenAlt: '',
      enlaceUrl: '',
      iniciaEn: localDesdeInstante(new Date().toISOString()),
      terminaEn: localDesdeInstante(
        new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      ),
      prioridad: 'MEDIA',
    });
    this.formAbierto.set(true);
  }

  editar(anuncio: AnuncioAdmin): void {
    this.enEdicion.set(anuncio);
    this.imagenUrl.set(anuncio.imagenUrl);
    this.avisoProporcion.set(null);
    this.errorForm.set(null);
    this.formulario.reset({
      titulo: anuncio.titulo,
      resumen: anuncio.resumen,
      contenido: anuncio.contenido,
      imagenAlt: anuncio.imagenAlt,
      enlaceUrl: anuncio.enlaceUrl,
      iniciaEn: localDesdeInstante(anuncio.iniciaEn),
      terminaEn: localDesdeInstante(anuncio.terminaEn),
      prioridad: anuncio.prioridad,
    });
    this.formAbierto.set(true);
  }

  cerrarFormulario(): void {
    this.formAbierto.set(false);
    this.enEdicion.set(null);
    this.errorForm.set(null);
  }

  /** Mensaje de error de un campo del formulario (solo si ya se tocó). */
  mensaje(campo: string): string | null {
    return mensajeDeControl(this.formulario, campo, {
      required: 'Este dato es obligatorio.',
      minlength: 'Se queda corto: escribe un poco más.',
      maxlength: 'Se pasa de largo: acórtalo un poco.',
      pattern:
        campo === 'enlaceUrl'
          ? 'El enlace tiene que empezar por http:// o https://'
          : 'El texto no admite HTML.',
    });
  }

  /**
   * Sube la imagen elegida. Se hace **antes** de guardar porque el anuncio
   * necesita su ruta: el formulario primero la sube, después guarda el anuncio.
   */
  alElegirImagen(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    if (!archivo) return;

    if (!TIPOS_IMAGEN.includes(archivo.type)) {
      this.errorForm.set('La imagen tiene que ser PNG, JPG o WEBP.');
      entrada.value = '';
      return;
    }
    if (archivo.size > PESO_MAXIMO_IMAGEN) {
      this.errorForm.set('La imagen no puede pasar de 2 MB.');
      entrada.value = '';
      return;
    }

    this.errorForm.set(null);
    this.subiendoImagen.set(true);
    // La proporción se mide en el navegador para avisar (no se bloquea: la guía
    // dice «proporción recomendada»).
    void this.medirProporcion(archivo);

    this.anunciosService.subirImagen(archivo).subscribe({
      next: ({ imagenUrl }) => {
        this.imagenUrl.set(imagenUrl);
        this.subiendoImagen.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.errorForm.set(extraerMensajeError(err, 'No se pudo subir la imagen.'));
        this.subiendoImagen.set(false);
      },
    });
    entrada.value = '';
  }

  private async medirProporcion(archivo: File): Promise<void> {
    const proporcion = await leerProporcion(archivo);
    if (proporcion === null) {
      this.avisoProporcion.set(null);
      return;
    }
    const objetivo = 16 / 9;
    const desvio = Math.abs(proporcion - objetivo) / objetivo;
    this.avisoProporcion.set(
      desvio <= 0.08
        ? null
        : 'La imagen no es 16:9: se recortará al mostrarla. Lo recomendado es 16:9 (por ejemplo 1280 × 720).',
    );
  }

  /** Imagen actual del formulario, lista para el `<img>` de la vista previa. */
  imagenFormulario(): string | null {
    return urlDeArchivo(this.imagenUrl());
  }

  /**
   * Guarda el anuncio. Al crear nace **en borrador** (lo decide el servidor); al
   * editar se conserva el estado que tenía.
   */
  guardar(): void {
    this.formulario.markAllAsTouched();
    if (this.formulario.invalid) {
      this.errorForm.set('Revisa los datos marcados antes de guardar.');
      return;
    }
    if (!this.imagenUrl()) {
      this.errorForm.set('Sube la imagen del anuncio: es obligatoria.');
      return;
    }

    const valores = this.formulario.getRawValue();
    const iniciaEn = instanteDesdeLocal(valores.iniciaEn ?? '');
    const terminaEn = instanteDesdeLocal(valores.terminaEn ?? '');
    if (!iniciaEn || !terminaEn || new Date(terminaEn) <= new Date(iniciaEn)) {
      this.errorForm.set('La fecha de fin tiene que ser posterior a la de inicio.');
      return;
    }

    const dto: AnuncioDto = {
      titulo: (valores.titulo ?? '').trim(),
      resumen: (valores.resumen ?? '').trim(),
      contenido: (valores.contenido ?? '').trim(),
      imagenUrl: this.imagenUrl(),
      imagenAlt: (valores.imagenAlt ?? '').trim(),
      enlaceUrl: (valores.enlaceUrl ?? '').trim(),
      prioridad: (valores.prioridad ?? 'MEDIA') as PrioridadAnuncio,
      iniciaEn,
      terminaEn,
    };

    const enEdicion = this.enEdicion();
    this.guardando.set(true);
    this.errorForm.set(null);

    const peticion = enEdicion
      ? this.anunciosService.actualizar(enEdicion.id, dto)
      : this.anunciosService.crear(dto);

    peticion.subscribe({
      next: (anuncio) => {
        this.guardando.set(false);
        this.formAbierto.set(false);
        this.enEdicion.set(null);
        this.avisar(
          'ok',
          enEdicion
            ? `Anuncio «${anuncio.titulo}» actualizado.`
            : `Anuncio «${anuncio.titulo}» guardado como borrador. Publícalo cuando quieras que se vea.`,
        );
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        this.guardando.set(false);
        this.errorForm.set(extraerMensajeError(err, 'No se pudo guardar el anuncio.'));
      },
    });
  }

  // --- Estados ---

  publicar(anuncio: AnuncioAdmin): void {
    this.ejecutar(anuncio, this.anunciosService.publicar(anuncio.id), 'publicado');
  }

  pausar(anuncio: AnuncioAdmin): void {
    this.ejecutar(anuncio, this.anunciosService.pausar(anuncio.id), 'pausado');
  }

  /** Archivar primero pregunta: es una decisión que retira el anuncio. */
  pedirArchivar(anuncio: AnuncioAdmin): void {
    this.porArchivar.set(anuncio);
  }

  cerrarConfirmacion(): void {
    this.porArchivar.set(null);
  }

  confirmarArchivar(): void {
    const anuncio = this.porArchivar();
    if (!anuncio) return;
    this.porArchivar.set(null);
    this.ejecutar(anuncio, this.anunciosService.archivar(anuncio.id), 'archivado');
  }

  private ejecutar(
    anuncio: AnuncioAdmin,
    peticion: ReturnType<AnunciosService['publicar']>,
    participio: string,
  ): void {
    this.ocupado.set(anuncio.id);
    this.aviso.set(null);
    peticion.subscribe({
      next: () => {
        this.ocupado.set(null);
        this.avisar('ok', `Anuncio «${anuncio.titulo}» ${participio}.`);
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        this.ocupado.set(null);
        this.avisar('error', extraerMensajeError(err, 'No se pudo completar la acción.'));
      },
    });
  }

  // --- Previsualización ---

  /** Previsualiza una fila guardada: cómo se ve en la banda y en el tablero. */
  previsualizar(anuncio: AnuncioAdmin): void {
    this.vistaPrevia.set({
      titulo: anuncio.titulo,
      resumen: anuncio.resumen,
      contenido: anuncio.contenido,
      imagenUrl: anuncio.imagenUrl,
      imagenAlt: anuncio.imagenAlt,
      enlaceUrl: anuncio.enlaceUrl,
      prioridad: anuncio.prioridad,
      iniciaEn: anuncio.iniciaEn,
      terminaEn: anuncio.terminaEn,
    });
  }

  /**
   * Previsualiza lo que hay **en el formulario** sin guardarlo: es la forma de
   * ver la banda y la ficha antes de publicar de verdad.
   */
  previsualizarFormulario(): void {
    this.formulario.markAllAsTouched();
    if (this.formulario.invalid) {
      this.errorForm.set('Completa los datos para poder previsualizar el anuncio.');
      return;
    }
    if (!this.imagenUrl()) {
      this.errorForm.set('Sube la imagen del anuncio: es obligatoria.');
      return;
    }
    const valores = this.formulario.getRawValue();
    this.vistaPrevia.set({
      titulo: (valores.titulo ?? '').trim(),
      resumen: (valores.resumen ?? '').trim(),
      contenido: (valores.contenido ?? '').trim(),
      imagenUrl: this.imagenUrl(),
      imagenAlt: (valores.imagenAlt ?? '').trim(),
      enlaceUrl: (valores.enlaceUrl ?? '').trim(),
      prioridad: (valores.prioridad ?? 'MEDIA') as PrioridadAnuncio,
      iniciaEn: instanteDesdeLocal(valores.iniciaEn ?? ''),
      terminaEn: instanteDesdeLocal(valores.terminaEn ?? ''),
    });
  }

  cerrarPrevisualizacion(): void {
    this.vistaPrevia.set(null);
  }

  imagenDeVista(anuncio: VistaAnuncio): string | null {
    return urlDeArchivo(anuncio.imagenUrl);
  }

  /** Imagen de una fila de la lista (lleva la base del API cuando toca). */
  imagenDe(anuncio: { imagenUrl: string }): string | null {
    return urlDeArchivo(anuncio.imagenUrl);
  }

  /** Un instante suelto («publicado el …»), ya formateado. */
  fechaHora(valor: string | null): string {
    return fechaHoraLarga(valor);
  }

  // --- Apoyo ---

  vigencia(anuncio: { iniciaEn: string; terminaEn: string }): string {
    return `Del ${fechaHoraLarga(anuncio.iniciaEn)} al ${fechaHoraLarga(anuncio.terminaEn)}`;
  }

  /** Puede editarse mientras no esté archivado (lo archivado es historial). */
  sePuedeEditar(anuncio: AnuncioAdmin): boolean {
    return anuncio.estado !== 'ARCHIVADO';
  }

  sePuedePublicar(anuncio: AnuncioAdmin): boolean {
    return anuncio.estado === 'BORRADOR' || anuncio.estado === 'PAUSADO';
  }

  sePuedePausar(anuncio: AnuncioAdmin): boolean {
    return anuncio.estado === 'PUBLICADO';
  }

  sePuedeArchivar(anuncio: AnuncioAdmin): boolean {
    return anuncio.estado !== 'ARCHIVADO';
  }

  private avisar(tipo: Aviso['tipo'], texto: string): void {
    this.aviso.set({ tipo, texto });
  }

  cerrarAviso(): void {
    this.aviso.set(null);
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}

/** Proporción ancho/alto de una imagen local, o `null` si no se puede leer. */
function leerProporcion(archivo: File): Promise<number | null> {
  return new Promise((resolver) => {
    const url = URL.createObjectURL(archivo);
    const imagen = new Image();
    imagen.onload = () => {
      const proporcion = imagen.naturalWidth / imagen.naturalHeight;
      URL.revokeObjectURL(url);
      resolver(Number.isFinite(proporcion) && proporcion > 0 ? proporcion : null);
    };
    imagen.onerror = () => {
      URL.revokeObjectURL(url);
      resolver(null);
    };
    imagen.src = url;
  });
}
