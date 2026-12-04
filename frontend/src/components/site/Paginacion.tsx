import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "cn"

/**
 * "N resultados · página X de Y" con Anterior / Siguiente. Sirve para listas
 * paginadas en el servidor (Auditoría) o en el navegador (Mi historia).
 */
export function Paginacion({
  page,
  total,
  pageSize,
  onPage,
  unidad = ["resultado", "resultados"],
  className,
}: {
  page: number
  total: number
  pageSize: number
  onPage: (p: number) => void
  /** Singular y plural de lo que se cuenta: ["consulta", "consultas"]. */
  unidad?: [string, string]
  className?: string
}) {
  const paginas = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 pt-4 text-sm text-muted-foreground",
        className
      )}
    >
      <span aria-live="polite">
        {total} {total === 1 ? unidad[0] : unidad[1]} · página {page} de {paginas}
      </span>
      {paginas > 1 && (
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            <ChevronLeft /> Anterior
          </Button>
          <Button variant="outline" size="sm" disabled={page >= paginas} onClick={() => onPage(page + 1)}>
            Siguiente <ChevronRight />
          </Button>
        </div>
      )}
    </div>
  )
}
