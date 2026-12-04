/** Texto en minúsculas y sin tildes, para buscar "diagnostico" y encontrar "Diagnóstico". */
export function normalizar(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
}

/** true si `q` (ya normalizado) aparece en alguno de los textos. Sin `q`, todo coincide. */
export function coincide(q: string, ...textos: (string | null | undefined)[]) {
  if (!q) return true
  return normalizar(textos.filter(Boolean).join(" ")).includes(q)
}
