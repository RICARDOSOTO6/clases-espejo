import { preguntasDeAyuda } from './ayuda-pantalla';

describe('Preguntas de ayuda por pantalla', () => {
  it('devuelve preguntas propias de Buscar par', () => {
    const preguntas = preguntasDeAyuda('buscar-par', 'DOCENTE');

    expect(preguntas.some((pregunta) => pregunta.id === 'afinidad')).toBe(true);
  });

  it('filtra las preguntas según el rol', () => {
    const preguntasDocente = preguntasDeAyuda('inicio', 'DOCENTE');
    const preguntasAgente = preguntasDeAyuda('inicio', 'AGENTE');

    expect(preguntasDocente.some((pregunta) => pregunta.id === 'agente-primero')).toBe(false);
    expect(preguntasAgente.some((pregunta) => pregunta.id === 'agente-primero')).toBe(true);
  });

  it('usa preguntas generales cuando la pantalla no tiene catálogo propio', () => {
    const preguntas = preguntasDeAyuda('pantalla-sin-guia', 'DOCENTE');

    expect(preguntas.length).toBeGreaterThan(0);
    expect(preguntas[0].id).toBe('pantalla');
  });
});
