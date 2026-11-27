"use client"

// Auditoría de seguimientos (Nahuel, 27/11/2026): mismo diseño que la «Auditoría de cierres» del Resumen de ventas,
// con datos de Seguimientos. Mes en curso contra el anterior: KPIs con barras, «Qué dicen los números», embudo,
// FUP por closer, por qué no avanzan (situación) y listas de leads que abren la ficha.

import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import type { LeadSeguimiento as Lead } from "@/components/ventas/seguimientos-fichas"
import { anterior, cartera, metricas, rango, TIPOS, usd, type M } from "@/components/ventas/seguimientos-resumen"

function Barra2({ a, b, max, cls }: { a: number; b: number; max: number; cls: string }) {
  const w = (v: number) => `${max > 0 ? Math.max(v > 0 ? 3 : 0, (v / max) * 100) : 0}%`
  return <div className="space-y-1">
    <div className="flex items-center gap-2"><div className="h-2.5 flex-1 rounded-sm bg-white/5"><div className={cn("h-full rounded-sm", cls)} style={{ width: w(a) }} /></div><span className="w-16 text-right font-mono text-[11px] tabular-nums text-zinc-300">{a.toLocaleString("es-AR")}</span></div>
    <div className="flex items-center gap-2"><div className="h-2.5 flex-1 rounded-sm bg-white/5"><div className="h-full rounded-sm bg-zinc-500" style={{ width: w(b) }} /></div><span className="w-16 text-right font-mono text-[11px] tabular-nums text-zinc-500">{b.toLocaleString("es-AR")}</span></div>
  </div>
}
const variacion = (a: number, b: number) => b ? Math.round(((a - b) / b) * 100) : null
const fupsEn = (l: Lead, desde: string, hasta: string) => Object.entries(l.seguimiento?.fups || {}).filter(([n, e]: [string, any]) => /^\d+$/.test(n) && e?.hecho && e.fecha >= desde && e.fecha <= hasta).length

