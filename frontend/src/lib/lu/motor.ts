/**
 * Motor de Lu: entiende la pregunta comparando palabras con la base de conocimiento.
 * Es todo local (sin servidor ni IA): normaliza el texto, descarta palabras vacías y
 * puntúa cada entrada por las frases clave que coinciden, tolerando plurales y
 * conjugaciones ("cargo", "cargar", "cargue" coinciden por raíz).
 */
import type { CurrentUser } from "@/hooks/useUser"
import { tieneFeature } from "@/lib/planes"
import { CONOCIMIENTO, SUGERENCIAS, type Entrada, type Perfil } from "./conocimiento"

/** Perfiles de la persona: el admin también es profesional. */
export function perfilesDe(user: CurrentUser | null | undefined): Perfil[] {
  if (!user) return ["publico"]
  if (user.role === "paciente") return ["paciente"]
  if (user.rol === "recepcion") return ["recepcion"]
  if (user.rol === "auditor") return ["auditor"]
  if (user.esAdmin) return ["admin", "profesional"]
  if (user.role === "profesional") return ["profesional"]
  // Sesión sin perfil elegido todavía (staff + paciente): lo general de cuenta.
  return ["paciente"]
}

const VACIAS = new Set(
  (
    "a al algo como con cual cuales de del donde el ella en es esa ese esta este esto hay " +
    "la las le les lo los me mi mis necesito no o para pero por puedo puede que quiero se si " +
    "sin su sus te tengo tu tus un una uno unos unas y ya hacer hago hace ver veo encuentro " +
    "encontrar busco buscar esta estan quisiera saber favor hola donde"
  ).split(" ")
)

/** Minúsculas, sin tildes ni signos. */
export function normalizar(texto: string) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ñ\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function palabras(texto: string) {
  return normalizar(texto)
    .split(" ")
    .filter((p) => p.length > 1 && !VACIAS.has(p))
}

// Terminaciones de plural y conjugación, de la más larga a la más corta.
const SUFIJOS = [
  "aciones", "acion", "iendo", "ando", "ados", "adas", "idos", "idas",
  "ado", "ada", "ido", "ida", "ar", "er", "ir", "as", "es", "os", "an", "en", "a", "e", "o", "s",
]

/** Raíz aproximada: "cargo", "cargar" y "cargas" quedan en "carg"; "estudios" en "estudi". */
function raiz(p: string) {
  const suf = SUFIJOS.find((s) => p.endsWith(s) && p.length - s.length >= 3)
  const r = suf ? p.slice(0, -suf.length) : p
  return r.slice(0, 6)
}

function coincide(a: string, b: string) {
  return a === b || raiz(a) === raiz(b)
}

type Indexada = { entrada: Entrada; claves: string[][]; titulo: string[] }

const INDICE: Indexada[] = CONOCIMIENTO.map((entrada) => ({
  entrada,
  claves: entrada.claves.map(palabras).filter((c) => c.length > 0),
  titulo: palabras(entrada.pregunta),
}))

function aplica(e: Entrada, perfiles: Perfil[]) {
  if (e.excluir?.some((p) => perfiles.includes(p))) return false
  return e.perfiles.some((p) => perfiles.includes(p))
}

function puntuar(idx: Indexada, consulta: string[]) {
  const tiene = (p: string) => consulta.some((q) => coincide(q, p))
  let puntos = 0
  // Las palabras sueltas de frases incompletas suman una sola vez cada una: si no, una
  // entrada con muchas claves que repiten "clinica" le gana a la que de verdad coincide.
  const sueltas = new Set<string>()
  for (const clave of idx.claves) {
    const hits = clave.filter(tiene)
    if (hits.length === clave.length) puntos += 1 + clave.length * 1.5 // frase completa
    else hits.forEach((h) => sueltas.add(raiz(h)))
  }
  puntos += sueltas.size * 0.6
  puntos += idx.titulo.filter(tiene).length * 0.5
  return puntos
}

export type Resultado = {
  entrada: Entrada
  /** Otras entradas que también podrían ser lo que busca. */
  parecidas: Entrada[]
}

/** Busca la mejor respuesta para el perfil. Devuelve null si nada coincide lo suficiente. */
export function responder(pregunta: string, perfiles: Perfil[]): Resultado | null {
  const consulta = palabras(pregunta)
  if (!consulta.length) return null
  const puntuadas = INDICE.filter((i) => aplica(i.entrada, perfiles))
    .map((i) => ({ entrada: i.entrada, puntos: puntuar(i, consulta) }))
    .filter((r) => r.puntos >= 1.2)
    .sort((a, b) => b.puntos - a.puntos)
  if (!puntuadas.length) return null
  const [mejor, ...resto] = puntuadas
  return {
    entrada: mejor.entrada,
    parecidas: resto
      .filter((r) => r.puntos >= mejor.puntos * 0.5)
      .slice(0, 3)
      .map((r) => r.entrada),
  }
}

/** Aviso cuando la función depende del plan y la clínica no la tiene. */
export function avisoPlan(e: Entrada, user: CurrentUser | null | undefined) {
  if (!e.feature || !user || user.role === "paciente") return null
  return tieneFeature(user.plan, e.feature)
    ? null
    : "Esta función no está incluida en el plan actual de tu clínica."
}

export function sugerenciasPara(perfiles: Perfil[]): Entrada[] {
  const ids = SUGERENCIAS[perfiles[0]] ?? []
  return ids
    .map((id) => CONOCIMIENTO.find((e) => e.id === id))
    .filter((e): e is Entrada => !!e && aplica(e, perfiles))
}

/** Charla corta: saludos, agradecimientos y "¿quién sos?". */
export function charla(pregunta: string): string | null {
  const t = normalizar(pregunta)
  if (/^(hola|buenas|buen dia|buenos dias|buenas tardes|buenas noches|hey|que tal)\b/.test(t) && t.split(" ").length <= 3)
    return "¡Hola! Contame qué querés hacer o qué estás buscando y te digo dónde está."
  if (/\b(gracias|genial|perfecto|excelente|buenisimo|joya|listo)\b/.test(t) && t.split(" ").length <= 4)
    return "¡De nada! Si necesitás algo más, acá estoy."
  if (/\b(chau|adios|hasta luego|nos vemos)\b/.test(t)) return "¡Hasta luego! Cuidate."
  if (/\b(quien sos|que sos|como te llamas|sos un bot|sos humana|sos real)\b/.test(t))
    return "Soy Lu, la asistente de Medilu. No soy una persona: te ayudo a encontrar cosas dentro de la app. Si necesitás hablar con alguien, tocá «Ayuda»."
  return null
}
