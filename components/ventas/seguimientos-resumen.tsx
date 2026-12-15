"use client"

// Panel de Seguimientos (Nahuel, 27/11/2026). Mismo diseño que el Resumen de ventas, con métricas de seguimiento:
// barra de filtros (período, fecha, closer, copiar WhatsApp) + tarjetas con «Ver información» (fórmula y leads reales,
// que se tocan para abrir la ficha) + bloques por tipo de FUP y por arquetipo; a la derecha de la lista, el preview
// copiable y la comparativa por días, semanas y meses. Se calcula en el navegador con los leads de la vista.
// FUP del período = entradas `fups` marcadas como hechas con fecha en el período.
// Cierre por seguimiento = pago cargado DESPUÉS del día de la call (lo pagado en la llamada no cuenta).

import useSWR from "swr"
import { useMemo, useState } from "react"
import { Check, Copy, Info } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import type { LeadSeguimiento as Lead } from "@/components/ventas/seguimientos-fichas"
import { todasPlantillas, TIPOS_FUP, plantillaPorId } from "@/lib/seguimientos-plantillas"
import { reagendasDe, type Reagenda } from "@/lib/seguimientos-reagendas"
import { ComparativaTipos, SIN, statsPlantillas } from "@/components/ventas/seguimientos-tipos"
import { FichaPorKey } from "@/components/ventas/seguimientos-fichas"

export type Periodo = "dia" | "semana" | "mes"
type Rango = { desde: string; hasta: string; label: string }
const TIPOS: string[] = [...TIPOS_FUP, "Sin tipo"]
// Una línea por seguimiento del catálogo usado en el período: enviados · respondieron · compras.
function lineasPlantillas(leads: Lead[], r: { desde: string; hasta: string }) {
  const st = statsPlantillas(leads, r)
  const usados = [...todasPlantillas().map(p => ({ n: p.nombre, s: st[p.id] })), { n: "Sin elegir", s: st[SIN] }].filter(x => x.s?.enviados || x.s?.compras || x.s?.agendas)
  if (!usados.length) return ["• Ningún seguimiento del catálogo cargado en el período"]
  return usados.map(({ n, s }) => `• ${n}: ${s.enviados} enviados · respondieron ${s.resp}${s.resp + s.noResp ? ` (${Math.round((s.resp / (s.resp + s.noResp)) * 100)} %)` : ""} · agendas ${s.agendas} · compras ${s.compras}${s.cash ? ` (${usd(s.cash)})` : ""}`)
}
const MACROS = ["DUEÑO DE NEGOCIO", "EMPLEADO", "ESTUDIANTE", "SIN CLASIFICAR"]

