/**
 * Base de conocimiento de Lu, la asistente que ayuda a encontrar cosas en Medilu.
 *
 * Cada entrada es una "intención": una pregunta típica, la respuesta y, si corresponde,
 * el enlace a la pantalla. `claves` son frases que la gente escribe para preguntarlo
 * (sin tildes ni mayúsculas, el motor normaliza). Para sumar una respuesta nueva alcanza
 * con agregar una entrada acá.
 *
 * ⚠️ Si cambia una ruta o el nombre de un menú, actualizalo también acá.
 */
import type { Feature } from "@/lib/planes"

/** Quién está usando la app (lo calcula `perfilesDe` en motor.ts). */
export type Perfil = "publico" | "paciente" | "profesional" | "admin" | "recepcion" | "auditor"

export type Enlace = { to: string; label: string }

export type Entrada = {
  id: string
  /** Pregunta tal como se muestra en las sugerencias. */
  pregunta: string
  respuesta: string
  pasos?: string[]
  enlace?: Enlace
  /** Perfiles a los que aplica. */
  perfiles: Perfil[]
  /** Perfiles que no la ven aunque coincidan con `perfiles` (p. ej. el admin, que tiene su propia versión). */
  excluir?: Perfil[]
  /** Función del plan de la clínica que la habilita (si falta, Lu avisa). */
  feature?: Feature
  claves: string[]
}

const STAFF: Perfil[] = ["profesional", "admin"]
const AGENDA: Perfil[] = ["profesional", "admin", "recepcion"]
const CON_SESION: Perfil[] = ["paciente", "profesional", "admin", "recepcion", "auditor"]
const TODOS: Perfil[] = ["publico", ...CON_SESION]

