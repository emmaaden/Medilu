import { useEffect, useState } from "react"
import { toast } from "sonner"
import { FileStack, Info, ListChecks, Loader2, Share2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Skeleton } from "@/components/ui/skeleton"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field } from "@/components/form/Field"
import { api, ApiError } from "@/lib/api"

/**
 * Fase AE: el profesional le comparte al paciente parte de su historia clínica (un
 * resumen con las secciones elegidas) o la copia completa. El paciente lo ve como un
 * documento fechado en "Mi historia". Ver backend/controllers/hcCompartidoController.js.
 */

export type Seccion =
  | "registros"
  | "diagnosticos"
  | "practicas"
  | "odontograma"
  | "crecimiento"
  | "vacunas"
  | "desarrollo"
  | "perinatal"

export const SECCION_LABEL: Record<Seccion, string> = {
  registros: "Consultas (síntomas, diagnóstico y tratamiento)",
  diagnosticos: "Diagnósticos codificados (CIE-10)",
  practicas: "Prácticas realizadas",
  odontograma: "Odontograma",
  crecimiento: "Curvas de crecimiento (percentiles)",
  vacunas: "Vacunas aplicadas",
  desarrollo: "Hitos del desarrollo",
  perinatal: "Antecedentes perinatales",
}

const ORDEN: Seccion[] = [
  "registros",
  "diagnosticos",
  "practicas",
  "odontograma",
  "crecimiento",
  "vacunas",
  "desarrollo",
  "perinatal",
]
const DE_REGISTROS: Seccion[] = ["registros", "diagnosticos", "practicas", "odontograma"]

type Compartido = {
  id: number
  tipo: "resumen" | "copia_completa"
  secciones: Seccion[]
  profesional: string
  creadoEn: string
  visto: boolean
  automatico: boolean
}

type Opciones = {
  secciones: Record<Seccion, number>
  tieneCuenta: boolean
  modo: "automatico" | "a_solicitud"
  compartidos: Compartido[]
}

type PacienteCompartir = { dni: string; fullName: string }

