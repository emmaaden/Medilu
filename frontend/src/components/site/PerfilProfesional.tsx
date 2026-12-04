import { ArrowRight, BadgeCheck, MapPin } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { cn } from "cn"

/** Fase AF: clínica donde atiende un profesional (para elegir dónde sacar turno). */
export type ClinicaDeProfesional = { slug: string; nombre: string; direccion: string | null }

/**
 * Fase AF: perfil público del profesional. Con el perfil oculto (`perfilPublico` false)
 * el backend no manda foto, matrícula ni "Sobre mí": solo nombre y especialidades.
 */
export type ProfesionalPublico = {
  id: number
  nombre: string
  especialidades: string[]
  foto: string | null
  matricula: string | null
  sobreMi: string | null
  perfilPublico: boolean
  clinicas: ClinicaDeProfesional[]
}

const mapsUrl = (direccion: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion)}`

function iniciales(nombre: string) {
  return (
    nombre
      .split(/\s+/)
      .filter(Boolean)
      .map((s) => s[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  )
}

/** Foto del profesional, o sus iniciales si no tiene (o si ocultó su perfil). */
export function AvatarProfesional({
  nombre,
  foto,
  className,
}: {
  nombre: string
  foto: string | null | undefined
  className?: string
}) {
  return (
    <Avatar className={cn("size-12", className)}>
      {foto && <AvatarImage src={foto} alt="" />}
      <AvatarFallback className="bg-primary/10 font-semibold text-primary">{iniciales(nombre)}</AvatarFallback>
    </Avatar>
  )
}

/** Cabecera y datos del perfil. Se usa en el panel de la reserva y en la vista previa de Configuración. */
export function PerfilProfesionalContenido({
  prof,
}: {
  prof: Pick<ProfesionalPublico, "nombre" | "especialidades" | "foto" | "matricula" | "sobreMi" | "perfilPublico">
}) {
  return (
    <div className="grid gap-5">
      <div className="flex items-center gap-4">
        <AvatarProfesional nombre={prof.nombre} foto={prof.foto} className="size-20 text-xl" />
        <div className="min-w-0">
          <p className="text-lg font-semibold break-words">{prof.nombre}</p>
          {prof.matricula && (
            <p className="mt-0.5 inline-flex items-center gap-1 text-sm text-muted-foreground">
              <BadgeCheck className="size-4 text-primary" /> Mat. {prof.matricula}
            </p>
          )}
        </div>
      </div>

      {prof.especialidades.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {prof.especialidades.map((e) => (
            <Badge key={e} variant="secondary" className="font-normal">
              {e}
            </Badge>
          ))}
        </div>
      )}

      {prof.sobreMi && (
        <div>
          <h3 className="text-sm font-medium">Sobre mí</h3>
          <p className="mt-1 text-sm break-words whitespace-pre-line text-muted-foreground">{prof.sobreMi}</p>
        </div>
      )}
    </div>
  )
}

/**
 * Panel lateral con el perfil del profesional y las clínicas donde atiende. Con
 * `onElegir`, cada clínica tiene su botón para sacar turno ahí.
 */
export function PerfilProfesionalSheet({
  prof,
  onClose,
  onElegir,
  clinicaActual,
}: {
  prof: ProfesionalPublico | null
  onClose: () => void
  onElegir?: (clinicaSlug: string) => void
  /** Si ya se está reservando en una clínica, se marca y se ofrece reservar ahí. */
  clinicaActual?: string
}) {
  return (
    <Sheet open={!!prof} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Perfil profesional</SheetTitle>
          <SheetDescription>
            {prof && prof.clinicas.length > 1
              ? "Elegí en qué clínica querés atenderte."
              : "Revisá sus datos antes de sacar el turno."}
          </SheetDescription>
        </SheetHeader>

        {prof && (
          <div className="grid gap-6 px-4 pb-8">
            <PerfilProfesionalContenido prof={prof} />

            {prof.clinicas.length > 0 && (
              <div>
                <h3 className="text-sm font-medium">
                  {prof.clinicas.length === 1 ? "Atiende en" : `Atiende en ${prof.clinicas.length} clínicas`}
                </h3>
                <ul className="mt-2 grid gap-2">
                  {prof.clinicas.map((c) => {
                    const actual = c.slug === clinicaActual
                    return (
                      <li
                        key={c.slug}
                        className={cn(
                          "rounded-lg border border-border p-3",
                          actual && "border-primary/60 bg-primary/5"
                        )}
                      >
                        <p className="font-medium break-words">{c.nombre}</p>
                        {c.direccion ? (
                          <a
                            href={mapsUrl(c.direccion)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 flex w-fit items-start gap-1.5 text-sm text-primary underline-offset-4 hover:underline"
                          >
                            <MapPin className="mt-0.5 size-4 shrink-0" />
                            <span className="min-w-0 break-words">{c.direccion}</span>
                            <span className="sr-only"> (abre Google Maps)</span>
                          </a>
                        ) : (
                          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                            <MapPin className="size-4" /> Dirección no informada
                          </p>
                        )}
                        {onElegir && (
                          <div className="mt-3">
                            <Button
                              size="sm"
                              variant={actual || prof.clinicas.length === 1 ? "default" : "outline"}
                              className="w-full sm:w-auto"
                              onClick={() => onElegir(c.slug)}
                            >
                              {prof.clinicas.length > 1 ? "Sacar turno acá" : "Sacar turno"} <ArrowRight />
                            </Button>
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
