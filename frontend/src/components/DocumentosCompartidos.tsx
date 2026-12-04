import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Building2, Download, Eye, FileStack, FolderOpen, ListChecks, Tags } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Odontogram } from "@/components/dashboard/Odontogram"
import { TarjetaPediatrica } from "@/components/dashboard/pediatria/PanelPediatrico"
import { CodificacionResumen } from "@/components/form/CodificacionEditor"
import { SkeletonLista, SkeletonTarjetas } from "@/components/site/Skeletons"
import { api, ApiError } from "@/lib/api"
import { formatFecha, formatFechaHora } from "@/lib/fecha"
import { downloadPatientHistoryPdf, type HistoryEntry, type OpcionesPdf, type Paciente } from "@/lib/patientPdf"
import type { DatosPediatricos } from "@/lib/pediatria/tipos"

/**
 * Fase AE (etapa 4): resúmenes y copias de la historia clínica que le compartieron
 * al paciente. Cada uno es un documento con fecha: no cambia si después le cargan
 * más consultas. Ver backend/utils/hcCompartir.js (formato del snapshot).
 */

type Compartido = {
  id: number
  tipo: "resumen" | "copia_completa"
  secciones: string[]
  clinica: string
  profesional: string
  creadoEn: string
  visto: boolean
  automatico: boolean
  pedido: boolean
}

type RegistroSnap = {
  fecha: string
  profesional: string
  area: string
  importado?: boolean
  sintomas?: string
  diagnostico?: string
  tratamiento?: string
  dientes?: HistoryEntry["dientes"]
  diagnosticos?: HistoryEntry["diagnosticos"]
  practicas?: HistoryEntry["practicas"]
}

type Snapshot = {
  generadoEn: string
  clinica: string | null
  profesional: string | null
  paciente: {
    fullName: string
    dni: string
    fechaNacimiento: string
    sexo: string
    obraSocial: string
    nroAfiliado: string
    plan: string
  }
  rango: { desde: string | null; hasta: string | null } | null
  resumen: string | null
  registros?: RegistroSnap[]
  pediatria?: Partial<DatosPediatricos>
}

type Detalle = Compartido & { snapshot: Snapshot }

function titulo(c: Compartido) {
  return c.tipo === "copia_completa" ? "Copia completa de tu historia clínica" : "Resumen de tu historia clínica"
}

const TZ = "America/Argentina/Buenos_Aires"

// Mismos formatos que el PDF de "Mi historia" (backend/controllers/miCuentaController.js),
// para que los dos PDF se lean igual.

/** "YYYY-MM-DD" -> "29/08/2008", sin pasar por Date (no se corre de día por el huso). */
function diaNumerico(ymd: string) {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ymd
}

