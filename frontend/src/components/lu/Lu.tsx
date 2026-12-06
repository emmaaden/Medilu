import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react"
import { Link, useLocation } from "react-router-dom"
import { ArrowRight, LifeBuoy, RotateCcw, SendHorizontal, X } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useUser, type CurrentUser } from "@/hooks/useUser"
import { HELP_URL } from "@/lib/site"
import { esNavidad } from "@/lib/temporada"
import type { Enlace, Entrada } from "@/lib/lu/conocimiento"
import { avisoPlan, charla, perfilesDe, responder, sugerenciasPara } from "@/lib/lu/motor"

type Mensaje = {
  id: number
  de: "usuario" | "lu"
  texto: string
  entrada?: Entrada
  aviso?: string | null
  /** Preguntas para elegir: alternativas o, si no entendió, sugerencias. */
  opciones?: Entrada[]
  sinRespuesta?: boolean
}

let siguienteId = 1

/** Lu en las páginas públicas: averigua sola si hay sesión. */
export function LuPublico() {
  const { user, loading } = useUser()
  if (loading) return null
  return <Lu user={user} />
}

/**
 * Lu: asistente que responde "¿dónde está…?" / "¿cómo hago…?" y lleva a la pantalla.
 * Botón flotante abajo a la derecha que abre el chat.
 */
