import { useEffect, useRef, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import {
  ArrowLeft,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  Share2,
  Trash2,
  UploadCloud,
  UserRound,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field } from "@/components/form/Field"
import { SkeletonBloque } from "@/components/site/Skeletons"
import { ListaPacientes } from "@/components/dashboard/ListaPacientes"
import { useAuth } from "@/contexts/AuthContext"
import { tieneFeature } from "@/lib/planes"
import { api, ApiError } from "@/lib/api"
import {
  CATEGORIAS,
  CATEGORIA_LABEL,
  MAX_BYTES_ESTUDIO,
  formatSize,
  textoCargadoPor,
  type CargadoPor,
  type CategoriaId,
} from "@/lib/estudios"

type PacienteInfo = { nombre: string; dni: string }

type EstudioDePaciente = {
  id: number
  titulo: string
  descripcion: string | null
  categoria: CategoriaId
  fechaEstudio: string | null
  archivoNombre: string | null
  archivoSize: number | null
  esImagen: boolean
  subidoEn: string
  cargadoPor: CargadoPor | null
  /** true: lo cargó esta clínica (se puede borrar). false: lo compartió el paciente. */
  deMiClinica: boolean
}

const FORM_VACIO = {
  titulo: "",
  categoria: "laboratorio" as CategoriaId,
  fechaEstudio: "",
  descripcion: "",
}

function formatFecha(iso: string) {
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

/**
 * Fase AG: el profesional elige un paciente de su clínica, le carga estudios y ve los
 * que ya tiene (los que cargó la clínica y los que el paciente le compartió). El
 * paciente los ve en "Mis estudios".
 */
export function EstudiosPaciente() {
  const { user } = useAuth()
  const puedeCargar =
    tieneFeature(user?.plan, "estudios") && !user?.plan?.soloLectura

  // Paciente elegido en la URL (?dni=), como en Certificados.
  const [params, setParams] = useSearchParams()
  const dni = params.get("dni")?.trim() || ""
  const [cargandoPaciente, setCargandoPaciente] = useState(false)
  const [paciente, setPaciente] = useState<PacienteInfo | null>(null)
  const [estudios, setEstudios] = useState<EstudioDePaciente[]>([])

  const [form, setForm] = useState(FORM_VACIO)
  const [archivo, setArchivo] = useState<File | null>(null)
  const archivoRef = useRef<HTMLInputElement>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [descargando, setDescargando] = useState<number | null>(null)
  const [eliminar, setEliminar] = useState<EstudioDePaciente | null>(null)
  const [eliminando, setEliminando] = useState(false)

  function elegirPaciente(nuevoDni: string | null) {
    const p = new URLSearchParams(params)
    if (nuevoDni) p.set("dni", nuevoDni)
    else p.delete("dni")
    setParams(p)
  }

  useEffect(() => {
    if (!dni) {
      setPaciente(null)
      setEstudios([])
      return
    }
    let vigente = true
    setCargandoPaciente(true)
    api
      .get<{ paciente: PacienteInfo | null; estudios: EstudioDePaciente[] }>(
        `/estudios/paciente?dni=${encodeURIComponent(dni)}`
      )
      .then((d) => {
        if (!vigente) return
        if (!d.paciente) {
          toast.error("No se encontró un paciente con ese DNI en tu clínica.")
          elegirPaciente(null)
          return
        }
        setPaciente(d.paciente)
        setEstudios(d.estudios || [])
      })
      .catch(() => {
        if (vigente) toast.error("No se pudo abrir el paciente.")
      })
      .finally(() => {
        if (vigente) setCargandoPaciente(false)
      })
    return () => {
      vigente = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dni])

  async function recargar() {
    if (!paciente) return
    try {
      const d = await api.get<{ estudios: EstudioDePaciente[] }>(
        `/estudios/paciente?dni=${encodeURIComponent(paciente.dni)}`
      )
      setEstudios(d.estudios || [])
    } catch {
      /* noop */
    }
  }

  async function subir(e: React.FormEvent) {
    e.preventDefault()
    if (!paciente) return
    if (!archivo) {
      toast.error("Adjuntá un archivo (PDF, PNG o JPG).")
      return
    }
    if (archivo.size > MAX_BYTES_ESTUDIO) {
      toast.error("El archivo supera el máximo de 10 MB.")
      return
    }
    if (!form.titulo.trim()) {
      toast.error("Poné un título al estudio.")
      return
    }
    setSubiendo(true)
    try {
      const fd = new FormData()
      fd.append("dni", paciente.dni)
      fd.append("archivo", archivo)
      fd.append("titulo", form.titulo.trim())
      fd.append("categoria", form.categoria)
      if (form.fechaEstudio) fd.append("fechaEstudio", form.fechaEstudio)
      if (form.descripcion.trim()) fd.append("descripcion", form.descripcion.trim())
      const r = await api.upload<{ message: string }>("/estudios/paciente", fd)
      toast.success(r.message || "Estudio cargado.")
      setForm(FORM_VACIO)
      setArchivo(null)
      if (archivoRef.current) archivoRef.current.value = ""
      await recargar()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo cargar el estudio.")
    } finally {
      setSubiendo(false)
    }
  }

  async function descargar(e: EstudioDePaciente) {
    setDescargando(e.id)
    try {
      const { url } = await api.get<{ url: string }>(`/estudios/${e.id}/descargar`)
      window.open(url, "_blank", "noopener,noreferrer")
    } catch {
      toast.error("No se pudo abrir el estudio.")
    } finally {
      setDescargando(null)
    }
  }

  async function confirmarEliminar() {
    if (!eliminar) return
    setEliminando(true)
    try {
      await api.del(`/estudios/paciente/${eliminar.id}`)
      toast.success("Estudio eliminado.")
      setEstudios((l) => l.filter((x) => x.id !== eliminar.id))
      setEliminar(null)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo eliminar.")
    } finally {
      setEliminando(false)
    }
  }

  return (
    <>
      {/* Elegir paciente: queda montada (oculta) para conservar la búsqueda al volver. */}
      <div className={dni ? "hidden" : "max-w-2xl"}>
        <h2 className="mb-3 text-lg font-semibold">Elegí un paciente</h2>
        <ListaPacientes onElegir={(p) => elegirPaciente(p.dni)} />
      </div>

      {dni && (
        <Card>
          <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-6">
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                <UserRound className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                {paciente && !cargandoPaciente ? (
                  <>
                    <h2 className="truncate font-semibold">{paciente.nombre}</h2>
                    <p className="text-sm text-muted-foreground">DNI {paciente.dni}</p>
                  </>
                ) : (
                  <SkeletonBloque className="h-10 w-48" />
                )}
              </div>
            </div>
            <Button
              variant="outline"
              className="w-full sm:w-auto"
              onClick={() => elegirPaciente(null)}
            >
              <ArrowLeft /> Cambiar paciente
            </Button>
          </CardContent>
        </Card>
      )}

      {dni && paciente && !cargandoPaciente && (
        <>
          {puedeCargar && (
            <Card className="mt-6">
              <CardContent className="p-4 sm:p-6">
                <h2 className="flex items-center gap-2 font-semibold">
                  <UploadCloud className="size-5 text-primary" /> Cargar estudio
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {paciente.nombre} lo va a ver en "Mis estudios". PDF, PNG o JPG, hasta 10 MB.
                </p>
                <form onSubmit={subir} className="mt-4 space-y-4">
                  <Field label="Archivo" htmlFor="estudio-pro-archivo" required>
                    <Input
                      id="estudio-pro-archivo"
                      ref={archivoRef}
                      type="file"
                      accept="application/pdf,image/png,image/jpeg"
                      onChange={(ev) => setArchivo(ev.target.files?.[0] ?? null)}
                    />
                  </Field>
                  <Field label="Título" htmlFor="estudio-pro-titulo" required>
                    <Input
                      id="estudio-pro-titulo"
                      placeholder="Ej: Radiografía de tórax"
                      maxLength={200}
                      value={form.titulo}
                      onChange={(ev) => setForm({ ...form, titulo: ev.target.value })}
                    />
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Categoría" htmlFor="estudio-pro-categoria">
                      <Select
                        value={form.categoria}
                        onValueChange={(v) => setForm({ ...form, categoria: v as CategoriaId })}
                      >
                        <SelectTrigger id="estudio-pro-categoria" className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {CATEGORIAS.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label="Fecha del estudio" htmlFor="estudio-pro-fecha">
                      <Input
                        id="estudio-pro-fecha"
                        type="date"
                        value={form.fechaEstudio}
                        onChange={(ev) => setForm({ ...form, fechaEstudio: ev.target.value })}
                      />
                    </Field>
                  </div>
                  <Field label="Notas para el paciente (opcional)" htmlFor="estudio-pro-desc">
                    <Textarea
                      id="estudio-pro-desc"
                      rows={3}
                      maxLength={4000}
                      value={form.descripcion}
                      onChange={(ev) => setForm({ ...form, descripcion: ev.target.value })}
                    />
                  </Field>
                  <Button type="submit" disabled={subiendo}>
                    {subiendo ? <Loader2 className="animate-spin" /> : <UploadCloud />}
                    Cargar estudio
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card className="mt-6">
            <CardContent className="p-4 sm:p-6">
              <h2 className="font-semibold">Estudios de {paciente.nombre}</h2>
              <ul className="mt-4 divide-y divide-border rounded-lg border border-border">
                {estudios.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                      {e.esImagen ? (
                        <ImageIcon className="size-4" />
                      ) : (
                        <FileText className="size-4" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
                        <span className="min-w-0 break-words">{e.titulo}</span>
                        <Badge variant="secondary" className="font-normal">
                          {CATEGORIA_LABEL[e.categoria] ?? e.categoria}
                        </Badge>
                        {!e.deMiClinica && (
                          <Badge variant="outline" className="gap-1 font-normal">
                            <Share2 className="size-3" /> Compartido por el paciente
                          </Badge>
                        )}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {formatFecha(e.fechaEstudio || e.subidoEn)}
                        {e.archivoSize ? ` · ${formatSize(e.archivoSize)}` : ""}
                        {e.cargadoPor ? ` · Cargado por ${textoCargadoPor(e.cargadoPor)}` : ""}
                      </p>
                      {e.descripcion && (
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {e.descripcion}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => descargar(e)}
                        disabled={descargando === e.id}
                      >
                        {descargando === e.id ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <Download />
                        )}
                        Ver
                      </Button>
                      {e.deMiClinica && puedeCargar && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Eliminar ${e.titulo}`}
                          className="text-destructive hover:text-destructive"
                          onClick={() => setEliminar(e)}
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
                {estudios.length === 0 && (
                  <li className="px-4 py-3 text-sm text-muted-foreground">
                    Este paciente todavía no tiene estudios cargados por la clínica ni
                    compartidos con vos.
                  </li>
                )}
              </ul>
            </CardContent>
          </Card>
        </>
      )}

      <Dialog open={!!eliminar} onOpenChange={(o) => !o && setEliminar(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar estudio</DialogTitle>
            <DialogDescription>
              {eliminar
                ? `¿Seguro que querés eliminar "${eliminar.titulo}"? El paciente dejará de verlo en "Mis estudios" y se borrará el archivo. No se puede deshacer.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEliminar(null)} disabled={eliminando}>
              No, volver
            </Button>
            <Button variant="destructive" onClick={confirmarEliminar} disabled={eliminando}>
              {eliminando ? <Loader2 className="animate-spin" /> : <Trash2 />} Sí, eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
