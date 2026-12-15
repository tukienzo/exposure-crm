"use client"

// Tipos de seguimiento (Nahuel, 14/12/2026): qué mensaje del catálogo funcionó mejor.
// Cada FUP guarda el seguimiento usado (fups.N.plantilla). Por cada uno se mide:
//   enviados · leads · respondieron (sobre los que tienen la efectividad cargada) ·
//   compras = pagos posteriores a la call atribuidos al ÚLTIMO FUP hecho antes del pago (último toque) · cash.
// Galería (categoría «Tipos de seguimiento» de la lista) + comparativa (columna derecha).

import { useMemo, useState } from "react"
import useSWR from "swr"
import { Info, Plus, Trash2, Upload } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { MOMENTOS, TIPOS_FUP, registrarPlantillas, todasPlantillas, type PlantillaSeguimiento } from "@/lib/seguimientos-plantillas"
import type { LeadSeguimiento as Lead } from "@/components/ventas/seguimientos-fichas"
import { reagendasDe } from "@/lib/seguimientos-reagendas"

export type Rango = { desde: string; hasta: string } | null
type Stat = { enviados: number; resp: number; noResp: number; leads: Map<string, Lead>; compras: number; cash: number; compradores: Map<string, Lead>; respLeads: Map<string, Lead>; agendas: number; agendaron: Map<string, Lead> }
const nuevo = (): Stat => ({ enviados: 0, resp: 0, noResp: 0, leads: new Map(), compras: 0, cash: 0, compradores: new Map(), respLeads: new Map(), agendas: 0, agendaron: new Map() })
export const SIN = "_sin"
const pct = (a: number, b: number) => b ? `${Math.round((a / b) * 100)} %` : "—"
const usd = (n: number) => `USD ${n.toLocaleString("es-AR")}`

// Catálogo completo: el fijo del código + los cargados a mano (se registran al llegar, así plantillaPorId los encuentra).
const fetcherP = (url: string) => fetch(url, { cache: "no-store" }).then(r => r.ok ? r.json() : { plantillas: [] })
export function usePlantillas() {
  const { data, mutate } = useSWR<{ plantillas: PlantillaSeguimiento[] }>("/api/seguimientos/plantillas", fetcherP)
  if (data) registrarPlantillas(data.plantillas || [])
  return { plantillas: todasPlantillas(), recargar: mutate }
}

export function statsPlantillas(leads: Lead[], r: Rango) {
  const en = (f?: string | null) => !r || (!!f && f.slice(0, 10) >= r.desde && f.slice(0, 10) <= r.hasta)
  const out: Record<string, Stat> = {}
  const de = (id?: string) => (out[id || SIN] ||= nuevo())
  for (const l of leads) {
    const fups = Object.entries((l.seguimiento?.fups || {}) as Record<string, any>).filter(([k, e]) => /^\d+$/.test(k) && e?.hecho && e.fecha).map(([, e]) => e)
    for (const e of fups) {
      if (!en(e.fecha)) continue
      const s = de(e.plantilla)
      s.enviados++; s.leads.set(l.key, l)
      if (e.respondio === true) { s.resp++; s.respLeads.set(l.key, l) }
      if (e.respondio === false) s.noResp++
    }
    for (const r of reagendasDe(l.seguimiento?.fups, l.agendas_posteriores)) {
      if (!en(r.fecha)) continue
      const s = de(r.plantilla || undefined); s.agendas++; s.agendaron.set(l.key, l)
    }
    const call = String(l.fecha_call || "").slice(0, 10)
    for (const p of l.pagos) {
      const fp = p.fecha.slice(0, 10)
      if (!en(fp) || (call && fp <= call)) continue
      const ultimo = fups.filter(e => e.fecha <= fp).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).pop()
      if (!ultimo) continue
      const s = de(ultimo.plantilla)
      s.compras++; s.cash += p.monto; s.compradores.set(l.key, l)
    }
  }
  return out
}

function Foto({ src, onClick }: { src: string; onClick: () => void }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" onClick={onClick} className="h-28 w-auto cursor-zoom-in rounded-md border border-white/10 object-cover" />
}

