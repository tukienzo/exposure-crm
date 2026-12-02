"use client"

// Vista de calendario de Centro Agendas: el mes día por día con agendas, presentadas y cierres.
// Los números salen de /api/agendas/calendario (regla única de lib/metricas-ventas.ts).
import { useMemo, useState } from "react"
import useSWR from "swr"
import { ChevronLeft, ChevronRight, Loader2, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { CLOSERS_ACTIVOS } from "@/lib/equipo"

type Estado = "presentada" | "no_show" | "cancelada" | "pendiente" | "sin_resultado"
type Persona = { nombre: string; closer: string; estado?: Estado; monto?: number; hora?: string | null }
type Dia = {
  fecha: string
  agendas: number; presentadas: number; no_show: number; pendientes: number; sin_resultado: number; canceladas: number
  cierres: number; cierres_monto: number; fees: number
  llamadas: Persona[]; lista_cierres: Persona[]; lista_fees: Persona[]
}
type Respuesta = {
  mes: string
  totales: { agendas: number; presentadas: number; no_show: number; pendientes: number; sin_resultado: number; canceladas: number; cierres: number; fees: number; show_rate: number | null; tasa_cierre: number | null }
  dias: Dia[]
}

const fetcher = async (url: string) => {
  const r = await fetch(url)
  const j = await r.json()
  if (!r.ok) throw new Error(j?.error || "No se pudo cargar el calendario")
  return j
}

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]
const SEMANA = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]
const ESTADO: Record<Estado, { label: string; tone: string }> = {
  presentada: { label: "Se presentó", tone: "bg-blue-500/10 text-blue-700 dark:text-blue-300" },
  no_show: { label: "No se presentó", tone: "bg-slate-500/10 text-slate-600 dark:text-slate-300" },
  pendiente: { label: "Pendiente", tone: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  sin_resultado: { label: "Sin resultado cargado", tone: "bg-red-500/10 text-red-600 dark:text-red-300" },
  cancelada: { label: "Cancelada", tone: "bg-zinc-500/10 text-zinc-500" },
}

// "Hoy" en hora de Argentina, como se guardan las llamadas
const hoyAr = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10)
const usd = (n: number) => `USD ${n.toLocaleString("es-AR", { maximumFractionDigits: 0 })}`

