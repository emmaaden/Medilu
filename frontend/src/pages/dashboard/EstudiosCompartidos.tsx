import { useEffect, useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import {
  Loader2,
  Download,
  FolderHeart,
  Image as ImageIcon,
  FileText,
  User,
  Eye,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Container } from "@/components/site/Section"
import { api } from "@/lib/api"
import { SkeletonTarjetas } from "@/components/site/Skeletons"
import { EstudiosPaciente } from "@/components/dashboard/EstudiosPaciente"
import { VistaPreviaEstudio, descargarEstudio } from "@/components/VistaPreviaEstudio"
import { CATEGORIA_LABEL, formatSize, type CategoriaId } from "@/lib/estudios"

type EstudioCompartido = {
  id: number
  titulo: string
  descripcion: string | null
  categoria: CategoriaId
  fechaEstudio: string | null
  archivoNombre: string | null
  archivoSize: number | null
  esImagen: boolean
  pacienteNombre: string | null
  subidoEn: string
  compartidoEn: string | null
}

function formatFecha(iso: string | null) {
  if (!iso) return ""
  try {
    return new Date(iso).toLocaleDateString("es-AR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
  } catch {
    return iso
  }
}

type Pestana = "pacientes" | "compartidos"

/**
 * Estudios del panel del profesional:
 * - Pacientes (Fase AG): cargarle estudios a un paciente de la clínica.
 * - Compartidos conmigo (Fase I): los que los pacientes eligieron compartir.
 * La pestaña vive en la URL (?tab=) y el paciente elegido en ?dni=.
 */
export default function Estudios() {
  const [params, setParams] = useSearchParams()
  const tab: Pestana = params.get("tab") === "compartidos" ? "compartidos" : "pacientes"

  function cambiarTab(v: string) {
    const p = new URLSearchParams(params)
    if (v === "compartidos") p.set("tab", "compartidos")
    else p.delete("tab")
    setParams(p, { replace: true })
  }

  return (
    <Container className="py-8 sm:py-12">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold sm:text-3xl">Estudios</h1>
        <p className="mt-1 text-muted-foreground">
          Cargale estudios a tus pacientes y mirá los que te compartieron.
        </p>
      </div>

      <Tabs value={tab} onValueChange={cambiarTab}>
        <TabsList>
          <TabsTrigger value="pacientes">Pacientes</TabsTrigger>
          <TabsTrigger value="compartidos">Compartidos conmigo</TabsTrigger>
        </TabsList>
        <TabsContent value="pacientes" className="mt-6">
          <EstudiosPaciente />
        </TabsContent>
        <TabsContent value="compartidos" className="mt-6">
          <CompartidosConmigo />
        </TabsContent>
      </Tabs>
    </Container>
  )
}

function CompartidosConmigo() {
  const [estudios, setEstudios] = useState<EstudioCompartido[] | null>(null)
  const [descargando, setDescargando] = useState<number | null>(null)
  const [previa, setPrevia] = useState<EstudioCompartido | null>(null)

  useEffect(() => {
    api
      .get<{ estudios: EstudioCompartido[] }>("/estudios/compartidos-conmigo")
      .then((d) => setEstudios(d.estudios || []))
      .catch(() => {
        toast.error("No se pudieron cargar los estudios compartidos.")
        setEstudios([])
      })
  }, [])

  // Agrupa por paciente para lectura tipo bandeja.
  const grupos = useMemo(() => {
    const map = new Map<string, EstudioCompartido[]>()
    for (const e of estudios || []) {
      const k = e.pacienteNombre || "Paciente"
      if (!map.has(k)) map.set(k, [])
      map.get(k)!.push(e)
    }
    return Array.from(map.entries())
  }, [estudios])

  async function descargar(e: EstudioCompartido) {
    setDescargando(e.id)
    try {
      await descargarEstudio(e.id)
    } catch {
      toast.error("No se pudo descargar el estudio.")
    } finally {
      setDescargando(null)
    }
  }

  return (
    <>
      <p className="mb-4 text-sm text-muted-foreground">
        Estudios que tus pacientes eligieron compartir con vos.
      </p>

      {estudios === null ? (
        <SkeletonTarjetas />
      ) : estudios.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center">
            <FolderHeart className="mx-auto mb-3 size-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Todavía no te compartieron estudios.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-8">
          {grupos.map(([paciente, items]) => (
            <section key={paciente}>
              <h2 className="mb-3 flex items-center gap-2 font-semibold">
                <User className="size-4 text-muted-foreground" />
                {paciente}
                <Badge variant="secondary" className="font-normal">
                  {items.length}
                </Badge>
              </h2>
              <ul className="space-y-3">
                {items.map((e) => (
                  <li key={e.id}>
                    <Card>
                      <CardContent className="flex flex-wrap items-center gap-4 p-4">
                        <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                          {e.esImagen ? (
                            <ImageIcon className="size-5" />
                          ) : (
                            <FileText className="size-5" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-2 font-medium">
                            <span className="truncate">{e.titulo}</span>
                            <Badge variant="secondary" className="font-normal">
                              {CATEGORIA_LABEL[e.categoria] ?? e.categoria}
                            </Badge>
                          </p>
                          <p className="truncate text-sm text-muted-foreground">
                            {e.fechaEstudio
                              ? `Estudio: ${formatFecha(e.fechaEstudio)}`
                              : `Subido: ${formatFecha(e.subidoEn)}`}
                            {e.archivoSize ? ` · ${formatSize(e.archivoSize)}` : ""}
                            {e.compartidoEn
                              ? ` · Compartido ${formatFecha(e.compartidoEn)}`
                              : ""}
                          </p>
                          {e.descripcion && (
                            <p className="mt-1 truncate text-xs text-muted-foreground">
                              {e.descripcion}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button onClick={() => setPrevia(e)}>
                            <Eye /> Ver
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            aria-label={`Descargar ${e.titulo}`}
                            onClick={() => descargar(e)}
                            disabled={descargando === e.id}
                          >
                            {descargando === e.id ? (
                              <Loader2 className="animate-spin" />
                            ) : (
                              <Download />
                            )}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <VistaPreviaEstudio estudio={previa} onOpenChange={(o) => !o && setPrevia(null)} />
    </>
  )
}
