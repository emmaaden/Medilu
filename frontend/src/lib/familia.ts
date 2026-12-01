import { api } from "@/lib/api"

// Fase AC: gestión familiar (ver backend/utils/familia.js).

export type Parentesco = "madre" | "padre" | "tutor" | "otro"

export const PARENTESCO_LABEL: Record<Parentesco, string> = {
  madre: "Madre",
  padre: "Padre",
  tutor: "Tutor/a",
  otro: "Otro",
}

export const PARENTESCO_OPCIONES = (Object.keys(PARENTESCO_LABEL) as Parentesco[]).map((value) => ({
  value,
  label: PARENTESCO_LABEL[value],
}))

/** Cuenta de un menor elegida en la sesión. */
export type FamiliaSesion = { menorAuthId: string; nombre: string }

export type Dependiente = {
  authId: string
  nombre: string
  dni: string
  fechaNacimiento: string
  clinicas: string[]
  parentesco: Parentesco | null
  desvinculacion: { email: string; venceEn: string } | null
}

export type ResumenFamilia = {
  tengoFicha: boolean
  viendo: { authId: string; nombre: string } | null
  dependientes: Dependiente[]
}

export type Responsable = {
  email: string | null
  nombre: string | null
  parentesco: Parentesco | null
  soyYo?: boolean
}

/** Responsable que carga el profesional al dar de alta a un menor. */
export type ResponsableAlta = { email: string; parentesco: Parentesco | "" }
export const RESPONSABLE_VACIO: ResponsableAlta = { email: "", parentesco: "" }

/** Resultado de sumar un responsable. */
export type ResultadoResponsable = {
  email: string
  estado: "creada" | "vinculado" | "ya_vinculado" | "error"
  mailEnviado?: boolean
  mailEnCurso?: boolean
  claveTemporal?: string
  error?: string
}

/** Cuenta del alta de un menor (estado "gestionada"). */
export type CuentaFamilia = {
  estado: "gestionada"
  reutilizada: boolean
  responsables: ResultadoResponsable[]
}

/** Pasa a la cuenta de un menor (o vuelve a la propia con null) y recarga. */
export async function verCuentaDe(menor: string | null, destino = "/mis-turnos") {
  await api.post("/api/familia/actuar", { menor })
  // Recarga completa: todo el estado de sesión del cliente se arma de nuevo.
  window.location.assign(destino)
}

export function parentescoPayload(r: ResponsableAlta) {
  return { email: r.email.trim(), ...(r.parentesco ? { parentesco: r.parentesco } : {}) }
}