type Ver = { titulo: string; leads: Lead[]; extra: (l: Lead) => string }
function ListaLeads({ ver, onCerrar, onAbrir }: { ver: Ver | null; onCerrar: () => void; onAbrir: (k: string) => void }) {
  return <Dialog open={!!ver} onOpenChange={o => { if (!o) onCerrar() }}>
    <DialogContent className="max-h-[85vh] max-w-xl overflow-y-auto">
      <DialogTitle>{ver?.titulo} ({ver?.leads.length || 0})</DialogTitle>
      <div className="divide-y rounded-xl border">
        {!ver?.leads.length && <p className="p-4 text-center text-sm text-muted-foreground">Sin leads.</p>}
        {ver?.leads.map(l => <button key={l.key} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted/50" onClick={() => { onCerrar(); onAbrir(l.key) }}>
          <span className="truncate font-medium">{l.nombre}<span className="ml-2 text-xs text-muted-foreground">{l.closer || ""}</span></span>
          <span className="shrink-0 text-xs text-muted-foreground">{ver.extra(l)}</span>
        </button>)}
      </div>
      <p className="text-[11px] text-muted-foreground">Tocá un lead para abrir su ficha.</p>
    </DialogContent>
  </Dialog>
}

// ───────── Galería: la categoría «Tipos de seguimiento» ─────────
export function GaleriaTipos({ leads, rango, etiqueta, onAbrir }: { leads: Lead[]; rango: Rango; etiqueta: string; onAbrir: (k: string) => void }) {
  const st = useMemo(() => statsPlantillas(leads, rango), [leads, rango?.desde, rango?.hasta])
  const [zoom, setZoom] = useState<string | null>(null)
  const [momento, setMomento] = useState<string>("Todos")
  const [ver, setVer] = useState<Ver | null>(null)
  const card = (p: PlantillaSeguimiento) => {
    const s = st[p.id] || nuevo()
    return <Card key={p.id} className="flex flex-col gap-2 border-white/10 bg-zinc-900/40 p-3">
      <div className="flex items-start justify-between gap-2">
        <div><p className="text-sm font-bold">{p.nombre}</p><p className="text-[11px] text-muted-foreground">{p.propia ? "Cargado a mano" : `Paso ${p.orden}`}{p.autor ? ` · de ${p.autor}` : ""}</p></div>
        <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-blue-400">{p.tipo}</span>
      </div>
      {p.momento && <span className="w-fit rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-400">{p.momento}</span>}
      {p.texto && <p title={p.texto} className="line-clamp-4 whitespace-pre-line rounded-lg bg-emerald-900/30 px-2 py-1 text-sm">{p.texto}</p>}
      {p.link && <a href={p.link} target="_blank" rel="noreferrer" className="truncate text-xs text-blue-400 hover:underline">{p.link}</a>}
      {p.objetivo && <p className="text-[11px] text-muted-foreground"><b>Objetivo:</b> {p.objetivo}</p>}
      {!!p.imagenes?.length && <div className="flex gap-2">{p.imagenes.map(i => <Foto key={i} src={i} onClick={() => setZoom(i)} />)}</div>}
      {p.archivos?.filter(a => !a.tipo.startsWith("image/")).map(a => a.tipo.startsWith("audio/") ? <audio key={a.url} controls preload="none" src={a.url} className="w-full" />
        : a.tipo.startsWith("video/") ? <video key={a.url} controls preload="metadata" src={a.url} className="max-h-60 w-full rounded-md border border-white/10" />
        : <a key={a.url} href={a.url} target="_blank" rel="noreferrer" className="truncate text-xs text-blue-400 hover:underline">📄 {a.nombre || "Archivo"}</a>)}
      <div className="grid grid-cols-5 gap-1 border-t border-white/5 pt-2 text-center">
        {[["Enviados", String(s.enviados)], ["Respuesta", pct(s.resp, s.resp + s.noResp)], ["Agendas", String(s.agendas)], ["Compras", String(s.compras)], ["Cash", s.cash ? `$${s.cash.toLocaleString("es-AR")}` : "—"]].map(([t, v]) =>
          <div key={t}><p className="text-base font-bold tabular-nums">{v}</p><p className="text-[10px] text-muted-foreground">{t}</p></div>)}
      </div>
      <Button variant="ghost" onClick={() => setVer({ titulo: p.nombre, leads: [...s.leads.values()], extra: l => s.compradores.has(l.key) ? "compró" : s.agendaron.has(l.key) ? "re-agendó" : s.respLeads.has(l.key) ? "respondió" : `${l.fups_hechos} FUP` })}
        className="flex h-7 w-full items-center justify-center gap-1 border border-emerald-500/30 bg-emerald-500/10 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25">
        <Info className="h-3 w-3" />Ver leads
      </Button>
    </Card>
  }
  const sin = st[SIN]
  const { plantillas, recargar } = usePlantillas()
  const [nuevoAbierto, setNuevoAbierto] = useState(false)
  const borrar = async (p: PlantillaSeguimiento) => {
    if (!confirm(`¿Borrar «${p.nombre}»? Los FUP que lo usaron quedan como «sin elegir».`)) return
    const r = await fetch(`/api/seguimientos/plantillas?id=${encodeURIComponent(p.id)}`, { method: "DELETE" })
    if (!r.ok) alert((await r.json().catch(() => ({}))).error || "No se pudo borrar")
    recargar()
  }
  return <div className="space-y-3 p-3">
    <Button size="sm" className="w-full gap-1 bg-emerald-600 text-white hover:bg-emerald-500" onClick={() => setNuevoAbierto(true)}><Plus className="h-4 w-4" />Agregar seguimiento nuevo</Button>
    <NuevoSeguimiento abierto={nuevoAbierto} onCerrar={() => setNuevoAbierto(false)} onCreado={() => recargar()} />
    <p className="text-xs text-muted-foreground">Seguimientos del catálogo · {etiqueta}. Para medir uno, elegilo en el FUP de la ficha («Seguimiento usado»). El recurso se elige según el momento del lead: no se le manda todo a todos.</p>
    <div className="flex flex-wrap gap-1">{["Todos", ...MOMENTOS].map(m => <Button key={m} size="sm" className="h-6 px-2 text-[11px]" variant={momento === m ? "default" : "outline"} onClick={() => setMomento(m)}>{m}</Button>)}</div>
    <div className="grid gap-3 md:grid-cols-2">{plantillas.filter(p => momento === "Todos" || p.momento === momento).map(p => <div key={p.id} className="relative">{card(p)}
      {p.propia && <button title="Borrar" onClick={() => borrar(p)} className="absolute bottom-12 right-3 text-muted-foreground hover:text-red-400"><Trash2 className="h-3.5 w-3.5" /></button>}</div>)}</div>
    {sin?.enviados ? <p className="text-[11px] text-muted-foreground">Además hay {sin.enviados} FUP sin seguimiento del catálogo elegido ({sin.compras} compras).</p> : null}
    <Dialog open={!!zoom} onOpenChange={o => { if (!o) setZoom(null) }}>
      <DialogContent className="max-w-md"><DialogTitle className="sr-only">Imagen</DialogTitle>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {zoom && <img src={zoom} alt="" className="max-h-[75vh] w-full rounded-lg object-contain" />}
      </DialogContent>
    </Dialog>
    <ListaLeads ver={ver} onCerrar={() => setVer(null)} onAbrir={onAbrir} />
  </div>
}

