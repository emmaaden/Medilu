import { useEffect, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"
import { Loader2, KeyRound, ShieldCheck, TriangleAlert, UserCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Field } from "@/components/form/Field"
import { Logo } from "@/components/site/Logo"
import { api, ApiError } from "@/lib/api"

// Fase AC: el link que le llega al menor cuando un responsable pide desvincular su
// cuenta. Al usarlo, la cuenta pasa a ser suya y los responsables pierden el acceso.

const schema = z
  .object({
    password: z.string().min(8, "Mínimo 8 caracteres"),
    confirm: z.string().min(1, "Repetí la contraseña"),
  })
  .refine((d) => d.password === d.confirm, {
    message: "Las contraseñas no coinciden",
    path: ["confirm"],
  })
type FormValues = z.infer<typeof schema>

type Activacion = { nombre: string; email: string; tipo: "nueva" | "unir" }

export default function ActivarCuenta() {
  const [params] = useSearchParams()
  const token = params.get("token") || ""
  const [datos, setDatos] = useState<Activacion | null>(null)
  const [errorLink, setError] = useState(false)
  const error = !token || errorLink
  const [enviando, setEnviando] = useState(false)
  const [listo, setListo] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  useEffect(() => {
    if (!token) return
    api
      .get<Activacion>(`/api/familia/activacion?token=${encodeURIComponent(token)}`)
      .then(setDatos)
      .catch(() => setError(true))
  }, [token])

  async function activar(password?: string) {
    setEnviando(true)
    try {
      await api.post("/api/familia/activacion", { token, ...(password ? { password } : {}) })
      setListo(true)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo activar la cuenta.")
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-muted/30 px-4 py-10">
      <div className="mb-8">
        <Logo />
      </div>
      <Card className="w-full max-w-md">
        <CardContent className="p-6 sm:p-8">
          {!datos && !error && (
            <div className="flex flex-col items-center py-6 text-center">
              <Loader2 className="size-8 animate-spin text-primary" />
              <p className="mt-4 text-sm text-muted-foreground">Validando el link…</p>
            </div>
          )}

          {error && (
            <div className="flex flex-col items-center py-4 text-center">
              <div className="grid size-14 place-items-center rounded-2xl bg-destructive/10 text-destructive">
                <TriangleAlert className="size-7" />
              </div>
              <h1 className="mt-4 text-xl font-semibold">Link no válido</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                El link venció, ya se usó o no es válido. Pedile a tu responsable que lo mande de
                nuevo desde “Mi familia”.
              </p>
            </div>
          )}

          {datos && !listo && (
            <>
              <div className="mb-6 text-center">
                <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
                  {datos.tipo === "unir" ? <UserCheck className="size-7" /> : <KeyRound className="size-7" />}
                </div>
                <h1 className="mt-4 text-xl font-semibold">
                  {datos.nombre ? `Hola ${datos.nombre}` : "Tu cuenta de Medilu"}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  {datos.tipo === "unir" ? (
                    <>
                      Ya tenés una cuenta con <strong className="break-all text-foreground">{datos.email}</strong>.
                      Vamos a sumarle tu historia clínica. Desde ahora solo vos vas a poder verla.
                    </>
                  ) : (
                    <>
                      Elegí una contraseña. Desde ahora entrás con{" "}
                      <strong className="break-all text-foreground">{datos.email}</strong> y solo vos
                      vas a poder ver tu historia clínica.
                    </>
                  )}
                </p>
              </div>

              {datos.tipo === "unir" ? (
                <Button size="lg" className="w-full" disabled={enviando} onClick={() => activar()}>
                  {enviando ? <Loader2 className="animate-spin" /> : <UserCheck />}
                  Sumar a mi cuenta
                </Button>
              ) : (
                <form onSubmit={handleSubmit((v) => activar(v.password))} className="space-y-4" noValidate>
                  <Field label="Contraseña" htmlFor="password" required error={errors.password?.message}>
                    <Input
                      id="password"
                      type="password"
                      autoComplete="new-password"
                      aria-invalid={!!errors.password}
                      {...register("password")}
                    />
                  </Field>
                  <Field label="Confirmar contraseña" htmlFor="confirm" required error={errors.confirm?.message}>
                    <Input
                      id="confirm"
                      type="password"
                      autoComplete="new-password"
                      aria-invalid={!!errors.confirm}
                      {...register("confirm")}
                    />
                  </Field>
                  <Button type="submit" size="lg" className="w-full" disabled={enviando}>
                    {enviando ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
                    Activar mi cuenta
                  </Button>
                </form>
              )}
            </>
          )}

          {listo && datos && (
            <div className="flex flex-col items-center py-4 text-center">
              <div className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
                <ShieldCheck className="size-7" />
              </div>
              <h1 className="mt-4 text-xl font-semibold">¡Listo!</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Tu cuenta ya es tuya. Avisamos a tus responsables que dejaron de tener acceso.
              </p>
              <Button asChild size="lg" className="mt-6">
                <a href="/login">Iniciar sesión</a>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