export function AgendasCalendario() {
  const [mes, setMes] = useState(() => hoyAr().slice(0, 7))
  const [closer, setCloser] = useState("todos")
  const [elegido, setElegido] = useState<string | null>(null)
  const { data, error, isLoading } = useSWR<Respuesta>(`/api/agendas/calendario?mes=${mes}${closer !== "todos" ? `&closer=${encodeURIComponent(closer)}` : ""}`, fetcher, { revalidateOnFocus: false })

  const [anio, nMes] = mes.split("-").map(Number)
  const moverMes = (delta: number) => {
    const d = new Date(Date.UTC(anio, nMes - 1 + delta, 1))
    setMes(d.toISOString().slice(0, 7)); setElegido(null)
  }

  // Celdas vacías antes del día 1 para que la grilla arranque el lunes
  const celdas = useMemo(() => {
    if (!data) return []
    const primero = new Date(Date.UTC(anio, nMes - 1, 1)).getUTCDay() // 0 = domingo
    const huecos = (primero + 6) % 7
    return [...Array(huecos).fill(null), ...data.dias] as (Dia | null)[]
  }, [data, anio, nMes])

  const hoy = hoyAr()
  const diaElegido = data?.dias.find(d => d.fecha === elegido) || null
  const t = data?.totales

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button onClick={() => moverMes(-1)} aria-label="Mes anterior" className="grid h-9 w-9 place-items-center rounded-lg border border-border hover:bg-muted"><ChevronLeft className="h-4 w-4" /></button>
          <h2 className="min-w-[10.5rem] text-center text-lg font-black tracking-tight">{MESES[nMes - 1]} {anio}</h2>
          <button onClick={() => moverMes(1)} aria-label="Mes siguiente" className="grid h-9 w-9 place-items-center rounded-lg border border-border hover:bg-muted"><ChevronRight className="h-4 w-4" /></button>
          {mes !== hoy.slice(0, 7) && <button onClick={() => { setMes(hoy.slice(0, 7)); setElegido(null) }} className="ml-2 rounded-lg border border-border px-2.5 py-1.5 text-xs font-bold hover:bg-muted">Hoy</button>}
        </div>
        <select aria-label="Closer" value={closer} onChange={e => { setCloser(e.target.value); setElegido(null) }} className="h-9 rounded-lg border border-border bg-background px-2 text-sm font-semibold">
          <option value="todos">Todos los closers</option>
          {CLOSERS_ACTIVOS.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {t && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Resumen label="Agendas" valor={t.agendas} detalle={`${t.pendientes} pendientes · ${t.canceladas} canceladas`} punto="bg-zinc-400" />
          <Resumen label="Presentadas" valor={t.presentadas} detalle={t.show_rate != null ? `${t.show_rate.toLocaleString("es-AR")} % de las que ya pasaron` : "Todavía no pasó ninguna"} punto="bg-blue-500" />
          <Resumen label="Cierres" valor={t.cierres} detalle={t.tasa_cierre != null ? `${t.tasa_cierre.toLocaleString("es-AR")} % de las presentadas` : "—"} punto="bg-emerald-500" />
          <Resumen label="Fees (aparte)" valor={t.fees} detalle={`${t.sin_resultado} llamadas sin resultado cargado`} punto="bg-violet-500" />
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
      ) : error ? (
        <div className="py-16 text-center text-sm text-muted-foreground">{String(error.message || error)}</div>
      ) : (
        <div className="overflow-x-auto">
          <div className="grid min-w-[640px] grid-cols-7 gap-1.5">
            {SEMANA.map(d => <div key={d} className="pb-1 text-center text-[11px] font-bold text-muted-foreground">{d}</div>)}
            {celdas.map((d, i) => d === null ? <div key={`v${i}`} /> : (
              <button key={d.fecha} onClick={() => setElegido(d.fecha === elegido ? null : d.fecha)}
                className={cn(
                  "flex min-h-[104px] flex-col rounded-xl border p-2 text-left transition hover:border-blue-400/60 hover:shadow-md",
                  d.fecha === elegido ? "border-blue-500 ring-2 ring-blue-500/30" : "border-black/[.07] dark:border-white/10",
                  d.fecha > hoy ? "bg-black/[.015] dark:bg-white/[.02]" : "bg-white/80 dark:bg-white/[.05]",
                )}>
                <span className={cn("mb-1.5 grid h-6 w-6 place-items-center rounded-full text-xs font-black", d.fecha === hoy && "bg-blue-600 text-white")}>{Number(d.fecha.slice(8))}</span>
                {d.agendas === 0 && d.cierres === 0 && d.fees === 0 ? (
                  <span className="text-[11px] text-muted-foreground/60">Sin llamadas</span>
                ) : (
                  <div className="space-y-0.5 text-[11px] leading-tight tabular-nums">
                    <Fila punto="bg-zinc-400" n={d.agendas} texto={d.agendas === 1 ? "agenda" : "agendas"} />
                    {d.fecha <= hoy && <Fila punto="bg-blue-500" n={d.presentadas} texto={d.presentadas === 1 ? "presentada" : "presentadas"} />}
                    <Fila punto="bg-emerald-500" n={d.cierres} texto={d.cierres === 1 ? "cierre" : "cierres"} fuerte={d.cierres > 0} />
                    {d.fees > 0 && <Fila punto="bg-violet-500" n={d.fees} texto={d.fees === 1 ? "fee" : "fees"} />}
                    {d.sin_resultado > 0 && <p className="pt-0.5 text-[10px] font-bold text-red-500">{d.sin_resultado} sin resultado</p>}
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {diaElegido && (
        <div className="rounded-2xl border border-border bg-white/80 p-4 dark:bg-white/[.04]">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-black">{new Date(`${diaElegido.fecha}T12:00:00`).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })}</h3>
            <button onClick={() => setElegido(null)} aria-label="Cerrar" className="text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
          </div>
          <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
            <div>
              <p className="mb-1.5 text-xs font-bold text-muted-foreground">Llamadas ({diaElegido.agendas})</p>
              {diaElegido.llamadas.length === 0 ? <p className="text-sm text-muted-foreground">No hubo llamadas este día.</p> : (
                <ul className="divide-y divide-border text-sm">
                  {diaElegido.llamadas.map((l, i) => (
                    <li key={i} className="flex items-center gap-3 py-1.5">
                      <span className="w-11 shrink-0 tabular-nums text-xs text-muted-foreground">{l.hora || "—"}</span>
                      <span className="min-w-0 flex-1 truncate font-semibold">{l.nombre || "Sin nombre"}</span>
                      <span className="hidden text-xs text-muted-foreground sm:inline">{l.closer}</span>
                      {l.estado && <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold", ESTADO[l.estado].tone)}>{ESTADO[l.estado].label}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="space-y-4">
              <div>
                <p className="mb-1.5 text-xs font-bold text-muted-foreground">Cierres ({diaElegido.cierres}){diaElegido.cierres_monto > 0 && ` · ${usd(diaElegido.cierres_monto)}`}</p>
                {diaElegido.lista_cierres.length === 0 ? <p className="text-sm text-muted-foreground">Ningún pago de venta nueva este día.</p> : (
                  <ul className="space-y-1 text-sm">{diaElegido.lista_cierres.map((c, i) => <li key={i} className="flex justify-between gap-2"><span className="truncate font-semibold">{c.nombre}</span><span className="shrink-0 tabular-nums text-emerald-600 dark:text-emerald-400">{usd(c.monto || 0)}</span></li>)}</ul>
                )}
              </div>
              {diaElegido.lista_fees.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-bold text-muted-foreground">Fees ({diaElegido.fees})</p>
                  <ul className="space-y-1 text-sm">{diaElegido.lista_fees.map((c, i) => <li key={i} className="flex justify-between gap-2"><span className="truncate">{c.nombre}</span><span className="shrink-0 tabular-nums text-violet-600 dark:text-violet-400">{usd(c.monto || 0)}</span></li>)}</ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <p className="text-[11px] text-muted-foreground">Las agendas y las presentadas cuentan el día de la llamada, una por persona. Los cierres cuentan el día del primer pago de venta nueva; un fee no es un cierre. Es la misma regla de Métricas.</p>
    </div>
  )
}

function Resumen({ label, valor, detalle, punto }: { label: string; valor: number; detalle: string; punto: string }) {
  return (
    <div className="rounded-xl border border-black/[.06] bg-white/70 px-3 py-2.5 dark:border-white/10 dark:bg-white/[.04]">
      <p className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground"><span className={cn("h-2 w-2 rounded-full", punto)} />{label}</p>
      <p className="text-2xl font-black tabular-nums">{valor}</p>
      <p className="truncate text-[11px] text-muted-foreground">{detalle}</p>
    </div>
  )
}

function Fila({ punto, n, texto, fuerte }: { punto: string; n: number; texto: string; fuerte?: boolean }) {
  return (
    <p className={cn("flex items-center gap-1.5", n === 0 && "text-muted-foreground/60", fuerte && "font-black text-emerald-700 dark:text-emerald-400")}>
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", punto)} /><span className="font-bold">{n}</span> {texto}
    </p>
  )
}
