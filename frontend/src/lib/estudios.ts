/**
 * Estudios (Fase I + Fase AG): tipos y formato compartidos entre "Mis estudios" del
 * paciente y la página de estudios del panel del profesional.
 */

export type CategoriaId = "laboratorio" | "imagen" | "informe" | "receta" | "otro"

export const CATEGORIAS: { id: CategoriaId; label: string }[] = [
  { id: "laboratorio", label: "Laboratorio" },
  { id: "imagen", label: "Imagen / Radiografía" },
  { id: "informe", label: "Informe" },
  { id: "receta", label: "Receta" },
  { id: "otro", label: "Otro" },
]

export const CATEGORIA_LABEL: Record<CategoriaId, string> = Object.fromEntries(
  CATEGORIAS.map((c) => [c.id, c.label])
) as Record<CategoriaId, string>

/** Quién cargó el estudio, si no lo subió el paciente (Fase AG). */
export type CargadoPor = {
  profesionalNombre: string | null
  clinicaNombre: string | null
}

/** Mismo tope que el backend (multer). */
export const MAX_BYTES_ESTUDIO = 10 * 1024 * 1024

export function formatSize(bytes: number | null) {
  if (!bytes) return ""
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** "Dr. X · Clínica Y" (lo que haya). */
export function textoCargadoPor(c: CargadoPor) {
  return [c.profesionalNombre, c.clinicaNombre].filter(Boolean).join(" · ") || "tu profesional"
}
