/**
 * Preguntas frecuentes de la ayuda contextual.
 *
 * Son reglas, no un asistente libre: cada pantalla ofrece respuestas breves y,
 * cuando aporta valor, un botón para abrir el recorrido o ir a la sección.
 * El día que se añada el asistente, este mismo catálogo puede alimentar sus
 * primeras opciones sin rehacer la ventana de ayuda.
 */

export type RolAyuda =
  | 'DOCENTE'
  | 'DOCENTE_SOLITARIO'
  | 'AGENTE'
  | 'SECRETARIA_INSTITUCION'
  | 'PRESIDENTE_CACE'
  | 'SECRETARIA_CACE';

export interface AccionAyuda {
  /** Texto del botón de la respuesta. */
  etiqueta: string;
  /** Ruta a la que se puede ir desde la respuesta. */
  ruta?: string;
  /** Recorrido que se puede abrir; `actual` es el de esta pantalla. */
  guia?: string;
}

export interface PreguntaAyuda {
  id: string;
  pregunta: string;
  respuesta: string;
  /** Si se omite, la pregunta aplica a todos los roles. */
  roles?: RolAyuda[];
  accion?: AccionAyuda;
}

const PREGUNTAS_GENERALES: PreguntaAyuda[] = [
  {
    id: 'pantalla',
    pregunta: '¿Qué puedo hacer en esta pantalla?',
    respuesta:
      'Esta pantalla no tiene todavía un recorrido detallado, pero el botón de ayuda te señala el buscador, la campana y el menú. Si una sección tiene recorrido propio, aparece en la lista de otras guías.',
    accion: { etiqueta: 'Ver el recorrido de esta pantalla', guia: 'actual' },
  },
  {
    id: 'buscar',
    pregunta: '¿Cómo encuentro algo dentro de esta pantalla?',
    respuesta:
      'Usa el buscador de la barra superior. Filtra la lista o la tabla que estás viendo; no cambia de pantalla.',
  },
  {
    id: 'volver',
    pregunta: '¿Cómo vuelvo a mi panel?',
    respuesta:
      'Puedes volver al inicio desde el logo de Clases Espejo o desde la entrada «Inicio» del menú lateral.',
    accion: { etiqueta: 'Ir al inicio', ruta: '/panel' },
  },
];

