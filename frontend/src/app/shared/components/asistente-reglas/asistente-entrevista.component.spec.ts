import { TestBed } from '@angular/core/testing';
import { AsistenteEntrevistaComponent } from './asistente-entrevista.component';
import type { RespuestaEntrevista } from '../../../core/services/asistente-reglas.service';

describe('AsistenteEntrevistaComponent', () => {
  function crear(respuesta: RespuestaEntrevista) {
    TestBed.configureTestingModule({ imports: [AsistenteEntrevistaComponent] });
    const fixture = TestBed.createComponent(AsistenteEntrevistaComponent);
    fixture.componentRef.setInput('respuesta', respuesta);
    fixture.detectChanges();
    return fixture;
  }

  it('muestra una pregunta con opciones y emite el parche elegido', () => {
    const fixture = crear({
      completado: false,
      paso: 1,
      total: 4,
      campo: 'destino',
      pregunta: '¿A quién quieres pedir la clase?',
      tipo: 'opciones',
      opciones: [{ valor: 2, etiqueta: 'Instituto B', parche: { institucionDestinoId: 2 } }],
    });
    const aplicados: Record<string, string | number | null>[] = [];
    fixture.componentInstance.aplicar.subscribe((parche) => aplicados.push(parche));

    expect(fixture.nativeElement.textContent).toContain('Paso 1 de 4');
    fixture.nativeElement.querySelector('.entrevista-opcion').click();

    expect(aplicados).toEqual([{ institucionDestinoId: 2 }]);
  });

  it('muestra el resumen al terminar la entrevista', () => {
    const fixture = crear({
      completado: true,
      paso: 4,
      total: 4,
      resumen: [{ etiqueta: 'Título', valor: 'Clase de fracciones' }],
      avisos: [],
    });

    expect(fixture.nativeElement.textContent).toContain('Clase de fracciones');
    expect(fixture.nativeElement.textContent).toContain('Volver al formulario');
  });

  it('muestra el aviso de volver al formulario cuando no hay docentes', () => {
    const fixture = crear({
      completado: false,
      paso: 3,
      total: 5,
      campo: 'docente',
      pregunta: '¿Con qué docente?',
      tipo: 'opciones',
      opciones: [],
      requiereVolverAlFormulario: true,
    });

    expect(fixture.nativeElement.textContent).toContain('No hay docentes de la Comunidad');
  });
});
