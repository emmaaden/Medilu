import { Link } from "react-router-dom"
import { Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { FamiliaSesion } from "@/lib/familia"

// Fase AC: franja fija arriba del header mientras un responsable ve la cuenta de un
// menor a su cargo. Todo lo de "Mi cuenta" (turnos, historia, estudios) es de esa persona.
export function FamiliaBanner({ familia }: { familia: FamiliaSesion | null | undefined }) {
  if (!familia) return null
  return (
    <div className="bg-secondary text-secondary-foreground">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-1.5 text-sm sm:px-6">
        <p className="flex min-w-0 items-center gap-2">
          <Users className="size-4 shrink-0" aria-hidden />
          <span className="truncate">
            Estás viendo la cuenta de <strong className="font-semibold">{familia.nombre}</strong>
          </span>
        </p>
        <Button asChild size="sm" variant="outline" className="h-7">
          <Link to="/mi-familia">Cambiar</Link>
        </Button>
      </div>
    </div>
  )
}