const iso = (d: Date) => d.toISOString().slice(0, 10)
const mas = (f: string, n: number) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return iso(d) }
const corto = (f: string) => new Date(`${f}T12:00:00Z`).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", timeZone: "UTC" })
function rango(p: Periodo, f: string): Rango {
  if (p === "dia") return { desde: f, hasta: f, label: corto(f) }
  if (p === "semana") {
    const dow = (new Date(`${f}T12:00:00Z`).getUTCDay() + 6) % 7
    const desde = mas(f, -dow)
    return { desde, hasta: mas(desde, 6), label: `semana ${corto(desde)} al ${corto(mas(desde, 6))}` }
  }
  const desde = `${f.slice(0, 7)}-01`
  const d = new Date(`${desde}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0)
  return { desde, hasta: iso(d), label: new Date(`${desde}T12:00:00Z`).toLocaleDateString("es-AR", { month: "long", year: "numeric", timeZone: "UTC" }) }
}
const anterior = (p: Periodo, r: Rango) => rango(p, p === "mes" ? mas(r.desde, -1) : mas(r.desde, p === "dia" ? -1 : -7))
const usd = (n: number) => `USD ${n.toLocaleString("es-AR")}`
const pct = (a: number, b: number) => b ? `${Math.round((a / b) * 100)}%` : "—"

type Grupo = { fups: number; resp: number; noResp: number; leads: Map<string, Lead>; cierres: number; cash: number }
const grupo = (): Grupo => ({ fups: 0, resp: 0, noResp: 0, leads: new Map(), cierres: 0, cash: 0 })
type Cierre = { lead: Lead; tipo: string; monto: number; fecha: string; closer: string | null }

function metricas(leads: Lead[], r: Rango) {
  const en = (f?: string | null) => !!f && f.slice(0, 10) >= r.desde && f.slice(0, 10) <= r.hasta
  const total = grupo()
  const respLeads = new Map<string, Lead>(), noRespLeads = new Map<string, Lead>()
  const tipos: Record<string, Grupo> = {}, arq: Record<string, Grupo> = {}
  const cierres: Cierre[] = []
  const reagendas: { lead: Lead; r: Reagenda }[] = []
  for (const l of leads) {
    for (const r of reagendasDe(l.seguimiento?.fups, l.agendas_posteriores)) if (en(r.fecha)) reagendas.push({ lead: l, r })
    const ga = (arq[l.arquetipo || "SIN CLASIFICAR"] ||= grupo())
    const f = (l.seguimiento?.fups || {}) as Record<string, any>
    for (const [k, e] of Object.entries(f)) {
      if (!/^\d+$/.test(k) || !e?.hecho || !en(e.fecha)) continue
      const gt = (tipos[e.tipo || "Sin tipo"] ||= grupo())
      for (const g of [total, gt, ga]) {
        g.fups++; g.leads.set(l.key, l)
        if (e.respondio === true) g.resp++
        if (e.respondio === false) g.noResp++
      }
      if (e.respondio === true) respLeads.set(l.key, l)
      if (e.respondio === false) noRespLeads.set(l.key, l)
    }
    const call = String(l.fecha_call || "").slice(0, 10)
    for (const p of l.pagos) if (en(p.fecha) && (!call || p.fecha.slice(0, 10) > call)) {
      cierres.push({ lead: l, tipo: p.tipo, monto: p.monto, fecha: p.fecha, closer: p.closer || l.closer })
      ga.cierres++; ga.cash += p.monto
    }
  }
  const cash = cierres.reduce((s, c) => s + c.monto, 0)
  const leadsCierre = new Map(cierres.map(c => [c.lead.key, c.lead]))
  const leadsReagenda = new Map(reagendas.map(x => [x.lead.key, x.lead]))
  return { reagendas, leadsReagenda, total, fups: total.fups, resp: total.resp, noResp: total.noResp, contactados: total.leads.size, respLeads, noRespLeads, tipos, arq, cierres, cash, leadsCierre,
    fees: cierres.filter(c => /fee/i.test(c.tipo)).length, cuotas: cierres.filter(c => /^cuota/i.test(c.tipo)).length }
}
type M = ReturnType<typeof metricas>
const flecha = (a: number, b: number) => a > b ? `▲ +${a - b}` : a < b ? `▼ ${a - b}` : "="

function cartera(leads: Lead[], hoy: string) {
  const activos = leads.filter(l => ["Activo", "Reagendó"].includes(l.seguimiento?.estado || "Activo"))
  return { activos, vencidos: activos.filter(l => l.seguimiento?.proximo_fup && l.seguimiento.proximo_fup < hoy), paraHoy: activos.filter(l => l.seguimiento?.proximo_fup === hoy) }
}

export function textoSeguimientos(leads: Lead[], hoy: string, periodo: Periodo, fecha: string, closer: string) {
  const r = rango(periodo, fecha), m = metricas(leads, r), ma = metricas(leads, anterior(periodo, r))
  const c = cartera(leads, hoy)
  const cuenta = (e: string) => c.activos.filter(l => l.etiquetas.includes(e)).length
  return [
    `📲 *REPORTE DE SEGUIMIENTOS · ${r.label.toUpperCase()}*`,
    closer !== "todos" ? `Closer: ${closer}` : "Equipo completo",
    "",
    "*ACTIVIDAD*",
    `• Seguimientos hechos: ${m.fups} (${flecha(m.fups, ma.fups)} vs anterior)`,
    `• Leads contactados: ${m.contactados}`,
    `• Respondieron: ${m.resp} · No respondieron: ${m.noResp} · Tasa de respuesta: ${pct(m.resp, m.resp + m.noResp)}`,
    `• Por tipo: ${TIPOS.filter(t => m.tipos[t]).map(t => `${t} ${m.tipos[t].fups}`).join(" · ") || "—"}`,
    "",
    "*RESULTADOS POR SEGUIMIENTO*",
    `• Re-agendas por seguimiento: ${m.reagendas.length} (anterior ${ma.reagendas.length})`,
    ...m.reagendas.map(x => `   📅 ${x.lead.nombre}${x.lead.closer ? ` · ${x.lead.closer}` : ""} · FUP ${x.r.fup}${x.r.plantilla ? ` · ${plantillaPorId(x.r.plantilla)?.nombre || x.r.plantilla}` : x.r.tipo ? ` · ${x.r.tipo}` : ""}`),
    `• Pagos después de la call: ${m.cierres.length} (${m.leadsCierre.size} lead${m.leadsCierre.size === 1 ? "" : "s"})`,
    `• Cash por seguimiento: ${usd(m.cash)} (anterior ${usd(ma.cash)})`,
    `• Fees: ${m.fees} · Cuotas: ${m.cuotas}`,
    ...(m.cierres.length ? m.cierres.map(x => `   ✅ ${x.lead.nombre} · ${x.tipo} · ${usd(x.monto)}${x.closer ? ` · ${x.closer}` : ""} · ${x.lead.fups_hechos} FUP`) : ["   Sin cierres por seguimiento en el período"]),
    "",
    "*POR SEGUIMIENTO*",
    ...lineasPlantillas(leads, r),
    "",
    "*CARTERA ACTIVA (hoy)*",
    `• Leads en seguimiento: ${c.activos.length}`,
    `• Calificados ${cuenta("calificado")} · Presentados ${cuenta("presentado")} · No show ${cuenta("no_show")} · Fee ${cuenta("fee")} · Cuota ${cuenta("cuota")}`,
    `• Para hoy: ${c.paraHoy.length} · Vencidos: ${c.vencidos.length}`,
  ].join("\n")
}

export { rango, anterior, metricas, cartera, TIPOS, usd, rango as rangoPeriodo }
export type { M }

// ───────────────────────── Panel de arriba ─────────────────────────
type Detalle = { titulo: string; formula: string; leads: Lead[]; extra?: (l: Lead) => string }

export function PanelSeguimientos({ leads, hoy, periodo, setPeriodo, fecha, setFecha, closer, setCloser, closers, soloPropios, onAbrir, sinFiltros }: {
  leads: Lead[]; hoy: string; periodo: Periodo; setPeriodo: (p: Periodo) => void; fecha: string; setFecha: (f: string) => void
  closer: string; setCloser: (c: string) => void; closers: string[]; soloPropios: boolean; onAbrir: (key: string) => void; sinFiltros?: boolean
}) {
  const [copiado, setCopiado] = useState(false)
  const [det, setDet] = useState<Detalle | null>(null)
  const r = rango(periodo, fecha)
  const m = useMemo(() => metricas(leads, r), [leads, r.desde, r.hasta])
  const ma = useMemo(() => metricas(leads, anterior(periodo, r)), [leads, periodo, r.desde])
  const c = useMemo(() => cartera(leads, hoy), [leads, hoy])
  const copiar = () => { navigator.clipboard.writeText(textoSeguimientos(leads, hoy, periodo, fecha, closer)); setCopiado(true); setTimeout(() => setCopiado(false), 2500) }
  const fupsDe = (l: Lead) => `${l.fups_hechos} FUP · ${l.calificacion || "sin scoring"}`
  const cierreDe = (l: Lead) => m.cierres.filter(x => x.lead.key === l.key).map(x => `${x.tipo} ${usd(x.monto)}`).join(" + ")

  const tarjetas: { t: string; v: string; sub: string; color: string; d: Detalle }[] = [
    { t: "FUP hechos", v: String(m.fups), sub: `${flecha(m.fups, ma.fups)} vs anterior (${ma.fups})`, color: "text-white", d: { titulo: "FUP hechos", formula: "Seguimientos marcados como hechos con fecha dentro del período. Lista: los leads que recibieron al menos uno.", leads: [...m.total.leads.values()], extra: fupsDe } },
    { t: "Leads contactados", v: String(m.contactados), sub: `${m.contactados ? (m.fups / m.contactados).toFixed(1) : "0"} FUP por lead`, color: "text-white", d: { titulo: "Leads contactados", formula: "Leads distintos con al menos un FUP hecho en el período.", leads: [...m.total.leads.values()], extra: fupsDe } },
    { t: "Tasa de respuesta", v: pct(m.resp, m.resp + m.noResp), sub: `${m.resp} respondieron · ${m.noResp} no`, color: "text-blue-400", d: { titulo: "Respondieron", formula: "FUP con «respondió» ÷ FUP con efectividad cargada (respondió + no respondió). Lista: leads que respondieron algún FUP del período.", leads: [...m.respLeads.values()], extra: fupsDe } },
    { t: "Re-agendas", v: String(m.reagendas.length), sub: `${flecha(m.reagendas.length, ma.reagendas.length)} vs anterior (${ma.reagendas.length})`, color: "text-violet-400", d: { titulo: "Re-agendas por seguimiento", formula: "Leads que volvieron a agendar en el período: agenda nueva de la misma persona creada después de su call, o «agendó» marcado en el FUP. Se le atribuye al último seguimiento hecho antes.", leads: [...m.leadsReagenda.values()], extra: l => m.reagendas.filter(x => x.lead.key === l.key).map(x => `FUP ${x.r.fup}${x.r.plantilla ? ` · ${plantillaPorId(x.r.plantilla)?.nombre || ""}` : ""}`).join(" + ") } },
    { t: "Cierres por seguimiento", v: String(m.leadsCierre.size), sub: `${m.cierres.length} pagos · ${m.fees} fee · ${m.cuotas} cuota`, color: "text-emerald-400", d: { titulo: "Cierres por seguimiento", formula: "Leads con un pago cargado en el período y DESPUÉS del día de su llamada (lo pagado en la llamada no cuenta).", leads: [...m.leadsCierre.values()], extra: cierreDe } },
    { t: "Cash por seguimiento", v: `$${m.cash.toLocaleString("es-AR")}`, sub: `anterior $${ma.cash.toLocaleString("es-AR")}`, color: "text-emerald-400", d: { titulo: "Cash por seguimiento", formula: "Suma de los pagos posteriores a la llamada, cargados en el período.", leads: [...m.leadsCierre.values()], extra: cierreDe } },
    { t: "Vencidos / para hoy", v: `${c.vencidos.length} / ${c.paraHoy.length}`, sub: `${c.activos.length} leads activos`, color: c.vencidos.length ? "text-red-400" : "text-white", d: { titulo: "Vencidos y para hoy", formula: "Seguimientos activos con próximo contacto anterior a hoy (vencidos) o igual a hoy. No depende del período.", leads: [...c.vencidos, ...c.paraHoy], extra: l => `próximo ${l.seguimiento?.proximo_fup}${l.seguimiento?.proximo_fup === hoy ? " (hoy)" : " (vencido)"}` } },
  ]
  const maxTipo = Math.max(1, ...TIPOS.map(t => m.tipos[t]?.fups || 0))

  return <div className="space-y-5">
    {!sinFiltros && <Card className="border-white/10 bg-zinc-900/50 p-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
        <div>
          <label className="text-xs font-medium text-zinc-400">Período</label>
          <Select value={periodo} onValueChange={v => setPeriodo(v as Periodo)}><SelectTrigger className="mt-1 border-white/10 bg-zinc-900"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="dia">Día (Diario)</SelectItem><SelectItem value="semana">Semana (Weekly)</SelectItem><SelectItem value="mes">Mes (Monthly)</SelectItem></SelectContent></Select>
        </div>
        <div>
          <label className="text-xs font-medium text-zinc-400">{periodo === "dia" ? "Fecha del día" : periodo === "semana" ? "Semana de" : "Mes de"}</label>
          <input type={periodo === "mes" ? "month" : "date"} value={periodo === "mes" ? fecha.slice(0, 7) : fecha}
            onChange={e => setFecha(e.target.value ? (periodo === "mes" ? `${e.target.value}-01` : e.target.value) : hoy)}
            className="mt-1 flex h-10 w-full rounded-md border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-emerald-500" />
        </div>
        <div>
          <label className="text-xs font-medium text-zinc-400">Closer</label>
          <Select value={closer} onValueChange={setCloser} disabled={soloPropios}><SelectTrigger className="mt-1 border-white/10 bg-zinc-900"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="todos">Todos los closers</SelectItem>{closers.map(x => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select>
        </div>
        <div className="flex items-end">
          <Button onClick={copiar} className="h-10 w-full bg-emerald-600 font-semibold text-white hover:bg-emerald-500">
            {copiado ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}{copiado ? "¡Copiado!" : "Copiar WhatsApp"}
          </Button>
        </div>
      </div>
    </Card>}

    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider">Métricas de seguimiento · {r.label}</span>
        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] text-emerald-300">💡 Pulsá «Ver información» para ver la fórmula y los leads reales</span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-7">
        {tarjetas.map(x => <Card key={x.t} className="flex flex-col justify-between border-white/10 bg-zinc-900/40 p-3">
          <div><p className="text-xs font-semibold">{x.t}</p><p className={cn("mt-1 text-2xl font-bold tabular-nums", x.color)}>{x.v}</p><p className="text-[11px] text-muted-foreground">{x.sub}</p></div>
          <VerInfo onClick={() => setDet(x.d)} />
        </Card>)}
      </div>
    </div>

    <div>
      <p className="mb-2 text-xs font-bold uppercase tracking-wider">Efectividad por tipo de seguimiento</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
        {TIPOS.map(t => { const g = m.tipos[t] || grupo(); return <Card key={t} className="flex flex-col justify-between border-white/10 bg-zinc-900/40 p-3">
          <div>
            <p className="text-xs font-semibold">{t}</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{g.fups} <span className="text-xs font-normal text-muted-foreground">FUP</span></p>
            <div className="mt-1 h-1.5 rounded bg-white/5"><div className="h-full rounded bg-blue-500" style={{ width: `${(g.fups / maxTipo) * 100}%` }} /></div>
            <p className="mt-1 text-[11px] text-muted-foreground">respuesta {pct(g.resp, g.resp + g.noResp)} · {g.leads.size} leads</p>
          </div>
          <VerInfo onClick={() => setDet({ titulo: `FUP por ${t}`, formula: `Seguimientos hechos del tipo «${t}» en el período. Respuesta = respondió ÷ (respondió + no respondió).`, leads: [...g.leads.values()], extra: fupsDe })} />
        </Card> })}
      </div>
    </div>

    <div>
      <div className="mb-2 flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-wider">Arquetipos en seguimiento</p><span className="text-[11px] text-muted-foreground">Mismo macro arquetipo que el Resumen de ventas</span></div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
        {MACROS.map(a => { const g = m.arq[a] || grupo(); const cartA = c.activos.filter(l => (l.arquetipo || "SIN CLASIFICAR") === a); return <Card key={a} className="flex flex-col justify-between border-white/10 bg-zinc-900/40 p-3">
          <div>
            <p className={cn("text-xs font-bold", a === "SIN CLASIFICAR" ? "text-amber-400" : a === "EMPLEADO" ? "text-blue-400" : "text-emerald-400")}>{a}</p>
            <div className="mt-1 flex items-end justify-between"><p className="text-2xl font-bold">{cartA.length} <span className="text-xs font-normal text-muted-foreground">activos</span></p><p className="text-right text-sm font-semibold text-emerald-400">{g.cierres} cierres<br /><span className="text-[11px] font-normal text-muted-foreground">{usd(g.cash)}</span></p></div>
            <p className="mt-1 border-t border-white/5 pt-1 text-[11px] text-muted-foreground">{g.fups} FUP en el período · respuesta {pct(g.resp, g.resp + g.noResp)}</p>
          </div>
          <VerInfo onClick={() => setDet({ titulo: `${a} · en seguimiento`, formula: "Leads activos de este arquetipo (Activo o Reagendó). Cierres y cash = pagos posteriores a la call en el período.", leads: cartA, extra: fupsDe })} texto="Ver información y leads" />
        </Card> })}
      </div>
    </div>

    <Dialog open={!!det} onOpenChange={o => { if (!o) setDet(null) }}>
      <DialogContent className="max-h-[85vh] max-w-xl overflow-y-auto">
        <DialogTitle>{det?.titulo} ({det?.leads.length || 0})</DialogTitle>
        <p className="rounded-lg bg-muted p-2 text-xs">{det?.formula}</p>
        <div className="divide-y rounded-xl border">
          {!det?.leads.length && <p className="p-4 text-center text-sm text-muted-foreground">Sin leads en este período.</p>}
          {det?.leads.map(l => <button key={l.key} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted/50" onClick={() => { setDet(null); onAbrir(l.key) }}>
            <span className="truncate font-medium">{l.nombre}<span className="ml-2 text-xs text-muted-foreground">{l.closer || ""}</span></span>
            <span className="shrink-0 text-xs text-muted-foreground">{det.extra?.(l)}</span>
          </button>)}
        </div>
        <p className="text-[11px] text-muted-foreground">Tocá un lead para abrir su ficha.</p>
      </DialogContent>
    </Dialog>
  </div>
}

function VerInfo({ onClick, texto = "Ver información" }: { onClick: () => void; texto?: string }) {
  return <Button variant="ghost" onClick={onClick} className="mt-3 flex h-7 w-full items-center justify-center gap-1 border border-emerald-500/30 bg-emerald-500/10 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25">
    <Info className="h-3 w-3 text-emerald-400" />{texto}
  </Button>
}

// ───────────────────────── Columna derecha ─────────────────────────
export function ResumenSeguimientos({ leads, hoy, periodo, fecha, closer }: { leads: Lead[]; hoy: string; periodo: Periodo; fecha: string; closer: string }) {
  const [comp, setComp] = useState<Periodo>("dia")
  const [copiado, setCopiado] = useState(false)
  const texto = useMemo(() => textoSeguimientos(leads, hoy, periodo, fecha, closer), [leads, hoy, periodo, fecha, closer])
  const filas = useMemo(() => {
    const out: { label: string; m: M }[] = []
    let x = rango(comp, hoy)
    for (let i = 0; i < (comp === "dia" ? 7 : comp === "semana" ? 6 : 4); i++) { out.push({ label: comp === "semana" ? `${corto(x.desde)}–${corto(x.hasta)}` : x.label, m: metricas(leads, x) }); x = anterior(comp, x) }
    return out
  }, [leads, comp, hoy])
  const copiar = () => { navigator.clipboard.writeText(texto); setCopiado(true); setTimeout(() => setCopiado(false), 2500) }

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-500">Preview para WhatsApp</h3>
      <Button variant="outline" size="sm" onClick={copiar} className="h-8 border-emerald-500/30 text-xs text-emerald-500 hover:bg-emerald-500/10">
        {copiado ? <Check className="mr-1.5 h-3.5 w-3.5" /> : <Copy className="mr-1.5 h-3.5 w-3.5" />}{copiado ? "Copiado!" : "Copiar"}
      </Button>
    </div>
    <Card className="border-white/10 bg-zinc-950 p-4 font-mono text-xs">
      <textarea readOnly value={texto} rows={22} onClick={copiar} title="Tocá para copiar" className="w-full cursor-pointer resize-none bg-transparent font-mono text-xs text-zinc-200 outline-none" />
    </Card>
    <Card className="p-4">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-bold uppercase tracking-wider">Comparativa</p>
        <div className="flex gap-1">{(["dia", "semana", "mes"] as const).map(p => <Button key={p} size="sm" className="h-6 px-2 text-[11px]" variant={comp === p ? "default" : "ghost"} onClick={() => setComp(p)}>{p === "dia" ? "Días" : p === "semana" ? "Semanas" : "Meses"}</Button>)}</div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs tabular-nums">
          <thead><tr className="border-b text-left text-muted-foreground"><th className="py-1">Período</th><th className="text-right">FUP</th><th className="text-right">Leads</th><th className="text-right">Resp.</th><th className="text-right">Cierres</th><th className="text-right">Cash</th></tr></thead>
          <tbody>{filas.map((f, i) => <tr key={f.label} className={cn("border-b last:border-0", i === 0 && "font-semibold")}>
            <td className="py-1 capitalize">{f.label}</td><td className="text-right">{f.m.fups}</td><td className="text-right">{f.m.contactados}</td>
            <td className="text-right">{pct(f.m.resp, f.m.resp + f.m.noResp)}</td><td className="text-right">{f.m.leadsCierre.size}</td><td className="text-right">{f.m.cash ? usd(f.m.cash) : "—"}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="mt-2 text-[10px] text-muted-foreground">Cierre por seguimiento = pago cargado después del día de la call. Resp. = respondió sobre los FUP con efectividad cargada.</p>
    </Card>
  </div>
}

// ───────── Bloque de seguimientos dentro del Resumen de ventas (mismos filtros que el Resumen) ─────────
const fetcherF = (url: string) => fetch(url, { cache: "no-store" }).then(async r => { const b = await r.json(); if (!r.ok) throw new Error(b.error || "Error"); return b })
export function BloqueSeguimientosResumen({ periodo, fecha, closer }: { periodo: Periodo; fecha: string; closer: string }) {
  const { data, error, mutate, isLoading } = useSWR<{ leads: Lead[]; hoy: string; closers: string[]; yo: { soloPropios: boolean } }>(`/api/seguimientos/fichas?closer=${encodeURIComponent(closer || "todos")}`, fetcherF)
  const [sel, setSel] = useState<string | null>(null)
  const r = rango(periodo, fecha)
  const actual = (data?.leads || []).find(l => l.key === sel) || null
  return <div className="space-y-4">
    <div className="flex items-center justify-between border-t border-white/10 pt-4">
      <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-400">📲 Seguimientos · {r.label}</h3>
      <a href="/seguimientos" className="text-xs text-emerald-400 hover:underline">Ir a Seguimientos →</a>
    </div>
    {isLoading && <p className="text-xs text-muted-foreground">Cargando seguimientos…</p>}
    {error && <p className="text-xs text-red-400">No se pudieron cargar los seguimientos.</p>}
    {data && <>
      <PanelSeguimientos sinFiltros leads={data.leads} hoy={data.hoy} periodo={periodo} setPeriodo={() => {}} fecha={fecha} setFecha={() => {}}
        closer={closer} setCloser={() => {}} closers={data.closers} soloPropios={data.yo.soloPropios} onAbrir={setSel} />
      <ComparativaTipos leads={data.leads} rango={r} etiqueta={r.label} onAbrir={setSel} />
    </>}
    <FichaPorKey lead={actual} hoy={data?.hoy || ""} onCerrar={() => setSel(null)} onCambio={() => mutate()} onAlta={setSel} />
  </div>
}
