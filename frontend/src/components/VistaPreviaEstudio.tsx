import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Download, ExternalLink, FileWarning, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { api } from "@/lib/api"

/** Lo mínimo de un estudio para previsualizarlo (paciente o profesional). */
export type EstudioPrevia = {
  id: number
  titulo: string
  esImagen: boolean
  archivoNombre: string | null
}

/**
 * Baja el archivo de un estudio. El backend firma la URL con
 * Content-Disposition: attachment (?descargar=1), así que no se va de la página.
 */
export async function descargarEstudio(id: number) {
  const { url } = await api.get<{ url: string }>(`/estudios/${id}/descargar?descargar=1`)
  const a = document.createElement("a")
  a.href = url
  a.rel = "noopener"
  document.body.appendChild(a)
  a.click()
  a.remove()
}

/**
 * Fase AI: vista previa de un estudio (imagen o PDF) en un diálogo. La URL firmada
 * dura poco (backend: SIGNED_TTL), así que se pide cada vez que se abre.
 */
export function VistaPreviaEstudio({
  estudio,
  onOpenChange,
}: {
  estudio: EstudioPrevia | null
  onOpenChange: (open: boolean) => void
}) {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const [descargando, setDescargando] = useState(false)

  useEffect(() => {
    setUrl(null)
    setError(false)
    if (!estudio) return
    let vigente = true
    api
      .get<{ url: string }>(`/estudios/${estudio.id}/descargar`)
      .then((d) => vigente && setUrl(d.url))
      .catch(() => vigente && setError(true))
    return () => {
      vigente = false
    }
  }, [estudio])

  async function descargar() {
    if (!estudio) return
    setDescargando(true)
    try {
      await descargarEstudio(estudio.id)
    } catch {
      toast.error("No se pudo descargar el estudio.")
    } finally {
      setDescargando(false)
    }
  }

  return (
    <Dialog open={!!estudio} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[95dvh] flex-col gap-4 sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="break-words pr-6">{estudio?.titulo}</DialogTitle>
          {estudio?.archivoNombre && (
            <DialogDescription className="truncate">{estudio.archivoNombre}</DialogDescription>
          )}
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border bg-muted/40">
          {error ? (
            <div className="grid h-[60dvh] place-items-center p-6 text-center">
              <div>
                <FileWarning className="mx-auto size-8 text-muted-foreground" />
                <p className="mt-2 text-sm text-muted-foreground">
                  No se pudo cargar la vista previa.
                </p>
              </div>
            </div>
          ) : !url ? (
            <Skeleton className="h-[70dvh] w-full rounded-lg" />
          ) : estudio?.esImagen ? (
            <img
              src={url}
              alt={estudio.titulo}
              className="mx-auto max-h-[70dvh] w-auto object-contain"
            />
          ) : (
            <iframe
              src={url}
              title={`Vista previa de ${estudio?.titulo ?? "estudio"}`}
              className="h-[70dvh] w-full rounded-lg bg-background"
            />
          )}
        </div>
        {!estudio?.esImagen && url && (
          <p className="-mt-2 text-xs text-muted-foreground">
            ¿No se ve? Algunos celulares no muestran PDFs acá: abrilo en una pestaña nueva o
            descargalo.
          </p>
        )}

        <DialogFooter className="gap-2">
          {url && (
            <Button variant="outline" asChild>
              <a href={url} target="_blank" rel="noopener noreferrer">
                <ExternalLink /> Abrir en pestaña nueva
              </a>
            </Button>
          )}
          <Button onClick={descargar} disabled={descargando}>
            {descargando ? <Loader2 className="animate-spin" /> : <Download />}
            Descargar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