/** Instante -> "08/08/2025, 10:38" en hora argentina. */
function fechaHoraNumerica(iso: string) {
  return new Date(iso).toLocaleString("es-AR", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
}

/** Instante -> "8/8/2025" en hora argentina. */
function fechaCorta(iso: string) {
  return new Date(iso).toLocaleDateString("es-AR", { timeZone: TZ })
}

/** Edad en años a hoy (Argentina) desde "YYYY-MM-DD". */
function edadDesde(ymd: string) {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return ""
  const [y, mo, d] = new Date()
    .toLocaleDateString("en-CA", { timeZone: TZ })
    .split("-")
    .map(Number)
  let edad = y - Number(m[1])
  if (mo < Number(m[2]) || (mo === Number(m[2]) && d < Number(m[3]))) edad--
  return edad >= 0 ? String(edad) : ""
}

/** El documento en el formato del PDF de la historia clínica. */
function aPaciente(d: Detalle): Paciente {
  const s = d.snapshot
  const registros = s.registros || []
  return {
    fullName: s.paciente.fullName,
    telefono: "",
    email: "",
    dni: s.paciente.dni,
    direccion: "",
    fechaNacimiento: s.paciente.fechaNacimiento ? diaNumerico(s.paciente.fechaNacimiento) : "",
    edad: s.paciente.fechaNacimiento ? edadDesde(s.paciente.fechaNacimiento) : "",
    obraSocial: s.paciente.obraSocial,
    nroAfiliado: s.paciente.nroAfiliado,
    plan: s.paciente.plan,
    sexo: s.paciente.sexo,
    fechaApertura: registros.length ? fechaCorta(registros[0].fecha) : "",
    clinicas: s.clinica ? [s.clinica] : [],
    history: registros.map((r) => ({
      clinica: s.clinica || "",
      profesional: r.profesional,
      area: r.area,
      fecha: fechaHoraNumerica(r.fecha),
      importado: r.importado,
      sintomas: r.sintomas || "",
      diagnostico: r.diagnostico || "",
      tratamiento: r.tratamiento || "",
      dientes: r.dientes || [],
      diagnosticos: r.diagnosticos || [],
      practicas: r.practicas || [],
    })),
  }
}

/** Encabezado del PDF: qué documento es, quién lo compartió y cuándo, y la nota. */
function opcionesPdf(d: Detalle): OpcionesPdf {
  const s = d.snapshot
  const copia = d.tipo === "copia_completa"
  const quien = [d.clinica || s.clinica, d.profesional || s.profesional].filter(Boolean).join(" · ")
  const rango =
    s.rango && (s.rango.desde || s.rango.hasta)
      ? `Consultas${s.rango.desde ? ` desde el ${diaNumerico(s.rango.desde)}` : ""}${
          s.rango.hasta ? ` hasta el ${diaNumerico(s.rango.hasta)}` : ""
        }.`
      : ""
  return {
    titulo: copia ? "Copia de la historia clínica" : "Resumen de la historia clínica",
    detalle: [
      `Compartido el ${fechaHoraNumerica(d.creadoEn)} hs${quien ? ` por ${quien}` : ""}.`,
      d.automatico ? "Entregado automáticamente por Medilu al vencer el plazo de 48 horas (Ley 26.529)." : "",
      rango,
      "Refleja la historia clínica al momento de generarse: no incluye consultas posteriores.",
    ].filter(Boolean),
    nota: s.resumen ? { titulo: copia ? "Nota del profesional" : "Resumen del profesional", texto: s.resumen } : undefined,
    archivo: `${copia ? "Copia_HC" : "Resumen_HC"}_${s.paciente.fullName}_${new Date(d.creadoEn).toLocaleDateString("en-CA", { timeZone: TZ })}.pdf`,
  }
}

export function DocumentosCompartidos() {
  const [lista, setLista] = useState<Compartido[] | null>(null)
  const [abierto, setAbierto] = useState<number | null>(null)

  function cargar() {
    api
      .get<{ compartidos: Compartido[] }>("/api/mi-cuenta/compartidos")
      .then((d) => setLista(d.compartidos))
      .catch(() => setLista([]))
  }

  useEffect(cargar, [])

  if (lista && lista.length === 0) return null

  return (
    <Card className="mt-8">
      <CardContent className="p-4 sm:p-6">
        <h3 className="flex items-center gap-2 font-semibold">
          <FolderOpen className="size-5 text-primary" /> Documentos que te compartieron
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Resúmenes y copias de tu historia clínica. Cada uno tiene la fecha en que te lo
          compartieron: no cambia si después te cargan más consultas.
        </p>
        {!lista ? (
          <SkeletonLista filas={2} className="mt-4" />
        ) : (
          <ul className="mt-4 divide-y divide-border rounded-lg border border-border">
            {lista.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  {c.tipo === "copia_completa" ? <FileStack className="size-4" /> : <ListChecks className="size-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {titulo(c)}
                    {!c.visto && <Badge className="font-normal">Nuevo</Badge>}
                  </p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {formatFecha(c.creadoEn)}
                    {c.clinica && ` · ${c.clinica}`}
                    {c.profesional && ` · ${c.profesional}`}
                    {c.automatico && " · Entregada automáticamente"}
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => setAbierto(c.id)}>
                  <Eye /> Ver
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <VerDocumento
        id={abierto}
        onClose={() => {
          setAbierto(null)
          cargar() // el que se abrió deja de estar "Nuevo"
        }}
      />
    </Card>
  )
}

function VerDocumento({ id, onClose }: { id: number | null; onClose: () => void }) {
  const [doc, setDoc] = useState<Detalle | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    if (id == null) return
    setDoc(null)
    setError("")
    api
      .get<{ compartido: Detalle }>(`/api/mi-cuenta/compartidos/${id}`)
      .then((d) => setDoc(d.compartido))
      .catch((err) => setError(err instanceof ApiError ? err.message : "No se pudo abrir el documento."))
  }, [id])

  const s = doc?.snapshot
  const ped = s?.pediatria
  const hayPed = !!ped && !!(ped.perinatal || ped.mediciones?.length || ped.vacunas?.length || ped.hitos?.length)

  return (
    <Dialog open={id != null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{doc ? titulo(doc) : "Documento"}</DialogTitle>
          <DialogDescription>
            {doc
              ? `Compartido el ${formatFechaHora(doc.creadoEn)}${doc.clinica ? ` por ${doc.clinica}` : ""}${doc.profesional ? ` (${doc.profesional})` : ""}.`
              : "Cargando…"}
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : !doc || !s ? (
          <SkeletonTarjetas />
        ) : (
          <div className="space-y-4">
            {s.rango && (s.rango.desde || s.rango.hasta) && (
              <p className="text-sm text-muted-foreground">
                Consultas {s.rango.desde ? `desde el ${formatFecha(s.rango.desde)}` : ""}
                {s.rango.desde && s.rango.hasta ? " " : ""}
                {s.rango.hasta ? `hasta el ${formatFecha(s.rango.hasta)}` : ""}.
              </p>
            )}

            {s.resumen && (
              <Card>
                <CardContent className="p-4">
                  <p className="mb-1 text-sm font-medium text-muted-foreground">
                    {doc.tipo === "copia_completa" ? "Nota del profesional" : "Resumen"}
                  </p>
                  <p className="text-sm whitespace-pre-line">{s.resumen}</p>
                </CardContent>
              </Card>
            )}

            {(s.registros || []).map((r, i) => (
              <Card key={i}>
                <CardContent className="p-4">
                  <div className="flex flex-col gap-1 border-b border-border pb-3 text-sm sm:flex-row sm:flex-wrap sm:justify-between sm:gap-2">
                    <span>
                      <span className="font-medium text-muted-foreground">Profesional: </span>
                      {r.profesional}
                    </span>
                    {r.area && (
                      <span>
                        <span className="font-medium text-muted-foreground">Área: </span>
                        {r.area}
                      </span>
                    )}
                    <span>
                      <span className="font-medium text-muted-foreground">Fecha: </span>
                      {formatFechaHora(r.fecha)}
                    </span>
                  </div>
                  {"sintomas" in r && (
                    <div className="mt-3 space-y-2 text-sm">
                      <p>
                        <span className="font-medium text-muted-foreground">Síntomas: </span>
                        {r.sintomas}
                      </p>
                      <p>
                        <span className="font-medium text-muted-foreground">Diagnóstico: </span>
                        {r.diagnostico}
                      </p>
                      <p>
                        <span className="font-medium text-muted-foreground">Tratamiento: </span>
                        {r.tratamiento}
                      </p>
                    </div>
                  )}
                  {((r.diagnosticos?.length ?? 0) > 0 || (r.practicas?.length ?? 0) > 0) && (
                    <div className="mt-3 border-t border-border pt-3">
                      <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
                        <Tags className="size-4" /> Codificación
                      </p>
                      <CodificacionResumen diagnosticos={r.diagnosticos} practicas={r.practicas} />
                    </div>
                  )}
                  {r.dientes && r.dientes.length > 0 && (
                    <div className="mt-3 border-t border-border pt-3">
                      <p className="mb-2 text-sm font-medium text-muted-foreground">Odontograma</p>
                      <Odontogram value={r.dientes} readOnly />
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}

            {hayPed && ped?.catalogo && (
              <TarjetaPediatrica
                nombre={s.paciente.fullName}
                nacimiento={s.paciente.fechaNacimiento}
                sexo={s.paciente.sexo}
                datos={{
                  perinatal: ped.perinatal ?? null,
                  mediciones: ped.mediciones ?? [],
                  vacunas: ped.vacunas ?? [],
                  hitos: ped.hitos ?? [],
                  catalogo: ped.catalogo,
                }}
                readOnly
              />
            )}

            {!s.resumen && !(s.registros || []).length && !hayPed && (
              <p className="text-sm text-muted-foreground">
                Este documento no tiene datos cargados: tu historia clínica en ese lugar estaba vacía.
              </p>
            )}

            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Building2 className="size-3.5" />
              {s.clinica || "Lugar de atención"} · Generado el {formatFechaHora(s.generadoEn)}
            </p>
          </div>
        )}

        <DialogFooter>
          {doc && ((doc.snapshot.registros || []).length > 0 || !!doc.snapshot.resumen) && (
            <Button
              variant="outline"
              onClick={() => {
                try {
                  downloadPatientHistoryPdf(aPaciente(doc), opcionesPdf(doc))
                } catch {
                  toast.error("No se pudo generar el PDF.")
                }
              }}
            >
              <Download /> Descargar PDF
            </Button>
          )}
          <Button onClick={onClose}>Cerrar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