export const CONOCIMIENTO: Entrada[] = [
  /* =============================== Pacientes =============================== */
  {
    id: "pedir-turno",
    pregunta: "¿Cómo pido un turno?",
    respuesta: "Desde Turnos elegís dónde y con quién atenderte, el día y el horario.",
    pasos: [
      "Entrá a Turnos (o tocá «Pedir turno» en Mi cuenta).",
      "Elegí la clínica y el profesional o la especialidad.",
      "Elegí el día y el horario libre.",
      "Revisá los datos y confirmá. Te llega un email con el turno.",
    ],
    enlace: { to: "/turnos", label: "Pedir un turno" },
    perfiles: ["publico", "paciente"],
    claves: [
      "pedir turno", "sacar turno", "reservar turno", "agendar turno", "turno nuevo",
      "quiero un turno", "necesito turno", "atenderme", "consulta con medico", "reservar",
    ],
  },
  {
    id: "mis-turnos",
    pregunta: "¿Dónde veo mis turnos?",
    respuesta: "Tus próximos turnos y los anteriores están en Mi cuenta → Mis turnos.",
    enlace: { to: "/mis-turnos", label: "Ver mis turnos" },
    perfiles: ["paciente"],
    claves: ["mis turnos", "ver turnos", "proximo turno", "turnos reservados", "cuando es mi turno", "mi cuenta"],
  },
  {
    id: "cancelar-turno-paciente",
    pregunta: "¿Cómo cancelo un turno?",
    respuesta:
      "En Mis turnos, tocá el ícono del tacho al lado del turno y confirmá. Si reservaste sin cuenta, usá el enlace «Gestionar turno» del email que te llegó.",
    enlace: { to: "/mis-turnos", label: "Ir a mis turnos" },
    perfiles: ["publico", "paciente"],
    claves: [
      "cancelar turno", "anular turno", "borrar turno", "no puedo ir", "dar de baja turno",
      "cambiar turno", "mover turno", "reprogramar turno", "gestionar turno", "ir al turno",
      "faltar al turno", "no voy a poder ir",
    ],
  },
  {
    id: "mis-estudios",
    pregunta: "¿Dónde veo mis estudios?",
    respuesta:
      "En Mi cuenta → Mis estudios están los estudios que subiste vos y los que te cargó tu profesional.",
    enlace: { to: "/mis-estudios", label: "Ver mis estudios" },
    perfiles: ["paciente"],
    claves: [
      "mis estudios", "ver estudios", "resultados", "analisis", "laboratorio", "radiografia",
      "ecografia", "resonancia", "tomografia", "placas", "informe",
    ],
  },
  {
    id: "subir-estudio",
    pregunta: "¿Cómo subo un estudio?",
    respuesta: "Desde Mis estudios podés subir fotos o PDF de tus análisis, placas e informes.",
    pasos: [
      "Entrá a Mi cuenta → Mis estudios.",
      "Tocá «Subir estudio».",
      "Elegí el archivo (foto o PDF), ponele un nombre y guardalo.",
    ],
    enlace: { to: "/mis-estudios", label: "Subir un estudio" },
    perfiles: ["paciente"],
    claves: ["subir", "subir estudio", "cargar estudio", "adjuntar", "subir analisis", "subir pdf", "subir foto", "escanear"],
  },
  {
    id: "compartir-estudio",
    pregunta: "¿Cómo le comparto un estudio a mi médico?",
    respuesta:
      "En Mis estudios, tocá «Compartir» en el estudio y elegí el profesional: lo ve desde su panel. Podés dejar de compartirlo cuando quieras.",
    enlace: { to: "/mis-estudios", label: "Ir a mis estudios" },
    perfiles: ["paciente"],
    claves: [
      "compartir estudio", "mandar estudio", "enviar estudio", "mostrar estudio al medico",
      "dejar de compartir", "que el medico vea", "pasarle estudio", "mandar analisis",
      "enviar analisis", "al doctor", "a mi medico", "al medico",
    ],
  },
  {
    id: "mi-historia",
    pregunta: "¿Dónde veo mi historia clínica?",
    respuesta:
      "En Mi cuenta → Mi historia clínica: tus consultas, los documentos y quién la consultó (pestaña Accesos).",
    enlace: { to: "/mi-historia", label: "Ver mi historia clínica" },
    perfiles: ["paciente"],
    claves: [
      "historia clinica", "mi historia", "mis consultas", "diagnostico", "ficha medica",
      "historial", "que me anoto el medico", "evolucion",
    ],
  },
  {
    id: "copia-hc",
    pregunta: "¿Cómo pido una copia de mi historia clínica?",
    respuesta:
      "En Mi historia clínica tocá «Pedir copia». La clínica tiene 48 horas para entregártela completa (Ley 26.529).",
    enlace: { to: "/mi-historia", label: "Ir a mi historia clínica" },
    perfiles: ["paciente"],
    claves: ["copia historia clinica", "pedir copia", "descargar historia", "copia hc", "pdf historia", "solicitar historia"],
  },
  {
    id: "accesos-hc",
    pregunta: "¿Quién vio mi historia clínica?",
    respuesta: "En Mi historia clínica, la pestaña Accesos muestra quién la consultó y cuándo.",
    enlace: { to: "/mi-historia", label: "Ver los accesos" },
    perfiles: ["paciente"],
    claves: ["quien vio", "accesos", "quien entro", "quien consulto mi historia", "privacidad historia"],
  },
  {
    id: "mis-certificados",
    pregunta: "¿Dónde están mis certificados?",
    respuesta: "Los certificados que te emitieron están en Mi cuenta → Mis certificados, listos para descargar.",
    enlace: { to: "/mis-certificados", label: "Ver mis certificados" },
    perfiles: ["paciente"],
    claves: ["mis certificados", "certificado medico", "descargar certificado", "justificativo", "constancia"],
  },
  {
    id: "mi-familia",
    pregunta: "¿Cómo veo la cuenta de mi hijo o hija?",
    respuesta:
      "En Mi cuenta → Mi familia están las personas a tu cargo: ves su historia clínica, estudios y turnos. Para sumar a alguien, pedile al profesional que te cargue como responsable con tu email.",
    enlace: { to: "/mi-familia", label: "Ir a mi familia" },
    perfiles: ["paciente"],
    claves: [
      "mi familia", "mi hijo", "mi hija", "menor", "a cargo", "responsable", "nene", "nena",
      "cuenta de mi hijo", "agregar hijo", "familiar",
    ],
  },
  {
    id: "mis-datos",
    pregunta: "¿Cómo cambio mis datos personales?",
    respuesta: "En Mi cuenta → Mis datos podés actualizar tu teléfono, dirección y cobertura.",
    enlace: { to: "/mi-perfil", label: "Editar mis datos" },
    perfiles: ["paciente"],
    claves: [
      "mis datos", "cambiar datos", "editar perfil", "telefono", "direccion", "domicilio",
      "obra social", "cobertura", "prepaga", "credencial", "afiliado", "actualizar datos",
    ],
  },

  /* ========================== Cuenta (todos) ========================== */
  {
    id: "crear-cuenta",
    pregunta: "¿Cómo creo una cuenta?",
    respuesta: "Tocá «Crear cuenta» y elegí el tipo: paciente, profesional o recepción/auditoría.",
    enlace: { to: "/register", label: "Crear cuenta" },
    perfiles: ["publico"],
    claves: ["crear cuenta", "registrarme", "registro", "abrir cuenta", "darme de alta", "nueva cuenta"],
  },
  {
    id: "registro-profesional",
    pregunta: "Soy profesional, ¿cómo empiezo?",
    respuesta:
      "Registrate como profesional: podés crear tu clínica (14 días de prueba) o sumarte a una existente con el código que te da su administrador.",
    enlace: { to: "/register/profesional", label: "Registro profesional" },
    perfiles: ["publico"],
    claves: ["soy medico", "soy profesional", "soy odontologo", "registrar clinica", "crear clinica", "unirme clinica", "codigo de activacion"],
  },
  {
    id: "registro-recepcion",
    pregunta: "Trabajo en recepción, ¿cómo entro?",
    respuesta: "Registrate en «Recepción o auditoría» con el código de activación que te dio el administrador de tu clínica.",
    enlace: { to: "/register/recepcion", label: "Registro de recepción" },
    perfiles: ["publico"],
    claves: ["recepcion", "recepcionista", "secretaria", "auditor", "auditoria registro"],
  },
  {
    id: "iniciar-sesion",
    pregunta: "¿Cómo inicio sesión?",
    respuesta: "Entrá con tu email y contraseña desde «Iniciar sesión».",
    enlace: { to: "/login", label: "Iniciar sesión" },
    perfiles: ["publico"],
    claves: ["iniciar sesion", "entrar", "login", "ingresar", "loguearme", "acceder"],
  },
  {
    id: "olvide-contrasena",
    pregunta: "Me olvidé la contraseña",
    respuesta: "Pedí un enlace para crear una nueva desde «¿Olvidaste tu contraseña?». Te llega por email en unos minutos.",
    enlace: { to: "/forgot-password", label: "Recuperar contraseña" },
    perfiles: ["publico", "paciente"],
    claves: ["olvide contrasena", "olvide clave", "recuperar contrasena", "no me acuerdo", "resetear", "restablecer", "no puedo entrar"],
  },
  {
    id: "cambiar-contrasena",
    pregunta: "¿Cómo cambio mi contraseña?",
    respuesta: "Abrí el menú con tu nombre (arriba a la derecha) → «Cambiar contraseña».",
    perfiles: ["profesional", "admin", "recepcion", "auditor"],
    claves: ["cambiar contrasena", "cambiar clave", "nueva contrasena", "modificar contrasena"],
  },
  {
    id: "confirmar-email",
    pregunta: "No me llegó el email de confirmación",
    respuesta:
      "Revisá spam y promociones. Si no está, intentá iniciar sesión: ahí vas a poder reenviar el email de confirmación.",
    enlace: { to: "/login", label: "Ir a iniciar sesión" },
    perfiles: ["publico"],
    claves: ["no me llego el mail", "confirmar email", "confirmacion", "verificar cuenta", "reenviar mail", "activar cuenta"],
  },
  {
    id: "notificaciones",
    pregunta: "¿Dónde veo mis avisos?",
    respuesta: "En la campana de arriba a la derecha: turnos nuevos, datos que cargó un paciente, estudios compartidos y más.",
    perfiles: CON_SESION,
    excluir: ["auditor"],
    claves: ["notificaciones", "avisos", "campana", "alertas", "novedades", "mensajes"],
  },
  {
    id: "planes",
    pregunta: "¿Cuánto cuesta Medilu?",
    respuesta: "Para pacientes es gratis. Para clínicas y profesionales, los planes y precios están en Planes.",
    enlace: { to: "/planes", label: "Ver planes" },
    perfiles: ["publico", "paciente", "profesional", "recepcion"],
    claves: ["precio", "planes", "cuanto cuesta", "cuanto sale", "costo", "suscripcion", "es gratis", "tarifa", "abono"],
  },
  {
    id: "baja",
    pregunta: "¿Cómo me doy de baja?",
    respuesta: "Con el «Botón de baja de servicio» (arriba de todo en las páginas públicas) o el de arrepentimiento si contrataste hace menos de 10 días.",
    enlace: { to: "/baja", label: "Botón de baja" },
    perfiles: TODOS,
    claves: ["dar de baja", "baja", "cancelar suscripcion", "borrar cuenta", "eliminar cuenta", "arrepentimiento", "devolucion", "reembolso"],
  },
  {
    id: "ayuda-humana",
    pregunta: "Quiero hablar con una persona",
    respuesta: "Escribile al equipo de Medilu por WhatsApp desde «Ayuda». Te responde una persona.",
    perfiles: TODOS,
    claves: ["hablar con alguien", "persona", "soporte", "ayuda", "contacto", "whatsapp", "telefono de medilu", "reclamo", "problema", "error", "no funciona"],
  },
  {
    id: "elegir-perfil",
    pregunta: "¿Cómo paso de mi panel a mi cuenta de paciente?",
    respuesta:
      "Con la misma cuenta podés ser paciente: en el menú con tu nombre tocá «Cambiar a perfil Paciente» (la primera vez se activa tu perfil de paciente con tus datos). Para volver, abrí «Mi cuenta» arriba y tocá «Cambiar a perfil Profesional».",
    perfiles: ["profesional", "admin", "recepcion", "auditor", "paciente"],
    claves: ["entrar como paciente", "cambiar perfil", "cambio de perfil", "perfil paciente", "mi cuenta de paciente", "sacar turno para mi", "mis propios turnos", "panel de trabajo", "volver al panel", "volver a profesional", "soy paciente tambien"],
  },

  /* ============================ Equipo de salud ============================ */
  {
    id: "horarios",
    pregunta: "¿Cómo cargo mis horarios de atención?",
    respuesta: "En Configuración → Horarios definís los días y franjas en que atendés. Con eso se arma tu agenda para turnos online.",
    pasos: ["Entrá a Configuración.", "Abrí la pestaña Horarios.", "Tocá «Agregar» en el día que quieras (o «Agregar horario» para varios días juntos) y elegí desde y hasta qué hora.", "Para cambiar o borrar una franja, tocala."],
    enlace: { to: "/dashboard/config?tab=horarios", label: "Ir a mis horarios" },
    perfiles: STAFF,
    claves: ["horarios", "horario de atencion", "dias que atiendo", "disponibilidad", "agenda semanal", "franja horaria", "duracion del turno"],
  },
  {
    id: "perfil-profesional",
    pregunta: "¿Cómo edito mi perfil y mi foto?",
    respuesta: "En Configuración → Perfil cambiás tus datos, especialidad y foto. Con «Ver cómo te ven» mirás tu perfil como lo ve un paciente.",
    enlace: { to: "/dashboard/config", label: "Ir a Configuración" },
    perfiles: STAFF,
    claves: ["mi perfil", "foto de perfil", "cambiar foto", "especialidad", "matricula", "biografia", "como me ven", "editar perfil"],
  },
  {
    id: "agenda",
    pregunta: "¿Dónde veo la agenda de turnos?",
    respuesta: "En Turnos: la pestaña Calendario muestra el mes, la semana o el día; Lista muestra los turnos uno debajo del otro.",
    enlace: { to: "/dashboard/turnos", label: "Ir a Turnos" },
    perfiles: AGENDA,
    claves: ["agenda", "calendario", "turnos del dia", "ver turnos", "pacientes de hoy", "turnos de la semana"],
  },
  {
    id: "nuevo-turno",
    pregunta: "¿Cómo le doy un turno a un paciente?",
    respuesta: "En Turnos tocá «Nuevo turno», buscá o cargá al paciente y elegí profesional, día y horario.",
    enlace: { to: "/dashboard/turnos", label: "Ir a Turnos" },
    perfiles: AGENDA,
    claves: ["nuevo turno", "dar turno", "cargar turno", "agendar paciente", "turno telefonico", "reservar para paciente"],
  },
  {
    id: "gestionar-turno-staff",
    pregunta: "¿Cómo reprogramo o cancelo un turno?",
    respuesta:
      "En Turnos, abrí el turno: ahí tenés «Reprogramar», «Cancelar turno», «Marcar atendido», «Marcar ausente» y «Reenviar confirmación».",
    enlace: { to: "/dashboard/turnos", label: "Ir a Turnos" },
    perfiles: AGENDA,
    claves: [
      "reprogramar", "cancelar turno", "mover turno", "cambiar horario turno", "marcar atendido",
      "ausente", "no vino", "reenviar confirmacion", "presente",
    ],
  },
  {
    id: "bloqueos",
    pregunta: "¿Cómo bloqueo días por vacaciones?",
    respuesta: "En Turnos → Bloqueos tocá «Nuevo bloqueo», activá «Todo el día» y elegí desde qué día hasta qué día: en esas fechas no se pueden reservar turnos.",
    enlace: { to: "/dashboard/turnos?tab=bloqueos", label: "Ir a Bloqueos" },
    perfiles: AGENDA,
    claves: ["bloqueo", "bloquear", "vacaciones", "feriado", "no atiendo", "licencia", "cerrar agenda", "dia libre", "congreso"],
  },
  {
    id: "turnos-online",
    pregunta: "¿Cómo activo los turnos online?",
    respuesta:
      "El administrador lo activa en Administración → Clínica. Además cada profesional necesita cargar sus horarios en Configuración → Horarios.",
    enlace: { to: "/dashboard/admin", label: "Ir a Administración" },
    perfiles: ["admin"],
    claves: ["turnos online", "reservas online", "que los pacientes reserven", "aparecer en el buscador", "recibir turnos"],
  },
  {
    id: "registro-clinico",
    pregunta: "¿Cómo cargo una consulta?",
    respuesta: "En Registro clínico → «Buscar paciente», abrí su ficha y completá la nueva consulta. Si es la primera vez, usá «Registrar paciente».",
    enlace: { to: "/dashboard/registro-clinico", label: "Ir a Registro clínico" },
    perfiles: STAFF,
    claves: [
      "cargar consulta", "nueva consulta", "evolucion", "registro clinico", "anotar consulta",
      "historia del paciente", "ficha del paciente", "buscar paciente", "atender",
    ],
  },
  {
    id: "registrar-paciente",
    pregunta: "¿Cómo doy de alta un paciente nuevo?",
    respuesta: "En Registro clínico → «Registrar paciente» cargás sus datos y su primera consulta.",
    enlace: { to: "/dashboard/registro-clinico", label: "Ir a Registro clínico" },
    perfiles: STAFF,
    claves: ["alta paciente", "nuevo paciente", "registrar paciente", "cargar paciente", "agregar paciente", "crear paciente"],
  },
  {
    id: "lista-pacientes",
    pregunta: "¿Dónde veo la lista de mis pacientes?",
    respuesta: "En Registro clínico → «Buscar paciente» está la lista de pacientes, paginada y con buscador por nombre o DNI.",
    enlace: { to: "/dashboard/registro-clinico", label: "Ver pacientes" },
    perfiles: STAFF,
    claves: ["mis pacientes", "lista de pacientes", "listado pacientes", "todos los pacientes", "buscar dni"],
  },
  {
    id: "editar-paciente",
    pregunta: "¿Cómo corrijo los datos de un paciente?",
    respuesta:
      "Abrí al paciente en Registro clínico y tocá «Datos» → «Corregir». Si el paciente ya tiene cuenta, el DNI y el email no se pueden cambiar.",
    enlace: { to: "/dashboard/registro-clinico", label: "Ir a Registro clínico" },
    perfiles: STAFF,
    claves: ["corregir datos", "editar paciente", "cambiar datos paciente", "error en el nombre", "dni mal", "modificar paciente"],
  },
  {
    id: "cobertura-paciente",
    pregunta: "¿Cómo le cargo la obra social a un paciente?",
    respuesta: "Abrí al paciente en Registro clínico y tocá «Cobertura»: elegís la obra social y el número de afiliado.",
    enlace: { to: "/dashboard/registro-clinico", label: "Ir a Registro clínico" },
    perfiles: STAFF,
    claves: ["obra social del paciente", "cobertura paciente", "afiliado", "numero de afiliado", "prepaga paciente", "credencial"],
  },
  {
    id: "obras-sociales-admin",
    pregunta: "¿Cómo cargo las obras sociales de la clínica?",
    respuesta:
      "En Administración → Catálogos → Obras sociales. El sistema ya trae las nacionales; agregá las que trabaja tu clínica y no estén en el listado (con «Dar de baja» sacás las que ya no uses).",
    pasos: [
      "Entrá a Administración.",
      "Abrí la pestaña Catálogos.",
      "En «Obras sociales», buscá o escribí el nombre y agregala.",
    ],
    enlace: { to: "/dashboard/admin?tab=catalogos", label: "Ir a Catálogos" },
    perfiles: ["admin"],
    claves: ["obras sociales", "cargar obra social", "agregar obra social", "prepagas", "catalogo obras sociales", "coberturas clinica"],
  },
  {
    id: "obras-sociales-prof",
    pregunta: "¿Cómo cargo las obras sociales?",
    respuesta:
      "Las obras sociales de la clínica las carga el administrador en Administración → Catálogos. Vos le asignás la cobertura a cada paciente desde Registro clínico → «Cobertura».",
    enlace: { to: "/dashboard/registro-clinico", label: "Ir a Registro clínico" },
    perfiles: ["profesional"],
    excluir: ["admin"],
    claves: ["obras sociales", "cargar obra social", "agregar obra social", "prepagas", "catalogo obras sociales"],
  },
  {
    id: "practicas",
    pregunta: "¿Cómo cargo las prácticas o el nomenclador?",
    respuesta: "En Administración → Catálogos → Prácticas. Podés cargarlas una por una, usar «Cargar lista base» o «Importar CSV».",
    enlace: { to: "/dashboard/admin?tab=catalogos", label: "Ir a Catálogos" },
    perfiles: ["admin"],
    claves: ["practicas", "nomenclador", "codigos de practica", "prestaciones", "importar csv", "catalogo practicas"],
  },
  {
    id: "ficha-obra-social",
    pregunta: "¿Cómo genero la ficha para la obra social?",
    respuesta: "Abrí al paciente en Registro clínico y tocá «Ficha obra social»: elegís cuántas filas de prestaciones lleva y descargás el PDF.",
    enlace: { to: "/dashboard/registro-clinico", label: "Ir a Registro clínico" },
    perfiles: STAFF,
    claves: ["ficha obra social", "planilla obra social", "formulario obra social", "prestaciones pdf", "facturar obra social", "orden"],
  },
  {
    id: "pedir-datos-link",
    pregunta: "¿Cómo hago que el paciente cargue sus datos?",
    respuesta:
      "En Registro clínico → «Pedir datos por link» le mandás un link para que complete sus datos personales antes de la consulta. Te avisa la campana cuando lo hace.",
    enlace: { to: "/dashboard/registro-clinico", label: "Ir a Registro clínico" },
    perfiles: STAFF,
    claves: ["pedir datos", "link al paciente", "que el paciente complete", "formulario paciente", "datos por link", "mandar link"],
  },
  {
    id: "enviar-acceso",
    pregunta: "¿Cómo le doy acceso a Medilu a un paciente?",
    respuesta:
      "Abrí al paciente en Registro clínico y tocá «Enviar acceso»: le llega por email, o le pasás un código. Así ve su historia, estudios y turnos.",
    enlace: { to: "/dashboard/registro-clinico", label: "Ir a Registro clínico" },
    perfiles: STAFF,
    claves: ["enviar acceso", "invitar paciente", "cuenta del paciente", "acceso paciente", "que el paciente entre"],
  },
  {
    id: "responsables",
    pregunta: "¿Cómo cargo al padre o madre de un menor?",
    respuesta: "Abrí al paciente menor en Registro clínico y tocá «Responsables»: cargás el email del adulto y lo ve en su Mi familia.",
    enlace: { to: "/dashboard/registro-clinico", label: "Ir a Registro clínico" },
    perfiles: STAFF,
    claves: ["responsable", "padre", "madre", "tutor", "menor", "nino", "hijo del paciente"],
  },
  {
    id: "odontograma",
    pregunta: "¿Dónde está el odontograma?",
    respuesta: "En la ficha del paciente (Registro clínico) está el odontograma por caras, con estados realizado/pendiente y dentición temporal.",
    enlace: { to: "/dashboard/registro-clinico", label: "Ir a Registro clínico" },
    perfiles: STAFF,
    claves: ["odontograma", "dientes", "piezas dentales", "caries", "dentadura", "odontologia"],
  },
  {
    id: "pediatria",
    pregunta: "¿Dónde cargo peso, talla y vacunas?",
    respuesta:
      "En la ficha de un paciente pediátrico (Registro clínico) está el panel de pediatría: crecimiento con curvas OMS, vacunas, desarrollo, perinatal y dosis por peso.",
    enlace: { to: "/dashboard/registro-clinico", label: "Ir a Registro clínico" },
    perfiles: STAFF,
    claves: ["pediatria", "curvas", "percentil", "peso", "talla", "vacunas", "crecimiento", "desarrollo", "perinatal", "dosis"],
  },
  {
    id: "dictado",
    pregunta: "¿Puedo dictar la consulta por voz?",
    respuesta: "Sí: en Registro clínico cada campo de la consulta tiene un micrófono. Tocalo, hablá y el texto se escribe solo.",
    enlace: { to: "/dashboard/registro-clinico", label: "Ir a Registro clínico" },
    perfiles: STAFF,
    claves: ["dictado", "dictar", "voz", "microfono", "hablar en vez de escribir"],
  },
  {
    id: "descargar-hc-paciente",
    pregunta: "¿Cómo descargo la historia clínica de un paciente?",
    respuesta: "Abrí al paciente en Registro clínico y tocá «Descargar PDF». Para compartírsela, usá «Compartir con el paciente».",
    enlace: { to: "/dashboard/registro-clinico", label: "Ir a Registro clínico" },
    perfiles: STAFF,
    claves: ["descargar historia", "pdf historia", "imprimir historia", "compartir historia", "exportar paciente"],
  },
  {
    id: "historias-export",
    pregunta: "¿Cómo exporto o importo historias clínicas?",
    respuesta: "En la sección Historias (menú «Más») podés exportar e importar historias clínicas.",
    enlace: { to: "/dashboard/historias", label: "Ir a Historias" },
    perfiles: STAFF,
    claves: ["exportar historias", "importar historias", "migrar pacientes", "backup", "respaldo", "traer pacientes de otro sistema"],
  },
  {
    id: "estudios-staff",
    pregunta: "¿Dónde veo los estudios de mis pacientes?",
    respuesta:
      "En Estudios (menú «Más»): en «Pacientes» le cargás estudios a un paciente y en «Compartidos conmigo» ves los que te compartieron.",
    enlace: { to: "/dashboard/estudios", label: "Ir a Estudios" },
    perfiles: STAFF,
    claves: ["estudios", "estudios del paciente", "estudios compartidos", "cargar estudio", "subir estudio", "resultados", "analisis"],
  },
  {
    id: "certificados-staff",
    pregunta: "¿Cómo hago un certificado?",
    respuesta: "En Certificados (menú «Más»): «Generar» arma el certificado y «Subir foto» guarda uno hecho a mano. El paciente lo ve en su cuenta.",
    enlace: { to: "/dashboard/certificados", label: "Ir a Certificados" },
    perfiles: STAFF,
    feature: "certificados",
    claves: ["certificado", "hacer certificado", "emitir certificado", "constancia", "reposo", "justificativo", "apto fisico"],
  },
  {
    id: "pedidos-hc",
    pregunta: "¿Dónde veo los pedidos de copia de historia clínica?",
    respuesta: "En Pedidos de HC (menú «Más»). Hay que entregarlas en 48 horas; si nadie lo hace, Medilu la entrega sola.",
    enlace: { to: "/dashboard/pedidos-hc", label: "Ir a Pedidos de HC" },
    perfiles: STAFF,
    claves: ["pedidos de historia", "pedido de copia", "solicitud de historia", "entregar historia", "pedidos hc", "ley 26529"],
  },
  {
    id: "autorizaciones",
    pregunta: "¿Cómo pido una autorización previa?",
    respuesta:
      "En Autorizaciones (menú «Más») o desde la ficha del paciente con «Solicitar autorización». La auditoría la revisa y te responde.",
    enlace: { to: "/dashboard/autorizaciones", label: "Ir a Autorizaciones" },
    perfiles: STAFF,
    feature: "autorizaciones",
    claves: ["autorizacion", "autorizar practica", "autorizacion previa", "pedir autorizacion", "aprobacion obra social"],
  },
  {
    id: "auditoria",
    pregunta: "¿Dónde está la auditoría médica?",
    respuesta: "En Auditoría: Bandeja de registros a revisar, Autorizaciones, Asistencia, Bitácora y Resumen.",
    enlace: { to: "/dashboard/auditoria", label: "Ir a Auditoría" },
    perfiles: ["auditor", "admin"],
    feature: "auditoria",
    claves: ["auditoria", "auditar", "observaciones", "bandeja", "bitacora", "revisar registros", "asistencia"],
  },
  {
    id: "datos-clinica",
    pregunta: "¿Cómo cambio la dirección o la descripción de la clínica?",
    respuesta: "En Administración → Clínica editás la dirección y la descripción que ven los pacientes al reservar.",
    enlace: { to: "/dashboard/admin", label: "Ir a Administración" },
    perfiles: ["admin"],
    claves: ["datos de la clinica", "direccion clinica", "descripcion clinica", "nombre de la clinica", "editar clinica", "ubicacion"],
  },
  {
    id: "equipo",
    pregunta: "¿Cómo sumo a alguien a mi equipo?",
    respuesta:
      "En Administración → Códigos generás un código de activación (profesional, recepción o auditoría) y se lo pasás. En la pestaña Equipo ves y gestionás a quienes ya están.",
    enlace: { to: "/dashboard/admin?tab=codigos", label: "Ir a Códigos" },
    perfiles: ["admin"],
    claves: [
      "sumar profesional", "invitar", "agregar medico", "equipo", "codigo de activacion", "codigos",
      "agregar recepcionista", "agregar secretaria", "quitar profesional", "permisos",
    ],
  },
  {
    id: "plan-clinica",
    pregunta: "¿Dónde veo y pago el plan de la clínica?",
    respuesta: "En Plan (menú «Más»): qué incluye, cuánto estás usando y cómo cambiarlo o renovarlo.",
    enlace: { to: "/dashboard/plan", label: "Ir a Plan" },
    perfiles: ["admin"],
    claves: ["plan", "pagar", "suscripcion", "renovar", "cambiar plan", "factura", "prueba gratis", "vencimiento", "precio"],
  },
  {
    id: "funcion-plan",
    pregunta: "No veo una sección del menú",
    respuesta:
      "Algunas secciones (Certificados, Autorizaciones, Auditoría) dependen del plan de la clínica, y la recepción solo ve Turnos. Si te falta algo, consultalo con el administrador.",
    perfiles: ["profesional", "recepcion", "auditor"],
    excluir: ["admin"],
    claves: ["no veo", "no aparece", "falta seccion", "no tengo acceso", "bloqueado", "no me deja"],
  },
  {
    id: "cambiar-clinica",
    pregunta: "¿Cómo cambio de clínica?",
    respuesta: "Si trabajás en varias, abrí el menú con tu nombre → «Cambiar de clínica».",
    enlace: { to: "/seleccionar-clinica?cambiar=1", label: "Cambiar de clínica" },
    perfiles: ["profesional", "admin", "recepcion", "auditor"],
    claves: ["cambiar de clinica", "otra clinica", "varias clinicas", "elegir clinica"],
  },
  {
    id: "sumarse-clinica",
    pregunta: "¿Cómo me sumo a otra clínica o abro mi consultorio?",
    respuesta:
      "En el menú con tu nombre: «Sumarme a otra clínica» (con el código que te da su admin) o «Crear mi consultorio» (14 días gratis, sin afectar las clínicas donde ya estás).",
    perfiles: STAFF,
    claves: ["sumarme a otra clinica", "unirme", "crear consultorio", "mi consultorio", "consultorio propio", "atender por mi cuenta"],
  },
]

/** Preguntas sugeridas al abrir el chat, por perfil (ids de CONOCIMIENTO). */
export const SUGERENCIAS: Record<Perfil, string[]> = {
  publico: ["pedir-turno", "crear-cuenta", "registro-profesional", "olvide-contrasena"],
  paciente: ["mis-estudios", "pedir-turno", "mi-historia", "mi-familia"],
  profesional: ["registro-clinico", "horarios", "obras-sociales-prof", "estudios-staff"],
  admin: ["obras-sociales-admin", "equipo", "horarios", "plan-clinica"],
  recepcion: ["nuevo-turno", "gestionar-turno-staff", "bloqueos", "agenda"],
  auditor: ["auditoria", "cambiar-clinica", "cambiar-contrasena"],
}