export function CompartirHCDialog({
  paciente,
  open,
  onOpenChange,
}: {
  paciente: PacienteCompartir
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  // El contenido se desmonta al cerrar: cada apertura vuelve a leer las opciones.
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <Contenido paciente={paciente} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function fmtFecha(iso: string) {
  return new Date(iso).toLocaleDateString("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })
}

function Contenido({ paciente, onClose }: { paciente: PacienteCompartir; onClose: () => void }) {
  const [opciones, setOpciones] = useState<Opciones | null>(null)
  const [error, setError] = useState("")
  const [tipo, setTipo] = useState<"resumen" | "copia_completa">("resumen")
  const [elegidas, setElegidas] = useState<Set<Seccion>>(new Set())
  const [desde, setDesde] = useState("")
  const [hasta, setHasta] = useState("")
  const [resumen, setResumen] = useState("")
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    let vivo = true
    api
      .post<Opciones>("/pacient/compartir-hc/opciones", { dni: paciente.dni })
      .then((o) => {
        if (!vivo) return
        setOpciones(o)
        // Por defecto, las consultas (si hay) ya marcadas.
        if (o.secciones.registros > 0) setElegidas(new Set(["registros"]))
      })
      .catch((err) => vivo && setError(err instanceof ApiError ? err.message : "No se pudieron cargar las opciones."))
    return () => {
      vivo = false
    }
  }, [paciente.dni])

  const disponibles = opciones ? ORDEN.filter((s) => opciones.secciones[s] > 0) : []
  const conRango = DE_REGISTROS.some((s) => elegidas.has(s))

  function alternar(s: Seccion, si: boolean) {
    setElegidas((prev) => {
      const n = new Set(prev)
      if (si) n.add(s)
      else n.delete(s)
      return n
    })
  }

  async function compartir() {
    if (tipo === "resumen" && elegidas.size === 0 && !resumen.trim()) {
      toast.warning("Elegí al menos una sección o escribí un resumen.")
      return
    }
    setEnviando(true)
    try {
      await api.post("/pacient/compartir-hc", {
        dni: paciente.dni,
        tipo,
        ...(tipo === "resumen"
          ? {
              secciones: ORDEN.filter((s) => elegidas.has(s)),
              ...(conRango && desde ? { desde } : {}),
              ...(conRango && hasta ? { hasta } : {}),
            }
          : {}),
        ...(resumen.trim() ? { resumen: resumen.trim() } : {}),
      })
      toast.success(
        tipo === "copia_completa"
          ? `Le compartiste la copia completa a ${paciente.fullName}`
          : `Le compartiste el resumen a ${paciente.fullName}`
      )
      onClose()
    } catch (err) {
      const det = err instanceof ApiError ? (err.data as { detalles?: { mensaje: string }[] } | null)?.detalles : null
      toast.error(det?.[0]?.mensaje || (err instanceof ApiError ? err.message : "No se pudo compartir."))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Compartir con el paciente</DialogTitle>
        <DialogDescription>
          {paciente.fullName} lo va a ver en su cuenta, en "Mi historia", como un documento con la
          fecha de hoy. Si después cargás más consultas, no se actualiza solo.
        </DialogDescription>
      </DialogHeader>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : !opciones ? (
        <div className="space-y-3">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <div className="space-y-4">
          {!opciones.tieneCuenta && (
            <Alert>
              <Info />
              <AlertDescription>
                Todavía no tiene cuenta en Medilu. Lo va a ver cuando entre o cuando vincule su
                historia con el código.
              </AlertDescription>
            </Alert>
          )}

          <Tabs value={tipo} onValueChange={(v) => setTipo(v as typeof tipo)}>
            <TabsList className="w-full">
              <TabsTrigger value="resumen">
                <ListChecks /> Resumen
              </TabsTrigger>
              <TabsTrigger value="copia_completa">
                <FileStack /> Copia completa
              </TabsTrigger>
            </TabsList>

            <TabsContent value="resumen" className="space-y-4 pt-2">
              {disponibles.length ? (
                <fieldset className="space-y-2">
                  <legend className="mb-2 text-sm font-medium">Qué incluir</legend>
                  {disponibles.map((s) => (
                    <div key={s} className="flex items-center gap-2">
                      <Checkbox
                        id={`ch-${s}`}
                        checked={elegidas.has(s)}
                        onCheckedChange={(v) => alternar(s, v === true)}
                      />
                      <Label htmlFor={`ch-${s}`} className="font-normal">
                        {SECCION_LABEL[s]}
                        {s !== "perinatal" && (
                          <span className="text-muted-foreground"> ({opciones.secciones[s]})</span>
                        )}
                      </Label>
                    </div>
                  ))}
                </fieldset>
              ) : (
                <p className="text-sm text-muted-foreground">
                  La ficha todavía no tiene datos cargados. Podés mandarle igual un resumen escrito.
                </p>
              )}

              {conRango && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Consultas desde" htmlFor="ch-desde" hint="Vacío: desde la primera.">
                    <Input
                      id="ch-desde"
                      type="date"
                      className="h-10"
                      value={desde}
                      max={hasta || undefined}
                      onChange={(e) => setDesde(e.target.value)}
                    />
                  </Field>
                  <Field label="Hasta" htmlFor="ch-hasta" hint="Vacío: hasta hoy.">
                    <Input
                      id="ch-hasta"
                      type="date"
                      className="h-10"
                      value={hasta}
                      min={desde || undefined}
                      onChange={(e) => setHasta(e.target.value)}
                    />
                  </Field>
                </div>
              )}
            </TabsContent>

            <TabsContent value="copia_completa" className="space-y-2 pt-2">
              <p className="text-sm">
                Incluye <strong>toda</strong> la historia clínica de tu clínica: todas las consultas,
                la codificación, el odontograma y los datos pediátricos que haya.
              </p>
              <p className="text-sm text-muted-foreground">
                Es lo que corresponde entregar cuando el paciente pide su historia clínica (Ley
                26.529, art. 14): no se puede recortar.
              </p>
            </TabsContent>
          </Tabs>

          <Field
            label={tipo === "copia_completa" ? "Nota para el paciente (opcional)" : "Resumen escrito (opcional)"}
            htmlFor="ch-resumen"
            hint="En palabras simples: qué tiene, qué tiene que hacer y cuándo volver."
          >
            <Textarea
              id="ch-resumen"
              rows={4}
              maxLength={10000}
              value={resumen}
              onChange={(e) => setResumen(e.target.value)}
            />
          </Field>

          {opciones.compartidos.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-medium">Ya compartido</p>
              <ul className="space-y-1.5 text-sm">
                {opciones.compartidos.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground">{fmtFecha(c.creadoEn)}</span>
                    <span>{c.tipo === "copia_completa" ? "Copia completa" : "Resumen"}</span>
                    {c.profesional && <span className="text-muted-foreground">· {c.profesional}</span>}
                    <Badge variant={c.visto ? "secondary" : "outline"} className="font-normal">
                      {c.visto ? "Visto" : "Sin ver"}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={enviando}>
          Cancelar
        </Button>
        <Button onClick={compartir} disabled={enviando || !opciones}>
          {enviando ? <Loader2 className="animate-spin" /> : <Share2 />}
          {tipo === "copia_completa" ? "Compartir copia completa" : "Compartir resumen"}
        </Button>
      </DialogFooter>
    </>
  )
}