export function Lu({ user }: { user: CurrentUser | null | undefined }) {
  const perfiles = useMemo(() => perfilesDe(user), [user])
  const [open, setOpen] = useState(false)
  const [texto, setTexto] = useState("")
  const [pensando, setPensando] = useState(false)
  const [mensajes, setMensajes] = useState<Mensaje[]>([])
  const finRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const sugerencias = useMemo(() => sugerenciasPara(perfiles), [perfiles])
  const nombre = user?.fullName?.split(" ")[0]

  useEffect(() => {
    finRef.current?.scrollIntoView({ block: "end" })
  }, [mensajes, pensando, open])

  function agregar(...nuevos: Omit<Mensaje, "id">[]) {
    setMensajes((m) => [...m, ...nuevos.map((n) => ({ ...n, id: siguienteId++ }))])
  }

  function contestar(pregunta: string) {
    const charlaCorta = charla(pregunta)
    if (charlaCorta) return agregar({ de: "lu", texto: charlaCorta })
    const r = responder(pregunta, perfiles)
    if (!r) {
      return agregar({
        de: "lu",
        texto: "No encontré eso. Probá contármelo con otras palabras, o elegí una de estas preguntas:",
        opciones: sugerencias,
        sinRespuesta: true,
      })
    }
    agregar({
      de: "lu",
      texto: r.entrada.respuesta,
      entrada: r.entrada,
      aviso: avisoPlan(r.entrada, user),
      opciones: r.parecidas,
    })
  }

  function preguntar(pregunta: string) {
    const limpia = pregunta.trim()
    if (!limpia || pensando) return
    agregar({ de: "usuario", texto: limpia })
    setTexto("")
    setPensando(true)
    // Una pausa breve para que se lea como una conversación.
    window.setTimeout(() => {
      contestar(limpia)
      setPensando(false)
    }, 350)
  }

  function elegir(e: Entrada) {
    if (pensando) return
    agregar(
      { de: "usuario", texto: e.pregunta },
      { de: "lu", texto: e.respuesta, entrada: e, aviso: avisoPlan(e, user) }
    )
  }

  function onSubmit(ev: FormEvent) {
    ev.preventDefault()
    preguntar(texto)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          size="lg"
          className="fixed right-4 bottom-4 z-40 h-12 gap-2 rounded-full px-4 shadow-lg sm:right-6 sm:bottom-6"
          aria-label={open ? "Cerrar a Lu, la asistente" : "Abrir a Lu, la asistente: preguntale dónde está algo"}
        >
          {open ? <X className="size-5" /> : <LuAvatar invertido className="size-7" />}
          <span className="hidden sm:inline">{open ? "Cerrar" : "¿Te ayudo?"}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={12}
        collisionPadding={16}
        aria-label="Chat con Lu"
        className="flex h-[min(34rem,calc(100dvh-7rem))] w-[min(24rem,calc(100vw-2rem))] flex-col gap-0 overflow-hidden p-0"
        onOpenAutoFocus={(ev) => {
          // En el celular no abrimos el teclado de entrada: tapa las sugerencias.
          ev.preventDefault()
          if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus()
        }}
      >
        {/* Encabezado */}
        <div className="flex items-center gap-3 border-b border-border bg-primary px-4 py-3 text-primary-foreground">
          <LuAvatar invertido />
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-tight">Lu</p>
            <p className="truncate text-xs text-primary-foreground/80">Te ayudo a encontrar lo que buscás</p>
          </div>
          {mensajes.length > 0 && (
            <Button
              variant="ghost"
              size="icon"
              className="text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
              aria-label="Empezar de nuevo"
              title="Empezar de nuevo"
              onClick={() => setMensajes([])}
            >
              <RotateCcw />
            </Button>
          )}
        </div>

        {/* Conversación */}
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
          <Burbuja de="lu">
            <p>
              ¡Hola{nombre ? `, ${nombre}` : ""}! Soy Lu. Preguntame dónde está algo o cómo se hace, por ejemplo
              {" "}
              <span className="italic">“{sugerencias[0]?.pregunta ?? "¿Cómo pido un turno?"}”</span>
            </p>
          </Burbuja>
          {mensajes.length === 0 && (
            <Opciones titulo="Lo más consultado" opciones={sugerencias} onElegir={elegir} />
          )}

          {mensajes.map((m) =>
            m.de === "usuario" ? (
              <Burbuja key={m.id} de="usuario">
                <p>{m.texto}</p>
              </Burbuja>
            ) : (
              <div key={m.id} className="space-y-2">
                <Burbuja de="lu">
                  <p>{m.texto}</p>
                  {m.entrada?.pasos && (
                    <ol className="mt-2 list-decimal space-y-1 pl-5">
                      {m.entrada.pasos.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ol>
                  )}
                  {m.aviso && <p className="mt-2 text-xs text-muted-foreground">{m.aviso}</p>}
                  {m.entrada?.enlace && (
                    <IrA enlace={m.entrada.enlace} onIr={() => setOpen(false)} />
                  )}
                  {(m.sinRespuesta || m.entrada?.id === "ayuda-humana") && (
                    <Button asChild size="sm" variant="outline" className="mt-3">
                      <a href={HELP_URL} target="_blank" rel="noreferrer">
                        <LifeBuoy /> Hablar con una persona
                        <span className="sr-only"> por WhatsApp (se abre en una pestaña nueva)</span>
                      </a>
                    </Button>
                  )}
                </Burbuja>
                {m.opciones && m.opciones.length > 0 && (
                  <Opciones
                    titulo={m.sinRespuesta ? undefined : "¿O buscabas…?"}
                    opciones={m.opciones}
                    onElegir={elegir}
                  />
                )}
              </div>
            )
          )}

          {pensando && (
            <Burbuja de="lu">
              <span className="flex gap-1 py-1" aria-label="Lu está escribiendo">
                <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground" />
                <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:150ms]" />
                <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:300ms]" />
              </span>
            </Burbuja>
          )}
          <div ref={finRef} />
        </div>

        {/* Entrada */}
        <form onSubmit={onSubmit} className="flex items-center gap-2 border-t border-border p-3">
          <label htmlFor="lu-pregunta" className="sr-only">
            Escribile a Lu
          </label>
          <Input
            id="lu-pregunta"
            ref={inputRef}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Ej.: ¿dónde veo mis estudios?"
            autoComplete="off"
            maxLength={200}
          />
          <Button type="submit" size="icon" disabled={!texto.trim() || pensando} aria-label="Enviar pregunta">
            <SendHorizontal />
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  )
}

/**
 * Avatar de Lu: la cruz de la salud con carita (propuesta «F · Cruz» del lienzo «Avatar de Lu»).
 * `invertido` es para fondos `bg-primary` (encabezado del chat, botón flotante).
 * El cuerpo siempre es claro, así que ojos y boca van en azul marino fijo en ambos temas.
 * En Navidad lleva gorrito en lugar del puntito turquesa.
 */