export function AuditoriaSeguimientos({ leads, hoy, onAbrir }: { leads: Lead[]; hoy: string; onAbrir: (key: string) => void }) {
  const rA = rango("mes", hoy), rB = anterior("mes", rA)
  const A = useMemo(() => metricas(leads, rA), [leads, rA.desde])
  const B = useMemo(() => metricas(leads, rB), [leads, rB.desde])
  const c = useMemo(() => cartera(leads, hoy), [leads, hoy])
  const [tab, setTab] = useState<"vencidos" | "sin_fup" | "respondieron" | "cerrados">("vencidos")
  const [q, setQ] = useState("")
  const mesA = rA.label.split(" ")[0], mesB = rB.label.split(" ")[0]
  const tA = A.resp + A.noResp ? Math.round((A.resp / (A.resp + A.noResp)) * 100) : 0
  const tB = B.resp + B.noResp ? Math.round((B.resp / (B.resp + B.noResp)) * 100) : 0

  const kpis = [
    { t: "FUP hechos", a: A.fups, b: B.fups, cls: "bg-emerald-500", fmt: (n: number) => String(n) },
    { t: "Cash por seguimiento", a: A.cash, b: B.cash, cls: "bg-emerald-500", fmt: usd },
    { t: "Tasa de respuesta", a: tA, b: tB, cls: "bg-sky-500", fmt: (n: number) => `${n} %` },
    { t: "Leads cerrados por seguimiento", a: A.leadsCierre.size, b: B.leadsCierre.size, cls: "bg-emerald-500", fmt: (n: number) => String(n) },
  ]

  const porCloser = new Map<string, { a: number; b: number; ca: number; cb: number }>()
  const get = (n: string) => { const x = porCloser.get(n) || { a: 0, b: 0, ca: 0, cb: 0 }; porCloser.set(n, x); return x }
  for (const l of A.total.leads.values()) get(l.closer || "Sin closer").a += fupsEn(l, rA.desde, rA.hasta)
  for (const l of B.total.leads.values()) get(l.closer || "Sin closer").b += fupsEn(l, rB.desde, rB.hasta)
  for (const l of A.leadsCierre.values()) get(l.closer || "Sin closer").ca++
  for (const l of B.leadsCierre.values()) get(l.closer || "Sin closer").cb++
  const closersOrd = [...porCloser.entries()].sort((x, y) => (y[1].a + y[1].ca * 10) - (x[1].a + x[1].ca * 10))
  const maxC = Math.max(1, ...closersOrd.map(([, v]) => Math.max(v.a, v.b)))

  const sit = new Map<string, number>()
  for (const l of c.activos) { const s = l.seguimiento?.situacion; if (s) sit.set(s, (sit.get(s) || 0) + 1) }
  const sitOrd = [...sit.entries()].sort((x, y) => y[1] - x[1]).slice(0, 6)
  const maxS = Math.max(1, ...sitOrd.map(([, n]) => n))
  const sinFup = c.activos.filter(l => l.fups_hechos === 0)

  const embudo: [string, number][] = [["En seguimiento", c.activos.length], ["Contactados", A.contactados], ["Respondieron", A.respLeads.size], ["Cerraron", A.leadsCierre.size]]
  const maxE = Math.max(1, ...embudo.map(([, n]) => n))

  const v = (a: number, b: number) => { const p = variacion(a, b); return p === null ? "" : ` (${p >= 0 ? "+" : ""}${p} %)` }
  const tipoTop = TIPOS.filter(t => t !== "Sin tipo" && (A.tipos[t]?.resp || 0) + (A.tipos[t]?.noResp || 0) >= 3)
    .map(t => ({ t, r: A.tipos[t].resp / (A.tipos[t].resp + A.tipos[t].noResp) })).sort((x, y) => y.r - x.r)[0]
  const sinEfect = A.fups - A.resp - A.noResp
  const insights = [
    { cls: "border-emerald-500", t: `Cash por seguimiento: ${usd(A.cash)} en ${mesA} contra ${usd(B.cash)} en ${mesB}${v(A.cash, B.cash)}, de ${A.leadsCierre.size} leads (${A.fees} fee · ${A.cuotas} cuota).` },
    { cls: "border-sky-500", t: `${A.fups} FUP hechos a ${A.contactados} leads (${A.contactados ? (A.fups / A.contactados).toFixed(1) : 0} por lead). ${mesB}: ${B.fups}${v(A.fups, B.fups)}.` },
    { cls: "border-sky-500", t: `Tasa de respuesta ${A.resp + A.noResp ? `${tA} %` : "sin datos"} (${A.resp} de ${A.resp + A.noResp} FUP con efectividad cargada).${sinEfect > 0 ? ` A ${sinEfect} FUP les falta cargar si respondió.` : ""}` },
    ...(tipoTop ? [{ cls: "border-emerald-500", t: `El tipo que más respuesta saca: ${tipoTop.t} (${Math.round(tipoTop.r * 100)} %).` }] : []),
    { cls: c.vencidos.length ? "border-red-500" : "border-zinc-500", t: `${c.vencidos.length} seguimientos vencidos y ${c.paraHoy.length} para hoy. ${sinFup.length} leads activos todavía sin ningún FUP.` },
    ...(sitOrd[0] ? [{ cls: "border-red-500", t: `Lo que más frena: «${sitOrd[0][0]}» (${sitOrd[0][1]} leads activos).` }] : []),
  ]

  const listas = {
    vencidos: { label: `Vencidos (${c.vencidos.length})`, l: c.vencidos, extra: (l: Lead) => `próximo ${l.seguimiento?.proximo_fup}` },
    sin_fup: { label: `Sin FUP (${sinFup.length})`, l: sinFup, extra: (l: Lead) => l.calificacion || "sin scoring" },
    respondieron: { label: `Respondieron (${A.respLeads.size})`, l: [...A.respLeads.values()], extra: (l: Lead) => l.seguimiento?.situacion || `${l.fups_hechos} FUP` },
    cerrados: { label: `Cerraron (${A.leadsCierre.size})`, l: [...A.leadsCierre.values()], extra: (l: Lead) => A.cierres.filter(x => x.lead.key === l.key).map(x => `${x.tipo} ${usd(x.monto)}`).join(" + ") },
  }
  const t = q.trim().toLowerCase()
  const lista = listas[tab].l.filter(l => !t || [l.nombre, l.closer, l.telefono].some(x => String(x || "").toLowerCase().includes(t)))

  return <Card className="space-y-5 border-white/10 bg-zinc-950 p-4">
    <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-500">Auditoría de seguimientos <span className="text-xs font-normal normal-case text-muted-foreground">{mesA} vs {mesB}</span></h3>

    <div className="grid grid-cols-2 gap-3">
      {kpis.map(k => { const p = variacion(k.a, k.b); return <div key={k.t} className="rounded-lg border border-white/10 bg-zinc-900/40 p-3">
        <p className="text-[10px] uppercase text-muted-foreground">{k.t}</p>
        <div className="flex items-center gap-2"><p className="text-xl font-bold tabular-nums">{k.fmt(k.a)}</p>
          {p !== null && <span className={cn("rounded px-1 text-[10px] font-bold", p >= 0 ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400")}>{p >= 0 ? "+" : ""}{p} %</span>}</div>
        <div className="mt-2"><Barra2 a={k.a} b={k.b} max={Math.max(k.a, k.b)} cls={k.cls} /></div>
        <div className="mt-1 flex justify-between text-[10px] text-muted-foreground"><span>■ {mesA}</span><span>{mesB}</span></div>
      </div> })}
    </div>

    <div>
      <p className="mb-2 text-[11px] font-bold uppercase text-muted-foreground">Qué dicen los números</p>
      <div className="space-y-1.5">{insights.map((x, i) => <p key={i} className={cn("border-l-2 bg-zinc-900/60 px-2 py-1 text-[11px] text-zinc-200", x.cls)}>{x.t}</p>)}</div>
    </div>

    <div>
      <p className="mb-2 text-[11px] font-bold uppercase text-muted-foreground">Embudo de seguimiento · {mesA}</p>
      <div className="space-y-1.5">{embudo.map(([nom, n], i) => <div key={nom} className="flex items-center gap-2 text-[11px]">
        <span className="w-24 text-zinc-400">{nom}</span>
        <div className="h-3 flex-1 rounded-sm bg-white/5"><div className={cn("h-full rounded-sm", i === 3 ? "bg-emerald-500" : "bg-sky-600")} style={{ width: `${Math.max(n > 0 ? 3 : 0, (n / maxE) * 100)}%` }} /></div>
        <span className="w-10 text-right font-mono tabular-nums">{n}</span>
      </div>)}</div>
    </div>

    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <p className="mb-2 text-[11px] font-bold uppercase text-muted-foreground">FUP por closer</p>
        <div className="space-y-2">{closersOrd.length ? closersOrd.map(([n, x]) => <div key={n}>
          <div className="flex justify-between text-[11px]"><span className="font-semibold">{n}</span><span className="text-muted-foreground">{x.ca} cierres · {mesB} {x.cb}</span></div>
          <Barra2 a={x.a} b={x.b} max={maxC} cls="bg-emerald-500" />
        </div>) : <p className="text-[11px] text-muted-foreground">Sin FUP cargados.</p>}</div>
      </div>
      <div>
        <p className="mb-2 text-[11px] font-bold uppercase text-muted-foreground">Por qué no avanzan (situación)</p>
        <div className="space-y-1.5">{sitOrd.length ? sitOrd.map(([s, n]) => <div key={s}>
          <div className="text-[11px]">{s}</div>
          <div className="flex items-center gap-2"><div className="h-2.5 flex-1 rounded-sm bg-white/5"><div className="h-full rounded-sm bg-red-400" style={{ width: `${(n / maxS) * 100}%` }} /></div><span className="w-8 text-right font-mono text-[11px]">{n}</span></div>
        </div>) : <p className="text-[11px] text-muted-foreground">Sin situación cargada en los activos.</p>}</div>
      </div>
    </div>

    <div>
      <div className="mb-2 flex flex-wrap items-center gap-1">
        {(Object.keys(listas) as (keyof typeof listas)[]).map(k => <Button key={k} size="sm" className="h-6 px-2 text-[11px]" variant={tab === k ? "default" : "outline"} onClick={() => setTab(k)}>{listas[k].label}</Button>)}
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Filtrar por nombre, closer o teléfono" className="h-6 min-w-32 flex-1 rounded border border-white/10 bg-zinc-900 px-2 text-[11px] outline-none" />
      </div>
      <div className="max-h-72 divide-y divide-white/5 overflow-y-auto rounded-lg border border-white/10">
        {!lista.length && <p className="p-3 text-center text-[11px] text-muted-foreground">Nada para mostrar.</p>}
        {lista.map(l => <button key={l.key} onClick={() => onAbrir(l.key)} className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-white/5">
          <span className="min-w-0"><span className="block truncate text-xs font-semibold">{l.nombre}</span><span className="text-[10px] text-muted-foreground">{l.fecha_call?.slice(0, 10) || "—"} · {l.closer || "sin closer"} · {l.calificacion || "sin scoring"}</span></span>
          <span className="shrink-0 rounded bg-red-500/10 px-1.5 text-[10px] text-red-300">{listas[tab].extra(l)}</span>
        </button>)}
      </div>
    </div>
  </Card>
}

export type { M }
