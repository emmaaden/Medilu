import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import {
  Loader2,
  Download,
  Upload,
  FileJson,
  FileText,
  Users,
  ShieldAlert,
  CheckCircle2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Container } from "@/components/site/Section"
import { api, ApiError } from "@/lib/api"
import { useAuth } from "@/contexts/AuthContext"
import { downloadPatientHistoryPdf, type Paciente } from "@/lib/patientPdf"
import { SkeletonLista } from "@/components/site/Skeletons"

type PacienteAlcance = { dni: string | null; nombre: string | null; registros: number }
type Resumen = {
  pacientesCreados: number
  pacientesExistentes: number
  registrosImportados: number
  registrosOmitidos: number
  errores: string[]
}
type Progreso = { hechos: number; total: number }

// El import se manda en tandas: cada paciente se empareja por DNI de forma independiente
// en el backend, así que partir el archivo no cambia el resultado. Así se puede mostrar el
// avance real y ningún request queda abierto varios minutos (con cientos de pacientes un
// único POST tardaba lo suficiente como para parecer colgado o cortarse por timeout).
const PACIENTES_POR_TANDA = 20
// La primera tanda es chica para que la barra se mueva enseguida (cada paciente tarda
// alrededor de un segundo).
const PRIMERA_TANDA = 5

const RESUMEN_VACIO: Resumen = {
  pacientesCreados: 0,
  pacientesExistentes: 0,
  registrosImportados: 0,
  registrosOmitidos: 0,
  errores: [],
}

function sumarResumen(a: Resumen, b: Resumen): Resumen {
  return {
    pacientesCreados: a.pacientesCreados + b.pacientesCreados,
    pacientesExistentes: a.pacientesExistentes + b.pacientesExistentes,
    registrosImportados: a.registrosImportados + b.registrosImportados,
    registrosOmitidos: a.registrosOmitidos + b.registrosOmitidos,
    errores: [...a.errores, ...(b.errores || [])],
  }
}