function LuAvatar({ invertido = false, className }: { invertido?: boolean; className?: string }) {
  const tinta = "#16233B"
  return (
    <svg viewBox="0 0 64 64" aria-hidden focusable="false" className={cn("size-8 shrink-0", className)}>
      <circle cx="32" cy="32" r="32" className={invertido ? "fill-primary-foreground" : "fill-primary"} />
      <g className={invertido ? "fill-primary/20 dark:fill-white" : "fill-white"}>
        <rect x="20" y="8" width="24" height="48" rx="9" />
        <rect x="8" y="20" width="48" height="24" rx="9" />
      </g>
      <circle cx="27" cy="30.5" r="3" fill={tinta} />
      <circle cx="37" cy="30.5" r="3" fill={tinta} />
      <circle cx="26" cy="29.3" r="1.15" fill="#FFFFFF" />
      <circle cx="36" cy="29.3" r="1.15" fill="#FFFFFF" />
      <ellipse cx="22" cy="35.5" rx="2.8" ry="1.8" fill="#FF9BB0" fillOpacity="0.85" />
      <ellipse cx="42" cy="35.5" rx="2.8" ry="1.8" fill="#FF9BB0" fillOpacity="0.85" />
      <path d="M29 35.5Q32 39.5 35 35.5Z" fill={tinta} stroke={tinta} strokeWidth="1.2" strokeLinejoin="round" />
      {esNavidad() ? (
        <GorroNavideno />
      ) : (
        <circle cx="51" cy="13" r="4" className={invertido ? "fill-turno" : "fill-turno-on-primary"} />
      )}
    </svg>
  )
}

/**
 * Gorro de Papá Noel sobre el brazo de arriba de la cruz (solo en Navidad, ver `esNavidad`).
 * El pompón ocupa el lugar del puntito turquesa. La sombrita bajo el borde lo separa de la cruz blanca.
 */
function GorroNavideno() {
  return (
    <g transform="translate(32 20) rotate(-6)">
      <path
        d="M-12 -3C-12 -12 -6 -18 2 -18C9 -18 15 -15 18 -10L15 -8C13 -10 11 -11 10 -11C11 -8 12 -6 12 -3Z"
        fill="#D7263D"
      />
      <rect x="-14" y="-2.8" width="28" height="8" rx="4" fill="#16233B" fillOpacity="0.18" />
      <rect x="-14" y="-4" width="28" height="8" rx="4" fill="#FFFFFF" />
      <circle cx="18" cy="-10" r="4.5" fill="#FFFFFF" />
    </g>
  )
}

function Burbuja({ de, children }: { de: "usuario" | "lu"; children: ReactNode }) {
  if (de === "usuario") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-primary-foreground">
          {children}
        </div>
      </div>
    )
  }
  return (
    <div className="flex items-end gap-2">
      <LuAvatar />
      <div className="max-w-[85%] rounded-2xl rounded-bl-sm bg-muted px-3 py-2 text-sm text-foreground">
        {children}
      </div>
    </div>
  )
}

function Opciones({
  titulo,
  opciones,
  onElegir,
}: {
  titulo?: string
  opciones: Entrada[]
  onElegir: (e: Entrada) => void
}) {
  return (
    <div className="pl-10">
      {titulo && <p className="mb-1.5 text-xs font-medium text-muted-foreground">{titulo}</p>}
      <div className="flex flex-wrap gap-1.5">
        {opciones.map((o) => (
          <Button
            key={o.id}
            type="button"
            variant="outline"
            size="sm"
            className="h-auto rounded-full py-1.5 text-left whitespace-normal"
            onClick={() => onElegir(o)}
          >
            {o.pregunta}
          </Button>
        ))}
      </div>
    </div>
  )
}

/** Botón a la pantalla. Entre el panel y el sitio público recarga (cada uno tiene su sesión). */
function IrA({ enlace, onIr }: { enlace: Enlace; onIr: () => void }) {
  const { pathname } = useLocation()
  const cruza = pathname.startsWith("/dashboard") !== enlace.to.startsWith("/dashboard")
  return (
    <Button asChild size="sm" className="mt-3">
      {cruza ? (
        <a href={enlace.to} onClick={onIr}>
          {enlace.label} <ArrowRight />
        </a>
      ) : (
        <Link to={enlace.to} onClick={onIr}>
          {enlace.label} <ArrowRight />
        </Link>
      )}
    </Button>
  )
}