const PREGUNTAS_POR_PANTALLA: Record<string, PreguntaAyuda[]> = {
  'buscar-par': [
    {
      id: 'afinidad',
      pregunta: '¿La afinidad es obligatoria para invitar a alguien?',
      respuesta:
        'No. La afinidad es solo una sugerencia para ayudarte a elegir. Puedes invitar a cualquier docente activo aunque la afinidad sea baja o no haya datos.',
    },
    {
      id: 'vias',
      pregunta: '¿Qué diferencia hay entre Buscar par y Solicitudes?',
      respuesta:
        'Buscar par es el directorio para encontrar docentes. Solicitudes es la bandeja donde ves lo que enviaste, lo que te llegó y lo que te asignaron.',
      accion: { etiqueta: 'Abrir mis solicitudes', ruta: '/solicitudes' },
    },
    {
      id: 'enviar',
      pregunta: '¿Cómo envío una solicitud a un docente?',
      respuesta:
        'Abre la tarjeta del docente y pulsa «Solicitar colaboración». Se abrirá un formulario con el destino ya elegido; revisa la materia, el objetivo y el mensaje antes de enviarlo.',
    },
    {
      id: 'institucion',
      pregunta: '¿Necesito pertenecer a una institución para buscar un par?',
      respuesta:
        'No. Un docente independiente también puede buscar pares y enviar solicitudes directas desde este directorio.',
    },
  ],

  'solicitudes-colaboracion': [
    {
      id: 'pestanas',
      pregunta: '¿Qué significa cada pestaña?',
      respuesta:
        '«Recibidas» son las solicitudes que te enviaron; «Asignadas a mí», las que una institución te asignó; «Enviadas», las que hiciste tú.',
    },
    {
      id: 'aceptar',
      pregunta: '¿Qué pasa si acepto una solicitud?',
      respuesta:
        'Al aceptar se crea la clase espejo y se abre el espacio para coordinarla con la otra persona. La solicitud original deja de estar pendiente.',
    },
    {
      id: 'rechazar',
      pregunta: '¿Puedo rechazar o retirar una solicitud?',
      respuesta:
        'Sí. Puedes rechazar una solicitud recibida o asignada, y retirar una que hayas enviado. En los casos que lo requieren, el sistema pide un motivo.',
    },
    {
      id: 'recorrido',
      pregunta: '¿Cómo funciona esta bandeja?',
      respuesta:
        'El recorrido te explica las pestañas, el estado de cada solicitud y los botones para responder.',
      accion: { etiqueta: 'Hacer el recorrido de esta pantalla', guia: 'actual' },
    },
  ],

  inicio: [
    {
      id: 'agente-primero',
      pregunta: '¿Qué debo completar primero como agente?',
      respuesta:
        'Completa los datos de tu institución, incluido el logo, y después invita a tus docentes y asígnales materias. Sin esos pasos no podrán proponer clases espejo.',
      roles: ['AGENTE'],
      accion: { etiqueta: 'Ver el recorrido de Mi institución', guia: 'institucion' },
    },
    {
      id: 'docente-solitario-par',
      pregunta: '¿Cómo encuentro con quién dar una clase espejo?',
      respuesta:
        'Entra en «Buscar par» para encontrar docentes por nombre o materia, o revisa «Solicitudes» si alguien ya te escribió.',
      roles: ['DOCENTE_SOLITARIO'],
      accion: { etiqueta: 'Ir a Buscar par', ruta: '/buscar-par' },
    },
    {
      id: 'docente-crear',
      pregunta: '¿Dónde creo una nueva solicitud?',
      respuesta:
        'Puedes crear una solicitud desde «Mis solicitudes» o buscar directamente a un docente en «Buscar par».',
      roles: ['DOCENTE'],
      accion: { etiqueta: 'Ir a Mis solicitudes', guia: 'solicitudes' },
    },
    {
      id: 'secretaria',
      pregunta: '¿Qué puedo hacer como secretaría de institución?',
      respuesta:
        'Puedes completar los datos de tu institución, invitar docentes y consultar las clases y solicitudes. La aprobación de instituciones y la firma de certificados corresponden a la CACE.',
      roles: ['SECRETARIA_INSTITUCION'],
      accion: { etiqueta: 'Ver la guía de Mi institución', guia: 'institucion' },
    },
    {
      id: 'cace',
      pregunta: '¿Qué revisa la CACE?',
      respuesta:
        'La CACE revisa las instituciones que se registran, cuida la identidad de la comunidad y gestiona premios y certificados. La presidencia y la secretaría tienen permisos distintos.',
      roles: ['PRESIDENTE_CACE', 'SECRETARIA_CACE'],
      accion: { etiqueta: 'Ver el recorrido de Instituciones', guia: 'instituciones' },
    },
  ],

  institucion: [
    {
      id: 'logo',
      pregunta: '¿Es obligatorio subir el logo de la institución?',
      respuesta:
        'Sí. El logo completa la ficha institucional y aparece en los certificados. Sin él, la institución no queda completamente lista aunque los demás datos estén capturados.',
    },
    {
      id: 'datos',
      pregunta: '¿Qué datos debe tener una institución?',
      respuesta:
        'Nombre, país, ubicación, teléfono, dirección y logo. El nombre y los lugares deben escribirse con letras, sin números ni símbolos.',
    },
    {
      id: 'invitar',
      pregunta: '¿Cómo invito a un docente?',
      respuesta:
        'Usa la sección «Docentes» y el formulario de invitación. El docente recibe un enlace de un solo uso para activar su cuenta.',
      accion: { etiqueta: 'Ver la guía de Docentes', guia: 'docentes' },
    },
  ],

  docentes: [
    {
      id: 'invitar',
      pregunta: '¿Cómo doy de alta a un docente?',
      respuesta:
        'Abre el formulario de invitación, escribe su correo y su número de empleado. Al enviarlo, el docente recibe un enlace privado y de un solo uso.',
    },
    {
      id: 'materias',
      pregunta: '¿Por qué un docente no puede proponer una clase?',
      respuesta:
        'Probablemente no tiene una materia asignada para el periodo. Revisa «Materias» y usa «Asignar» para vincular docente, materia y periodo.',
      accion: { etiqueta: 'Ir a la guía de Materias', guia: 'materias' },
    },
  ],

  materias: [
    {
      id: 'asignar',
      pregunta: '¿Cómo asigno una materia a un docente?',
      respuesta:
        'Crea o abre la materia y usa «Asignar» para elegir docente y periodo. Sin esa asignación el docente no puede proponer una clase espejo.',
    },
    {
      id: 'periodo',
      pregunta: '¿Qué pasa si cambia el periodo?',
      respuesta:
        'La asignación es por periodo. Si el docente cambia de periodo, necesita una asignación nueva para seguir proponiendo clases.',
    },
  ],

  solicitudes: [
    {
      id: 'estados',
      pregunta: '¿Qué significan los estados de una solicitud?',
      respuesta:
        'Pendiente espera revisión; aprobada por origen ya pasó la primera revisión; aprobada ya creó la clase espejo. Rechazada y caducada no continúan el flujo.',
    },
    {
      id: 'revisar',
      pregunta: '¿Quién revisa las solicitudes?',
      respuesta:
        'Primero la institución de origen y después la de destino. Al aprobar como destino se crea la clase espejo.',
    },
    {
      id: 'rechazo',
      pregunta: '¿Por qué me piden un motivo al rechazar?',
      respuesta:
        'El motivo se comparte con la otra parte para que sepa qué corregir. Es obligatorio porque evita rechazos sin explicación.',
    },
  ],

  proyectos: [
    {
      id: 'avance',
      pregunta: '¿Cómo sé en qué punto va una clase espejo?',
      respuesta:
        'Cada clase muestra su estado, sus sesiones y los reportes confirmados. Entra en la clase para completar la planificación, las sesiones y la evaluación.',
    },
    {
      id: 'cerrar',
      pregunta: '¿Qué falta para cerrar una clase?',
      respuesta:
        'Necesitas la evaluación final y que todos los reportes de los docentes estén confirmados. Después podrás cerrarla y emitir los certificados.',
    },
  ],

  calendario: [
    {
      id: 'vencimientos',
      pregunta: '¿Qué significan los puntos del calendario?',
      respuesta:
        'Cada punto indica algo con fecha: una solicitud que vence, una clase o una sesión. Pulsa el día para ver el detalle.',
    },
    {
      id: 'urgencia',
      pregunta: '¿Qué hago si una solicitud está por caducar?',
      respuesta:
        'Ábrela desde el calendario o desde la campana. Si no se responde antes de la fecha, la solicitud se cancela sola.',
    },
  ],

  comunidad: [
    {
      id: 'que-es',
      pregunta: '¿Qué es la Comunidad de Apoyo para Clases Espejo?',
      respuesta:
        'Es la red de docentes independientes de la CACE. No es una institución: sus docentes pueden buscar pares y recibir solicitudes directas.',
    },
    {
      id: 'instituciones',
      pregunta: '¿Por qué no aparece una institución?',
      respuesta:
        'Solo se muestran las instituciones con el registro completo. Si falta una, su agente debe completar los datos y el logo.',
    },
  ],

  nueva: [
    {
      id: 'crear',
      pregunta: '¿Cómo creo una clase espejo?',
      respuesta:
        'Completa los datos de la clase y guarda. La plataforma genera un enlace privado para que otro docente se una; compártelo solo con la persona que quieres como par.',
    },
    {
      id: 'datos',
      pregunta: '¿Qué datos debo revisar antes de guardar?',
      respuesta:
        'El título, la materia, el objetivo y las fechas. Esa información es la que verá el otro docente al abrir la invitación.',
    },
  ],

  instituciones: [
    {
      id: 'aprobar',
      pregunta: '¿Qué pasa cuando apruebo una institución?',
      respuesta:
        'La institución queda habilitada para operar: sus agentes pueden invitar docentes y proponer clases espejo.',
    },
    {
      id: 'rechazar',
      pregunta: '¿Puedo rechazar o vetar una institución?',
      respuesta:
        'Sí. Ambas decisiones piden un motivo, que se comparte con la institución. El veto es la decisión más severa.',
    },
  ],

  personalizacion: [
    {
      id: 'tema',
      pregunta: '¿Qué se puede cambiar desde Personalización?',
      respuesta:
        'El logo, los textos y el tema visual de la CACE. Los temas están cerrados para mantener el contraste y la accesibilidad.',
    },
    {
      id: 'logo',
      pregunta: '¿Qué formato debe tener el logo de la CACE?',
      respuesta:
        'El formato que acepta la carga de archivos de la plataforma. Si no hay logo, la aplicación usa el logotipo temático de la CACE.',
    },
  ],

  certificado: [
    {
      id: 'plantilla',
      pregunta: '¿Qué se hace en la sección Certificado?',
      respuesta:
        'Se diseña la plantilla de los certificados y se firma. La presidencia y la secretaría tienen permisos distintos.',
    },
    {
      id: 'firma',
      pregunta: '¿Quién puede firmar los certificados?',
      respuesta:
        'Solo los roles con permiso de firma. La secretaría puede ayudar con la plantilla, pero no firmar.',
    },
  ],

  miembros: [
    {
      id: 'roles',
      pregunta: '¿Qué se puede hacer en Miembros?',
      respuesta:
        'La presidencia reparte las secretarías de la CACE y puede transmitir el cargo. La secretaría tiene acceso de consulta según sus permisos.',
    },
  ],

  premios: [
    {
      id: 'premios',
      pregunta: '¿Qué son los premios de la Comunidad?',
      respuesta:
        'Son los reconocimientos que la CACE publica para la comunidad. Se pueden publicar, editar o retirar según los permisos.',
    },
  ],

  anuncios: [
    {
      id: 'anuncios',
      pregunta: '¿Dónde se publican los anuncios?',
      respuesta:
        'En el tablón de anuncios de la CACE. Los anuncios de prioridad alta pueden aparecer como banda en el inicio de los paneles.',
    },
  ],

  convocatorias: [
    {
      id: 'convocatorias',
      pregunta: '¿Qué es una convocatoria?',
      respuesta:
        'Es una publicación de la CACE para convocar a la comunidad a una actividad o proceso. Revisa sus requisitos y fechas antes de participar.',
    },
  ],

  perfil: [
    {
      id: 'perfil',
      pregunta: '¿Qué puedo cambiar desde Mi perfil?',
      respuesta:
        'Tus datos de cuenta, tu foto y tu contraseña. Si necesitas cambiar el correo, el sistema envía una confirmación antes de aplicarlo.',
    },
  ],
};

export function preguntasDeAyuda(apartado: string, rol: RolAyuda): PreguntaAyuda[] {
  const preguntas = PREGUNTAS_POR_PANTALLA[apartado] ?? [];
  const visibles = preguntas.filter((pregunta) => !pregunta.roles || pregunta.roles.includes(rol));
  return visibles.length > 0 ? visibles : PREGUNTAS_GENERALES;
}
