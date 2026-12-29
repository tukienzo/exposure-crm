"use client"

import { useState } from "react"
import useSWR from "swr"
import { ExternalLink, RefreshCw } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import {
  DIAS_MES, EMBUDOS_OBJETIVO, KPIS, KPI_EQUIPO, MESES_OBJETIVO, MES_PREVIO, PLANILLA_OBJETIVOS, PROMEDIO_AGO_DIC,
  avanceDelMes, estadoDe, formatear, objetivoDe, sumar,
  type ConteoReal, type EmbudoObjetivo, type Estado, type Kpi, type RespuestaObjetivos, type Ritmo,
} from "@/lib/objetivos"

// Objetivos 2027: lo que hay que lograr cada mes, al lado de lo que va pasando. Los objetivos viven en lib/objetivos.ts
// y lo real sale de /api/panel/objetivos.

type Vista = EmbudoObjetivo | "total"
const VISTAS: Array<[Vista, string]> = [["principal", "Orgánico + Follow Me Ads"], ["retargeting", "Retargeting"], ["webinar", "Webinar"], ["total", "Los tres juntos"]]
const COLOR: Record<Exclude<Estado, null>, { barra: string; texto: string; nombre: string }> = {
  bien: { barra: "bg-emerald-500", texto: "text-emerald-600 dark:text-emerald-400", nombre: "En ritmo" },
  cerca: { barra: "bg-amber-500", texto: "text-amber-700 dark:text-amber-400", nombre: "Un poco abajo" },
  lejos: { barra: "bg-red-500", texto: "text-red-600 dark:text-red-400", nombre: "Muy abajo" },
}
const control = "h-10 rounded-lg border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
const nombreMes = (mes: string, largo = true) => {
  const t = new Date(`${mes}-15T12:00:00Z`).toLocaleDateString("es-AR", { month: largo ? "long" : "short", timeZone: "UTC" })
  return t.charAt(0).toUpperCase() + t.slice(1)
}
const fetcher = async (url: string) => {
  const r = await fetch(url, { cache: "no-store" })
  const b = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(b.error || "No se pudieron leer los datos reales")
  return b as RespuestaObjetivos
}

const metaDe = (mes: string, vista: Vista, ritmo: Ritmo): ConteoReal =>
  vista === "total" ? sumar(EMBUDOS_OBJETIVO.map((e) => objetivoDe(mes, e, ritmo)!)) : objetivoDe(mes, vista, ritmo)!
const realDe = (data: RespuestaObjetivos | undefined, mes: string, vista: Vista): ConteoReal | null => {
  const r = data?.real[mes]
  return !r ? null : vista === "total" ? sumar(EMBUDOS_OBJETIVO.map((e) => r[e])) : r[vista]
}

function Tarjeta({ kpi, meta, real, avance }: { kpi: Kpi; meta: ConteoReal; real: ConteoReal | null; avance: ReturnType<typeof avanceDelMes> }) {
  const objetivo = kpi.valor(meta, DIAS_MES)
  const empezo = avance.pasados > 0
  const va = real && empezo ? kpi.valor(real, avance.pasados) : null
  const estado = estadoDe(kpi, va, objetivo, avance.parte)
  const acumula = kpi.tipo === "acumula"
  const falta = objetivo !== null && va !== null ? Math.max(0, Math.round(objetivo) - va) : null
  return <Card className="py-0"><CardContent className="space-y-3 p-5">
    <div className="flex items-baseline justify-between gap-2">
      <p className="text-sm font-semibold">{kpi.nombre}</p>
      {estado && <span className={cn("shrink-0 text-xs font-semibold", COLOR[estado].texto)}>{COLOR[estado].nombre}</span>}
    </div>
    <p className="text-3xl font-bold tabular-nums">
      {formatear(empezo ? va : objetivo, kpi.formato)}
      <span className="ml-2 text-base font-medium text-muted-foreground">{empezo ? `de ${formatear(objetivo, kpi.formato)}` : "objetivo"}</span>
    </p>
    {acumula && objetivo !== null && objetivo > 0 && <div className="relative h-2 rounded-full bg-muted" role="img" aria-label={`${Math.round(((va || 0) / objetivo) * 100)} % del objetivo`}>
      <div className={cn("h-2 rounded-full", estado ? COLOR[estado].barra : "bg-muted-foreground/40")} style={{ width: `${Math.min(100, ((va || 0) / objetivo) * 100)}%` }} />
      {avance.parte > 0 && avance.parte < 1 && <span className="absolute -top-1 h-4 w-0.5 bg-foreground" style={{ left: `${avance.parte * 100}%` }} title="Donde tendrías que estar hoy" />}
    </div>}
    {acumula && falta !== null && avance.pasados > 0 && <p className="text-xs text-muted-foreground">
      {falta === 0 ? "Objetivo cumplido." : avance.quedan > 0
        ? `Faltan ${formatear(Math.ceil(falta), kpi.formato)}: ${formatear(falta / avance.quedan, kpi.formato === "usd" ? "usd" : "dec")} por día en los ${avance.quedan} días que quedan.`
        : `Faltaron ${formatear(Math.ceil(falta), kpi.formato)}.`}
    </p>}
  </CardContent></Card>
}