// ───────── Comparativa de seguimientos: columna derecha ─────────
export function ComparativaTipos({ leads, rango, etiqueta, onAbrir }: { leads: Lead[]; rango: Rango; etiqueta: string; onAbrir: (k: string) => void }) {
  const [todo, setTodo] = useState(false)
  const [orden, setOrden] = useState<"respuesta" | "agendas" | "compras" | "enviados">("respuesta")
  const [ver, setVer] = useState<Ver | null>(null)
  const st = useMemo(() => statsPlantillas(leads, todo ? null : rango), [leads, todo, rango?.desde, rango?.hasta])
  const { plantillas } = usePlantillas()
  const filas = [...plantillas.map(p => ({ id: p.id, nombre: p.nombre, img: p.imagenes?.[0], tipo: p.tipo, s: st[p.id] || nuevo() })),
    ...(st[SIN]?.enviados ? [{ id: SIN, nombre: "Sin elegir", img: undefined, tipo: "—", s: st[SIN] }] : [])]
  const tasa = (s: Stat) => s.resp + s.noResp ? s.resp / (s.resp + s.noResp) : -1
  filas.sort((a, b) => orden === "compras" ? b.s.compras - a.s.compras || b.s.cash - a.s.cash : orden === "agendas" ? b.s.agendas - a.s.agendas || b.s.enviados - a.s.enviados : orden === "enviados" ? b.s.enviados - a.s.enviados : tasa(b.s) - tasa(a.s) || b.s.enviados - a.s.enviados)
  const maxE = Math.max(1, ...filas.map(f => f.s.enviados))
  const ganador = [...filas].filter(f => f.id !== SIN && f.s.resp + f.s.noResp >= 3).sort((a, b) => tasa(b.s) - tasa(a.s))[0]
  const agendador = [...filas].filter(f => f.id !== SIN && f.s.agendas > 0).sort((a, b) => b.s.agendas - a.s.agendas || a.s.enviados - b.s.enviados)[0]

  return <Card className="space-y-3 border-white/10 bg-zinc-950 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-500">Comparativa de seguimientos</h3>
      <div className="flex gap-1">
        <Button size="sm" className="h-6 px-2 text-[11px]" variant={!todo ? "default" : "ghost"} onClick={() => setTodo(false)}>{etiqueta}</Button>
        <Button size="sm" className="h-6 px-2 text-[11px]" variant={todo ? "default" : "ghost"} onClick={() => setTodo(true)}>Histórico</Button>
      </div>
    </div>
    <div className="flex gap-1 text-[11px]">Ordenar por:
      {(["respuesta", "agendas", "compras", "enviados"] as const).map(o => <button key={o} onClick={() => setOrden(o)} className={cn("rounded px-1.5", orden === o ? "bg-emerald-500/20 text-emerald-300" : "text-muted-foreground")}>{o}</button>)}
    </div>
    {ganador && <p className="border-l-2 border-emerald-500 bg-zinc-900/60 px-2 py-1 text-[11px]">El que más respuesta saca: <b>{ganador.nombre}</b> ({pct(ganador.s.resp, ganador.s.resp + ganador.s.noResp)} sobre {ganador.s.resp + ganador.s.noResp} con dato).</p>}
    {agendador && <p className="border-l-2 border-violet-500 bg-zinc-900/60 px-2 py-1 text-[11px]">El que más re-agenda: <b>{agendador.nombre}</b> ({agendador.s.agendas} agenda{agendador.s.agendas === 1 ? "" : "s"} sobre {agendador.s.enviados} enviados).</p>}
    <div className="space-y-2">
      {filas.map(f => <button key={f.id} onClick={() => setVer({ titulo: f.nombre, leads: [...f.s.leads.values()], extra: l => f.s.compradores.has(l.key) ? "compró" : f.s.agendaron.has(l.key) ? "re-agendó" : f.s.respLeads.has(l.key) ? "respondió" : `${l.fups_hechos} FUP` })}
        className="flex w-full items-center gap-2 rounded-lg border border-white/5 p-2 text-left hover:bg-white/5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {f.img ? <img src={f.img} alt="" className="h-9 w-9 shrink-0 rounded object-cover" /> : <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-white/5 text-[9px] text-muted-foreground">{f.tipo}</span>}
        <div className="min-w-0 flex-1">
          <div className="flex justify-between text-[11px]"><span className="truncate font-semibold">{f.nombre}</span><span className="shrink-0 text-muted-foreground">{f.s.enviados} env.</span></div>
          <div className="mt-1 h-1.5 rounded bg-white/5"><div className="h-full rounded bg-sky-600" style={{ width: `${(f.s.enviados / maxE) * 100}%` }} /></div>
          <div className="mt-1 flex gap-3 text-[10px] text-muted-foreground">
            <span>respuesta <b className="text-zinc-200">{pct(f.s.resp, f.s.resp + f.s.noResp)}</b></span>
            <span>leads {f.s.leads.size}</span>
            <span>agendas <b className="text-violet-400">{f.s.agendas}</b></span>
            <span>compras <b className="text-emerald-400">{f.s.compras}</b></span>
            <span>{f.s.cash ? usd(f.s.cash) : ""}</span>
          </div>
        </div>
      </button>)}
    </div>
    <p className="text-[10px] text-muted-foreground">Respuesta = respondió ÷ FUP con efectividad cargada. Agenda = el lead volvió a agendar (agenda nueva creada después de la call, o «agendó» marcado en el FUP), atribuida al último seguimiento hecho antes. Compra = pago posterior a la call atribuido al último seguimiento hecho antes de pagar.</p>
    <ListaLeads ver={ver} onCerrar={() => setVer(null)} onAbrir={onAbrir} />
  </Card>
}