// Descarga una respuesta autenticada como archivo (usa el filename del backend).
async function descargarArchivo(path: string, fallbackName: string) {
  const res = await fetch(path, { credentials: "include" })
  if (!res.ok) throw new Error("descarga fallida")
  const blob = await res.blob()
  const cd = res.headers.get("Content-Disposition") || ""
  const m = cd.match(/filename="?([^"]+)"?/)
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = m?.[1] || fallbackName
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export default function HistoriasClinicas() {
  const { user } = useAuth()
  const esAdmin = !!user?.esAdmin

  const [pacientes, setPacientes] = useState<PacienteAlcance[]>([])
  const [cargando, setCargando] = useState(true)
  const [exportando, setExportando] = useState(false)
  const [importando, setImportando] = useState(false)
  const [resumen, setResumen] = useState<Resumen | null>(null)
  const [progreso, setProgreso] = useState<Progreso | null>(null)
  const [pdfDni, setPdfDni] = useState<string | null>(null)
  const importInput = useRef<HTMLInputElement>(null)

  // Mientras importa, el navegador avisa antes de cerrar o recargar la pestaña (el
  // import seguiría a medias; volver a importar el mismo archivo no duplica nada).
  useEffect(() => {
    if (!importando) return
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", avisar)
    return () => window.removeEventListener("beforeunload", avisar)
  }, [importando])

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const d = await api.get<{ pacientes: PacienteAlcance[] }>("/hc/pacientes")
      setPacientes(d.pacientes || [])
    } catch {
      toast.error("No se pudieron cargar los pacientes.")
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  async function exportar() {
    setExportando(true)
    try {
      await descargarArchivo("/hc/export", "historias-clinicas.json")
      toast.success("Exportación descargada.")
    } catch {
      toast.error("No se pudo exportar.")
    } finally {
      setExportando(false)
    }
  }

  async function importar(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (importInput.current) importInput.current.value = ""
    if (!file) return
    setImportando(true)
    setResumen(null)
    setProgreso(null)
    let acumulado = RESUMEN_VACIO
    let hechos = 0
    let total = 0
    try {
      const texto = await file.text()
      let doc: Record<string, unknown>
      try {
        doc = JSON.parse(texto)
      } catch {
        toast.error("El archivo no es un JSON válido.")
        return
      }

      // Un archivo sin lista de pacientes se manda entero: el backend explica qué tiene mal.
      const lista = Array.isArray(doc?.pacientes) ? (doc.pacientes as unknown[]) : null
      if (!lista || lista.length === 0) {
        const r = await api.post<{ resumen: Resumen }>("/hc/import", doc)
        setResumen(r.resumen)
        toast.success("Importación finalizada.")
        await cargar()
        return
      }

      total = lista.length
      setProgreso({ hechos: 0, total })
      while (hechos < total) {
        const tanda = lista.slice(hechos, hechos + (hechos === 0 ? PRIMERA_TANDA : PACIENTES_POR_TANDA))
        const r = await api.post<{ resumen: Resumen }>("/hc/import", { ...doc, pacientes: tanda })
        acumulado = sumarResumen(acumulado, r.resumen)
        hechos += tanda.length
        setProgreso({ hechos, total })
      }
      setResumen(acumulado)
      toast.success(`Importación finalizada: ${total} paciente(s) procesados.`)
      await cargar()
    } catch (err) {
      const motivo = err instanceof ApiError ? err.message : "No se pudo importar el archivo."
      if (hechos > 0) {
        // Lo ya procesado quedó cargado: se muestra y se puede reintentar sin duplicar.
        setResumen(acumulado)
        toast.error(
          `${motivo} Se procesaron ${hechos} de ${total} pacientes. Volvé a importar el mismo archivo: los que ya se cargaron no se duplican.`,
          { duration: 15000 }
        )
        await cargar()
      } else {
        toast.error(motivo)
      }
    } finally {
      setImportando(false)
      setProgreso(null)
    }
  }

  async function pdfPaciente(dni: string | null) {
    if (!dni) return
    setPdfDni(dni)
    try {
      const data = await api.post<Paciente>("/pacient/get-data-pacient", { dni })
      downloadPatientHistoryPdf(data)
    } catch {
      toast.error("No se pudo generar el PDF.")
    } finally {
      setPdfDni(null)
    }
  }

  return (
    <Container className="py-8 sm:py-12">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold sm:text-3xl">Historias clínicas</h1>
        <p className="mt-1 text-muted-foreground">
          Exportá e importá historias clínicas.{" "}
          {esAdmin
            ? "Como administrador/a, alcanzás a toda la clínica."
            : "Alcanzás las historias de los pacientes que atendiste."}
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Export */}
        <Card>
          <CardContent className="flex h-full flex-col p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
                <Download className="size-6" />
              </span>
              <div>
                <h2 className="font-semibold">Exportar</h2>
                <p className="text-sm text-muted-foreground">
                  Un archivo <span className="font-medium">JSON</span> estructurado (portable y
                  reimportable).
                </p>
              </div>
            </div>
            <div className="mt-auto pt-5">
              <Button onClick={exportar} disabled={exportando}>
                {exportando ? <Loader2 className="animate-spin" /> : <FileJson />}
                Exportar todo (JSON)
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Import */}
        <Card>
          <CardContent className="flex h-full flex-col p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
                <Upload className="size-6" />
              </span>
              <div>
                <h2 className="font-semibold">Importar</h2>
                <p className="text-sm text-muted-foreground">
                  {esAdmin
                    ? "Desde un JSON exportado. Empareja por DNI y no duplica registros ya cargados."
                    : "Solo el administrador de la clínica puede importar historias clínicas."}
                </p>
              </div>
            </div>
            <div className="mt-auto pt-5">
              <input
                ref={importInput}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={importar}
              />
              <Button
                variant="outline"
                onClick={() => importInput.current?.click()}
                disabled={importando || !esAdmin}
              >
                {importando ? <Loader2 className="animate-spin" /> : <Upload />}
                {importando ? "Importando…" : "Elegir archivo…"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Avance de la importación */}
      {importando && (
        <Card className="mt-6" role="status" aria-live="polite">
          <CardContent className="p-4 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h3 className="flex items-center gap-2 font-semibold">
                <Loader2 className="size-5 animate-spin text-primary" /> Importando historias clínicas
              </h3>
              {progreso && (
                <span className="text-sm font-medium tabular-nums">
                  {Math.round((progreso.hechos / progreso.total) * 100)}%
                </span>
              )}
            </div>
            {progreso ? (
              <>
                <Progress
                  value={(progreso.hechos / progreso.total) * 100}
                  className="mt-4 h-2"
                  aria-label="Avance de la importación"
                />
                <p className="mt-2 text-sm tabular-nums">
                  {progreso.hechos} de {progreso.total} pacientes procesados
                </p>
              </>
            ) : (
              <p className="mt-2 text-sm">Leyendo el archivo…</p>
            )}
            <p className="mt-1 text-sm text-muted-foreground">
              Con muchos pacientes puede tardar unos minutos. No cierres ni recargues esta pestaña.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Resumen de importación */}
      {resumen && (
        <Card className="mt-6">
          <CardContent className="p-4 sm:p-6">
            <h3 className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="size-5 text-primary" /> Resultado de la importación
            </h3>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge variant="secondary">Pacientes nuevos: {resumen.pacientesCreados}</Badge>
              <Badge variant="secondary">Pacientes existentes: {resumen.pacientesExistentes}</Badge>
              <Badge>Registros importados: {resumen.registrosImportados}</Badge>
              <Badge variant="outline">Registros omitidos: {resumen.registrosOmitidos}</Badge>
            </div>
            {resumen.errores.length > 0 && (
              <div className="mt-4">
                <p className="flex items-center gap-1.5 text-sm font-medium text-destructive">
                  <ShieldAlert className="size-4" /> {resumen.errores.length} con problemas
                </p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
                  {resumen.errores.slice(0, 20).map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Pacientes en alcance */}
      <Card className="mt-6">
        <CardContent className="p-4 sm:p-6">
          <h2 className="flex items-center gap-2 font-semibold">
            <Users className="size-5 text-primary" /> Pacientes en alcance
            <Badge variant="secondary" className="ml-1 font-normal">
              {pacientes.length}
            </Badge>
          </h2>
          {cargando ? (
            <SkeletonLista />
          ) : (
            <ul className="mt-4 divide-y divide-border rounded-lg border border-border">
              {pacientes.map((p) => (
                <li key={p.dni} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.nombre || "Sin nombre"}</p>
                    <p className="text-xs text-muted-foreground">
                      DNI {p.dni} · {p.registros} consulta(s)
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => pdfPaciente(p.dni)}
                    disabled={pdfDni === p.dni}
                  >
                    {pdfDni === p.dni ? <Loader2 className="animate-spin" /> : <FileText />}
                    PDF
                  </Button>
                </li>
              ))}
              {pacientes.length === 0 && (
                <li className="px-4 py-3 text-sm text-muted-foreground">
                  No hay pacientes en tu alcance todavía.
                </li>
              )}
            </ul>
          )}
        </CardContent>
      </Card>
    </Container>
  )
}
