import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  DocenteMateriasService,
  MateriaDelCatalogo,
  MateriaPropia,
  MateriaSugerida,
} from '../../../core/services/docente-materias.service';
import { extraerMensajeError } from '../../../core/utils/http-error.util';

/**
 * **Materias del docente** (fase 6.5, unificado en el perfil en la fase 7).
 *
 * Se ve dentro de «Mi perfil»: el docente administra sus materias sin agente —las
 * que tiene, el catálogo de la red, crear la que falta, asignarse una o quitarse
 * otra—. Si el nombre se parece a una que ya existe, el servidor lo avisa con
 * sugerencias antes de crear otra.
 *
 * No trae armazón propio: lo pinta la pantalla que lo use.
 */
@Component({
  selector: 'app-materias-panel',
  imports: [ReactiveFormsModule],
  templateUrl: './materias-panel.component.html',
  // Estilos propios y discretos: la sección vive dentro de «Mi perfil» y no debe
  // competir con lo que ya hay allí (ni con tarjetas ni con títulos grandes).
  styles: [
    `
      .materias {
        border-top: 1px solid #e5e7eb;
        padding-top: 0.9rem;
        margin-top: 0.9rem;
        font-size: 0.9rem;
      }
      .materias-cabeza {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 0.5rem;
      }
      .materias-cabeza h3 {
        margin: 0;
        font-size: 0.95rem;
        font-weight: 600;
      }
      .materias-periodo {
        font-size: 0.75rem;
        color: #6b7280;
      }
      .materias-nota,
      .materias-vacio {
        margin: 0.35rem 0 0.5rem;
        font-size: 0.8rem;
        color: #6b7280;
      }
      .materias-lista {
        list-style: none;
        margin: 0.4rem 0 0;
        padding: 0;
      }
      .materias-lista li {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.35rem 0;
        border-bottom: 1px solid #f1f2f4;
      }
      .materias-lista li:last-child {
        border-bottom: none;
      }
      .materias-nombre {
        flex: 1 1 auto;
        font-weight: 500;
      }
      .materias-detalle {
        font-size: 0.75rem;
        color: #6b7280;
      }
      .materias-accion {
        flex: 0 0 auto;
        padding: 0.15rem 0.6rem;
        font-size: 0.78rem;
      }
      .materias-pliegue {
        margin-top: 0.6rem;
        border-top: 1px solid #f1f2f4;
        padding-top: 0.5rem;
      }
      .materias-pliegue > summary {
        cursor: pointer;
        font-size: 0.85rem;
        font-weight: 500;
        color: #1f4e79;
      }
      .materias-etiqueta,
      .materias-campo label {
        display: block;
        font-size: 0.78rem;
        color: #4b5563;
        margin: 0.5rem 0 0.2rem;
      }
      .materias-campo input,
      .materias-pliegue input {
        width: 100%;
      }
      .materias-error {
        margin: 0.2rem 0 0;
        font-size: 0.75rem;
        color: #b91c1c;
      }
      .materias-acciones {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
        margin-top: 0.6rem;
      }
      .materias-sugerencias {
        margin-top: 0.5rem;
      }
      .materias .alert {
        margin: 0.4rem 0;
        font-size: 0.8rem;
      }
    `,
  ],
})
export class MateriasPanelComponent {
  private readonly service = inject(DocenteMateriasService);
  private readonly fb = inject(FormBuilder);

  readonly materias = signal<MateriaPropia[]>([]);
  readonly catalogo = signal<MateriaDelCatalogo[]>([]);
  readonly sugerencias = signal<MateriaSugerida[]>([]);
  readonly periodo = signal('');
  readonly cargando = signal(true);
  readonly buscando = signal(false);
  readonly trabajando = signal<number | null>(null);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);

  readonly busqueda = signal('');

  readonly formulario = this.fb.group({
    nombre: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(160)]],
    descripcion: [''],
  });

  /** Cuántas materias tiene ya: se muestra en el resumen del perfil. */
  readonly total = computed(() => this.materias().length);

  constructor() {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.service.mias().subscribe({
      next: (datos) => {
        this.materias.set(datos.materias);
        this.periodo.set(datos.periodoEscolar);
        this.cargando.set(false);
        this.buscarCatalogo('');
      },
      error: (err: HttpErrorResponse) => {
        this.cargando.set(false);
        this.error.set(extraerMensajeError(err, 'No se pudieron cargar tus materias'));
      },
    });
  }

  /** Busca en el catálogo de la red (lo que ya existe y lo que falta). */
  buscarCatalogo(texto: string): void {
    this.busqueda.set(texto);
    this.buscando.set(true);
    this.service.catalogo(texto).subscribe({
      next: (datos) => {
        this.catalogo.set(datos.items);
        this.buscando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.catalogo.set([]);
        this.buscando.set(false);
        this.error.set(extraerMensajeError(err, 'No se pudo abrir el catálogo'));
      },
    });
  }

  asignarme(materia: MateriaDelCatalogo): void {
    this.trabajando.set(materia.id);
    this.error.set(null);
    this.aviso.set(null);
    this.service.asignarme(materia.id).subscribe({
      next: (r) => {
        this.trabajando.set(null);
        this.aviso.set(r.mensaje);
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        this.trabajando.set(null);
        this.error.set(extraerMensajeError(err, 'No se pudo asignar la materia'));
      },
    });
  }

  quitarme(materia: MateriaPropia): void {
    this.trabajando.set(materia.id);
    this.error.set(null);
    this.aviso.set(null);
    this.service.quitarme(materia.id).subscribe({
      next: (r) => {
        this.trabajando.set(null);
        this.aviso.set(r.mensaje);
        this.cargar();
      },
      error: (err: HttpErrorResponse) => {
        this.trabajando.set(null);
        this.error.set(extraerMensajeError(err, 'No se pudo quitar la materia'));
      },
    });
  }

  crear(confirmar = false): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }
    const v = this.formulario.value;
    this.trabajando.set(-1);
    this.error.set(null);
    this.aviso.set(null);
    this.sugerencias.set([]);
    this.service
      .crear({
        nombre: (v.nombre ?? '').trim(),
        descripcion: (v.descripcion ?? '').trim(),
        confirmar,
      })
      .subscribe({
        next: (r) => {
          this.trabajando.set(null);
          this.aviso.set(r.mensaje);
          this.formulario.reset({ nombre: '', descripcion: '' });
          this.cargar();
          // Si la materia ya existía, se deja lista para asignársela.
          if (!r.creada) this.buscarCatalogo(r.materia.nombre);
        },
        error: (err: HttpErrorResponse) => {
          this.trabajando.set(null);
          const sugerencias = (err.error as { sugerencias?: MateriaSugerida[] })
            ?.sugerencias;
          if (err.status === 409 && Array.isArray(sugerencias)) {
            this.sugerencias.set(sugerencias);
            this.error.set(
              extraerMensajeError(
                err,
                'Hay materias parecidas: revisa si es alguna de ellas.',
              ),
            );
            return;
          }
          this.error.set(extraerMensajeError(err, 'No se pudo crear la materia'));
        },
      });
  }

  usarSugerencia(sugerida: MateriaSugerida): void {
    this.sugerencias.set([]);
    this.formulario.patchValue({ nombre: sugerida.nombre });
    this.buscarCatalogo(sugerida.nombre);
  }
}
