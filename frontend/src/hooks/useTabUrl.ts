import { useSearchParams } from "react-router-dom"

/**
 * Pestaña pedida por la URL (?tab=…), si es una de las válidas; si no, la por defecto.
 * Permite enlazar directo a una pestaña (p. ej. Lu → /dashboard/admin?tab=catalogos).
 */
export function useTabUrl<T extends string>(validas: readonly T[], porDefecto: T): T {
  const [params] = useSearchParams()
  const t = params.get("tab")
  return validas.includes(t as T) ? (t as T) : porDefecto
}