// ───────── Alta manual de un seguimiento (texto, audio, imagen, video, sticker…) ─────────
export function NuevoSeguimiento({ abierto, onCerrar, onCreado }: { abierto: boolean; onCerrar: () => void; onCreado: (p: PlantillaSeguimiento) => void }) {
  const [f, setF] = useState({ nombre: "", tipo: "Texto", momento: "", texto: "", link: "", objetivo: "" })
  const [archivos, setArchivos] = useState<{ url: string; tipo: string; nombre: string }[]>([])
  const [subiendo, setSubiendo] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [err, setErr] = useState("")
  const set = (k: keyof typeof f, v: string) => setF(x => ({ ...x, [k]: v }))
  const reset = () => { setF({ nombre: "", tipo: "Texto", momento: "", texto: "", link: "", objetivo: "" }); setArchivos([]); setErr("") }

  const subir = async (lista: FileList | null) => {
    if (!lista?.length) return
    setSubiendo(true); setErr("")
    try {
      for (const file of Array.from(lista)) {
        if (file.size > 50 * 1024 * 1024) throw new Error(`«${file.name}» pesa más de 50 MB`)
        const r = await fetch("/api/seguimientos/plantillas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subir: { nombre: file.name, tipo: file.type } }) })
        const b = await r.json(); if (!r.ok) throw new Error(b.error || "No se pudo preparar la subida")
        const up = await fetch(b.url_subida, { method: "PUT", headers: { "Content-Type": file.type, "x-upsert": "false" }, body: file })
        if (!up.ok) throw new Error(`No se pudo subir «${file.name}»`)
        setArchivos(a => [...a, { url: b.url, tipo: file.type, nombre: file.name }])
        if (f.tipo === "Texto") set("tipo", file.type.startsWith("audio/") ? "Audio" : file.type.startsWith("video/") ? "Video 1 VW" : "Imagen")
      }
    } catch (e) { setErr(e instanceof Error ? e.message : "Error al subir") } finally { setSubiendo(false) }
  }
  const guardar = async () => {
    if (!f.nombre.trim()) { setErr("Poné un nombre"); return }
    setGuardando(true); setErr("")
    try {
      const r = await fetch("/api/seguimientos/plantillas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, archivos }) })
      const b = await r.json(); if (!r.ok) throw new Error(b.error || "No se pudo guardar")
      onCreado(b); reset(); onCerrar()
    } catch (e) { setErr(e instanceof Error ? e.message : "Error") } finally { setGuardando(false) }
  }
  const NADA = "__nada"
  return <Dialog open={abierto} onOpenChange={o => { if (!o) onCerrar() }}>
    <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
      <DialogTitle>Agregar seguimiento nuevo</DialogTitle>
      <div className="space-y-2 text-sm">
        <Input placeholder="Nombre (ej. «¿Puedo hacerte una pregunta?»)" value={f.nombre} onChange={e => set("nombre", e.target.value)} />
        <div className="grid grid-cols-2 gap-2">
          <Select value={f.tipo} onValueChange={v => set("tipo", v)}><SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{TIPOS_FUP.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
          <Select value={f.momento || NADA} onValueChange={v => set("momento", v === NADA ? "" : v)}><SelectTrigger><SelectValue placeholder="Momento del lead" /></SelectTrigger>
            <SelectContent><SelectItem value={NADA}>Cualquier momento</SelectItem>{MOMENTOS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent></Select>
        </div>
        <Textarea rows={4} placeholder="Texto del mensaje (o guion del audio / video)" value={f.texto} onChange={e => set("texto", e.target.value)} />
        <label className={cn("flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 p-3 text-xs text-muted-foreground hover:bg-white/5", subiendo && "opacity-60")}>
          <Upload className="h-4 w-4" />{subiendo ? "Subiendo…" : "Subir archivo: imagen, sticker, audio, video o PDF (hasta 50 MB)"}
          <input type="file" multiple hidden disabled={subiendo} accept="image/*,audio/*,video/*,application/pdf" onChange={e => { subir(e.target.files); e.target.value = "" }} />
        </label>
        {archivos.map(a => <div key={a.url} className="flex items-center justify-between rounded border border-white/10 px-2 py-1 text-xs">
          <span className="truncate">{a.tipo.startsWith("image/") ? "🖼️" : a.tipo.startsWith("audio/") ? "🎙️" : a.tipo.startsWith("video/") ? "🎬" : "📄"} {a.nombre}</span>
          <button onClick={() => setArchivos(x => x.filter(y => y.url !== a.url))} className="text-muted-foreground hover:text-red-400"><Trash2 className="h-3.5 w-3.5" /></button>
        </div>)}
        <Input placeholder="Link (opcional)" value={f.link} onChange={e => set("link", e.target.value)} />
        <Textarea rows={2} placeholder="Objetivo: para qué se manda y cuándo (opcional)" value={f.objetivo} onChange={e => set("objetivo", e.target.value)} />
        {err && <p className="text-xs text-red-400">{err}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onCerrar}>Cancelar</Button>
          <Button disabled={guardando || subiendo} onClick={guardar}>{guardando ? "Guardando…" : "Guardar seguimiento"}</Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
}
