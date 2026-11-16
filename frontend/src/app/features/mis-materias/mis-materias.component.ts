import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../core/services/auth.service';
import {
  DocenteMateriasService,
  MateriaDelCatalogo,
  MateriaPropia,
  MateriaSugerida,
} from '../../core/services/docente-materias.service';
import { LayoutComponent } from '../../shared/components/layout/layout.component';
import { extraerMensajeError } from '../../core/utils/http-error.util';

/**
 * **Mis materias** (fase 6.5).
 *
 * Un miembro de la Comunidad administra sus materias sin agente: ve las que
 * tiene, busca en el catálogo de la red, crea la que falta, se asigna una o se
 * quita otra. Si el nombre se parece a una que ya existe, el servidor lo avisa
 * con sugerencias antes de crear otra.
 */
@Component({
  selector: 'app-mis-materias',
  imports: [ReactiveFormsModule, LayoutComponent],
  templateUrl: './mis-materias.component.html',
})
export class MisMateriasComponent {
  private readonly auth = inject(AuthService);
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

  readonly nombreUsuario = computed(() => {
    const u = this.auth.currentUser();
    return u ? `${u.nombres} ${u.apellidoPaterno}`.trim() : '';
  });

  readonly rolLayout = computed(() =>
    this.auth.currentUser()?.perteneceALaComunidad ? 'DOCENTE_SOLITARIO' : 'DOCENTE',
  );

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

  logout(): void {
    this.auth.logout();
    location.assign('/login');
  }
}