export function Objetivos2027() {
  const { data, error, isLoading, isValidating, mutate } = useSWR<RespuestaObjetivos>("/api/panel/objetivos", fetcher)
  const [elegido, setElegido] = useState<string | null>(null)
  const [vista, setVista] = useState<Vista>("principal")
  const [ritmo, setRitmo] = useState<Ritmo>("hoy")

  const hoy = data?.hoy || new Date().toISOString().slice(0, 10)
  const actual = (MESES_OBJETIVO as readonly string[]).includes(hoy.slice(0, 7)) ? hoy.slice(0, 7) : hoy.slice(0, 7) < MESES_OBJETIVO[0] ? MESES_OBJETIVO[0] : MESES_OBJETIVO[5]
  const mes = elegido || actual
  const avance = avanceDelMes(mes, hoy)
  const meta = metaDe(mes, vista, ritmo)
  const real = realDe(data, mes, vista)
  const kpis = KPIS.filter((k) => vista !== "total" || !k.soloVentas)
  const tarjetas = ["cash", "agendas", "efectivas", "cierres", "t_efectiva", "t_cierre"].map((id) => KPIS.find((k) => k.id === id)!)
  const maxCash = metaDe("2027-06", vista, ritmo).cash || 1

  return <div className="mx-auto max-w-[1500px] space-y-5 p-4 md:p-7">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold">Objetivos 2027</h1>
        <p className="mt-1 text-sm text-muted-foreground">Cash collected: $40.000 en marzo y $100.000 en junio, solo con Orgánico + Follow Me Ads.</p>
      </div>
      <div className="flex gap-2">
        <a href={PLANILLA_OBJETIVOS} target="_blank" rel="noopener noreferrer" className={cn(control, "inline-flex items-center gap-2 hover:bg-muted")}>Ver la planilla<ExternalLink className="h-4 w-4" /></a>
        <button type="button" aria-label="Actualizar" onClick={() => mutate()} className={cn(control, "inline-flex items-center hover:bg-muted")}><RefreshCw className={cn("h-4 w-4", isValidating && "animate-spin")} /></button>
      </div>
    </div>

    <div className="flex flex-wrap gap-2" role="group" aria-label="Embudo">
      {VISTAS.map(([v, t]) => <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)} className={cn(control, vista === v ? "border-foreground bg-foreground font-semibold text-background" : "hover:bg-muted")}>{t}</button>)}
    </div>

    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6" role="group" aria-label="Mes">
      {MESES_OBJETIVO.map((m) => {
        const c = metaDe(m, vista, ritmo).cash ?? 0
        return <button key={m} type="button" aria-pressed={mes === m} onClick={() => setElegido(m)}
          className={cn("rounded-xl border bg-card p-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring", mes === m ? "border-foreground" : "hover:bg-muted/50")}>
          <span className="flex justify-between text-sm font-semibold">{nombreMes(m)}{m === hoy.slice(0, 7) && <span className="text-xs font-medium text-muted-foreground">Ahora</span>}</span>
          <span className="mt-1 block text-lg font-bold tabular-nums">{formatear(c, "usd")}</span>
          <span className="mt-2 block h-1 rounded-full bg-muted"><span className="block h-1 rounded-full bg-[#8f8cff]" style={{ width: `${Math.max(2, (c / maxCash) * 100)}%` }} /></span>
        </button>
      })}
    </div>

    {error && <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm">{error.message}. Los objetivos se ven igual. <button type="button" className="underline" onClick={() => mutate()}>Reintentar</button></div>}
    {data?.avisos.map((a) => <p key={a} className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm">{a}</p>)}

    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{nombreMes(mes)}
          <span className="ml-2 text-sm font-medium text-muted-foreground">
            {isLoading ? "Leyendo lo real…" : avance.pasados === 0 ? `Empieza el 1/${Number(mes.slice(5))}` : avance.quedan === 0 ? "Mes terminado" : `Día ${avance.pasados} de ${avance.dias}`}
          </span>
        </h2>
        {vista !== "retargeting" && vista !== "webinar" && <div className="flex gap-2" role="group" aria-label="Con qué tasas">
          {([["hoy", "Con las tasas de hoy"], ["kpi", "Con los KPI del equipo"]] as const).map(([r, t]) =>
            <button key={r} type="button" aria-pressed={ritmo === r} onClick={() => setRitmo(r)} className={cn(control, ritmo === r ? "border-foreground font-semibold" : "text-muted-foreground hover:bg-muted")}>{t}</button>)}
        </div>}
      </div>
      {real && avance.pasados > 0 && vista !== "total" && <p className="text-sm text-muted-foreground">{vista === "principal"
        ? "Lo real incluye las agendas que figuran como «Instagram», aunque hayan llegado por retargeting."
        : real.agendas === null ? `Sin dato real: ninguna agenda del mes tiene «${vista === "retargeting" ? "Retargeting" : "Webinar"}» como fuente.` : null}</p>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {tarjetas.map((k) => <Tarjeta key={k.id} kpi={k} meta={meta} real={real} avance={avance} />)}
      </div>
    </section>

    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">Todos los KPI, mes por mes</CardTitle>
        <p className="text-sm text-muted-foreground">Arriba, el objetivo. Abajo, lo real, desde que empieza cada mes.</p></CardHeader>
      <CardContent>
        <div className="overflow-x-auto"><table className="w-full min-w-[860px] md:min-w-[980px] text-sm">
          <thead className="text-xs text-muted-foreground"><tr className="border-b">
            <th className="sticky left-0 z-10 w-28 bg-card py-2 pr-3 text-left font-semibold md:w-auto">KPI</th>
            <th className="px-3 text-right font-semibold">Promedio ago–dic</th>
            <th className="px-3 text-right font-semibold">Diciembre real</th>
            {MESES_OBJETIVO.map((m) => <th key={m} className={cn("px-3 text-right font-semibold", m === mes && "bg-muted text-foreground")}>{nombreMes(m)}</th>)}
          </tr></thead>
          <tbody>{kpis.map((k) => {
            const previo = realDe(data, MES_PREVIO, vista)
            const promedio = vista === "total" ? sumar(EMBUDOS_OBJETIVO.map((e) => PROMEDIO_AGO_DIC[e])) : PROMEDIO_AGO_DIC[vista]
            return <tr key={k.id} className="border-b last:border-0">
              <td className={cn("sticky left-0 z-10 w-28 min-w-28 bg-card py-2 pr-3 text-xs font-medium md:w-auto md:text-sm", k.id === "cash" && "font-bold")}>{k.nombre}</td>
              <td className="px-3 text-right tabular-nums text-muted-foreground">{formatear(k.valor(promedio, DIAS_MES), k.formato)}</td>
              <td className="px-3 text-right tabular-nums text-muted-foreground">{previo ? formatear(k.valor(previo, Math.max(1, avanceDelMes(MES_PREVIO, hoy).pasados)), k.formato) : "—"}</td>
              {MESES_OBJETIVO.map((m) => {
                const o = k.valor(metaDe(m, vista, ritmo), DIAS_MES)
                const a = avanceDelMes(m, hoy)
                const r = realDe(data, m, vista)
                const v = r ? k.valor(r, Math.max(1, a.pasados)) : null
                const e = estadoDe(k, v, o, a.parte)
                return <td key={m} className={cn("px-3 py-2 text-right tabular-nums", m === mes && "bg-muted", k.id === "cash" && "font-bold")}>
                  {formatear(o, k.formato)}
                  {r && <span className={cn("block text-xs font-semibold", e ? COLOR[e].texto : "text-muted-foreground")}>{formatear(v, k.formato)}</span>}
                </td>
              })}
            </tr>
          })}</tbody>
        </table></div>
      </CardContent>
    </Card>

    <div className="space-y-1 text-xs text-muted-foreground">
      <p>KPI del equipo: cierre {KPI_EQUIPO.cierre * 100} %, se presentan {KPI_EQUIPO.efectiva * 100} % y AOV de {formatear(KPI_EQUIPO.aov, "usd")}. El cash de cada mes es el mismo; cambia cuántas agendas hacen falta.</p>
      <p>Una agenda se cuenta en Retargeting o en Webinar solo si su fuente lo dice. Las que figuran como «Instagram» suman en Orgánico + Follow Me Ads.</p>
    </div>
  </div>
}
