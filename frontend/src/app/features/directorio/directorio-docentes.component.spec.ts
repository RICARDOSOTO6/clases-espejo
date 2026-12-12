import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { Router } from '@angular/router';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../core/services/auth.service';
import { DirectorioService, DocenteDelDirectorio } from '../../core/services/directorio.service';
import { SolicitudesColaboracionService } from '../../core/services/solicitudes-colaboracion.service';
import { DirectorioDocentesComponent } from './directorio-docentes.component';

describe('Directorio de docentes', () => {
  const docente: DocenteDelDirectorio = {
    usuarioId: 42,
    nombre: 'Ana Docente',
    tipoPertenencia: 'COMUNIDAD',
    institucion: null,
    materias: ['Matemáticas'],
    afinidad: 'ALTA',
  };

  const crearComponente = () => {
    const directorio = {
      buscar: vi.fn(() => of({ items: [docente], total: 1, pagina: 1, tamanoPagina: 10 })),
    };
    const colaboracion = { crear: vi.fn(() => of({})) };
    const router = { navigate: vi.fn(() => Promise.resolve(true)) };
    const auth = {
      currentUser: signal({
        nombres: 'Ana',
        apellidoPaterno: 'Solo',
        perteneceALaComunidad: true,
      }),
      getPerfil: vi.fn(() => of({ docente: { instituciones: [] } })),
      logout: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        FormBuilder,
        { provide: DirectorioService, useValue: directorio },
        { provide: SolicitudesColaboracionService, useValue: colaboracion },
        { provide: Router, useValue: router },
        { provide: AuthService, useValue: auth },
      ],
    });

    const componente = TestBed.runInInjectionContext(() => new DirectorioDocentesComponent());
    return { componente, directorio, colaboracion, router };
  };

  it('abre el formulario en modal y precarga el docente elegido', () => {
    const { componente } = crearComponente();
    componente.solicitar(docente);

    expect(componente.mostrarFormulario()).toBe(true);
    expect(componente.destino()?.usuarioId).toBe(42);
    expect(componente.formulario.controls.materia.value).toBe('Matemáticas');
  });

  it('permite elegir entre las materias del docente', () => {
    const { componente } = crearComponente();
    componente.solicitar({ ...docente, materias: ['Matemáticas', 'Física'] });

    expect(componente.formulario.controls.materia.value).toBe('Matemáticas');
    componente.formulario.patchValue({ materia: 'Física' });
    expect(componente.formulario.controls.materia.value).toBe('Física');
  });

  it('envía la solicitud directa y vuelve a la bandeja', () => {
    const { componente, colaboracion, router } = crearComponente();
    componente.solicitar(docente);
    componente.formulario.patchValue({
      titulo: 'Clase de matemáticas',
      materia: 'Matemáticas',
      objetivo: 'Comparar estrategias de resolución de problemas.',
      mensaje: 'Hola, me gustaría colaborar en una clase espejo.',
    });

    componente.enviar();

    expect(colaboracion.crear).toHaveBeenCalledWith(
      expect.objectContaining({
        destinoTipo: 'DOCENTE',
        docenteDestinoUsuarioId: 42,
        titulo: 'Clase de matemáticas',
      }),
    );
    expect(router.navigate).toHaveBeenCalledWith(['/solicitudes'], {
      queryParams: { enviada: '1' },
    });
  });
});
