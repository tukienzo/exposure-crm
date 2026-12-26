"use client"

import { useMemo, useState } from "react"
import useSWR from "swr"
import { Download, ExternalLink, MessageCircle, RefreshCw, Search } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { RECURSOS, diaRegistro, linkWhatsapp, nombreRecurso, origenDe, type LeadMagnet } from "@/lib/lead-magnets"

const VERDE = "#34d399", AMBAR = "#fbbf24", POR_PAGINA = 100
const fetcher = (url: string) => fetch(url).then(async (r) => { const b = await r.json(); if (!r.ok) throw new Error(b.error || "No se pudo cargar"); return b })
const pct = (n: number, d: number) => (d ? `${(Math.round((n / d) * 1000) / 10).toLocaleString("es-AR")} %` : "—")
const ddmm = (f: string) => f.split("-").reverse().slice(0, 2).join("/")
const hora = (iso: string | null) => iso ? new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }) : "—"
const control = "h-10 rounded-lg border border-white/10 bg-black/30 px-3 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-white/30"
type Estado = "todos" | "confirmados" | "sin"

function Barra({ si, total }: { si: number; total: number }) {
  return <div className="flex h-2.5 w-full gap-[2px] overflow-hidden rounded bg-white/5" role="img" aria-label={`Confirmaron ${pct(si, total)}`}>
    {si > 0 && <div style={{ width: `${(si / total) * 100}%`, background: VERDE }} />}
    {total - si > 0 && <div style={{ width: `${((total - si) / total) * 100}%`, background: AMBAR }} />}
  </div>
}

function agrupar(leads: LeadMagnet[], clave: (l: LeadMagnet) => string) {
  const m = new Map<string, { total: number; si: number }>()
  for (const l of leads) {
    const g = m.get(clave(l)) || { total: 0, si: 0 }
    g.total++; if (l.verificado_at) g.si++
    m.set(clave(l), g)
  }
  return [...m.entries()]
}

function bajarCsv(leads: LeadMagnet[]) {
  // Lo escribe gente de afuera: un valor que empieza como fórmula se neutraliza para Excel.
  const celda = (v: string | number) => { const s = String(v); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"` }
  const filas = [["Nombre", "Correo", "WhatsApp", "País", "Lead magnet", "Origen", "Registro", "Confirmó", "Entradas"],
    ...leads.map((l) => [l.nombre, l.email, l.telefono, l.pais || "", nombreRecurso(l.recurso), origenDe(l), hora(l.creado_at), l.verificado_at ? hora(l.verificado_at) : "No", l.accesos])]
  const url = URL.createObjectURL(new Blob(["\ufeff" + filas.map((f) => f.map(celda).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }))
  const a = document.createElement("a"); a.href = url; a.download = `lead-magnets-${diaRegistro(new Date().toISOString())}.csv`; a.click()
  URL.revokeObjectURL(url)
}

export default function LeadMagnetsPage() {
  const { data, error, isLoading, isValidating, mutate } = useSWR<{ leads: LeadMagnet[] }>("/api/lead-magnets", fetcher, { refreshInterval: 60000 })
  const [recurso, setRecurso] = useState("todos")
  const [dias, setDias] = useState(0)
  const [estado, setEstado] = useState<Estado>("todos")
  const [texto, setTexto] = useState("")
  const [ver, setVer] = useState(POR_PAGINA)

  const todos = useMemo(() => data?.leads || [], [data])
  const recursos = useMemo(() => [...new Set([...Object.keys(RECURSOS), ...todos.map((l) => l.recurso)])], [todos])
  const base = useMemo(() => {
    const desde = dias ? diaRegistro(new Date(Date.now() - (dias - 1) * 86400000).toISOString()) : ""
    return todos.filter((l) => (recurso === "todos" || l.recurso === recurso) && diaRegistro(l.creado_at) >= desde)
  }, [todos, recurso, dias])
  const si = base.filter((l) => l.verificado_at).length
  const no = base.length - si
  const porDia = useMemo(() => agrupar(base, (l) => diaRegistro(l.creado_at)).sort(([a], [b]) => a.localeCompare(b)).slice(-30), [base])
  const porOrigen = useMemo(() => agrupar(base, origenDe).sort(([, a], [, b]) => b.total - a.total).slice(0, 8), [base])
  const max = Math.max(1, ...porDia.map(([, d]) => d.total))
  const lista = useMemo(() => {
    const q = texto.trim().toLowerCase()
    return base.filter((l) => (estado === "todos" || (estado === "confirmados") === !!l.verificado_at) && (!q || `${l.nombre} ${l.email} ${l.telefono}`.toLowerCase().includes(q)))
  }, [base, estado, texto])

  return <div className="space-y-5 p-4 md:p-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold">Administrador de Lead Magnets</h1>
        <p className="mt-1 text-sm text-muted-foreground">Quién se registró en tus recursos gratis y quién confirmó el correo.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <select aria-label="Lead magnet" className={cn(control, "max-w-full")} value={recurso} onChange={(e) => setRecurso(e.target.value)}>
          <option value="todos">Todos los lead magnets</option>
          {recursos.map((r) => <option key={r} value={r}>{nombreRecurso(r)}</option>)}
        </select>
        <select aria-label="Período" className={control} value={dias} onChange={(e) => setDias(Number(e.target.value))}>
          <option value={0}>Desde siempre</option><option value={1}>Hoy</option><option value={7}>Últimos 7 días</option><option value={30}>Últimos 30 días</option>
        </select>
        <button type="button" aria-label="Actualizar" onClick={() => mutate()} className={cn(control, "inline-flex items-center")}><RefreshCw className={cn("h-4 w-4", isValidating && "animate-spin")} /></button>
      </div>
    </div>

    {error && <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error.message}. <button type="button" className="underline" onClick={() => mutate()}>Reintentar</button></div>}
    {isLoading && <p className="text-sm text-muted-foreground">Cargando registros…</p>}

    {data && <>
      <div className="grid gap-3 sm:grid-cols-3">
        {([["Se registraron", base.length, "100 %", undefined], ["Confirmaron el correo", si, pct(si, base.length), VERDE], ["No confirmaron", no, pct(no, base.length), AMBAR]] as const).map(([t, n, p, c]) =>
          <Card key={t} className="border-white/10 bg-white/[.035]"><CardContent className="p-5">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">{c && <span className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} />}{t}</p>
            <p className="mt-2 text-3xl font-bold tabular-nums">{n.toLocaleString("es-AR")}{c && <span className="ml-2 text-lg font-semibold text-muted-foreground">{p}</span>}</p>
          </CardContent></Card>)}
      </div>

      {base.length > 0 && <div className="grid gap-3 lg:grid-cols-2">
        <Card className="border-white/10 bg-white/[.035]">
          <CardHeader className="pb-2"><CardTitle className="text-base">Registros por día</CardTitle></CardHeader>
          <CardContent><div className="flex h-44 items-end gap-1.5">
            {porDia.map(([d, x]) => <div key={d} title={`${ddmm(d)}: ${x.total} registros, ${x.si} confirmaron (${pct(x.si, x.total)})`} className="flex h-full min-w-0 max-w-16 flex-1 flex-col justify-end text-center text-[11px] text-muted-foreground">
              <span className="font-bold text-white/80">{x.total}</span>
              <div className="my-1 flex flex-col-reverse gap-[2px] overflow-hidden rounded-t" style={{ height: `${(x.total / max) * 75}%` }}>
                {x.si > 0 && <div style={{ flexGrow: x.si, background: VERDE }} />}{x.total > x.si && <div style={{ flexGrow: x.total - x.si, background: AMBAR }} />}
              </div>
              <span className="truncate">{ddmm(d)}</span>
            </div>)}
          </div></CardContent>
        </Card>
        <Card className="border-white/10 bg-white/[.035]">
          <CardHeader className="pb-2"><CardTitle className="text-base">De dónde vienen</CardTitle></CardHeader>
          <CardContent className="space-y-3">{porOrigen.map(([o, x]) => <div key={o} className="space-y-1.5">
            <div className="flex justify-between gap-3 text-sm"><span className="truncate" title={o}>{o}</span><span className="shrink-0 tabular-nums text-muted-foreground">{x.total} · {pct(x.si, x.total)} confirmó</span></div>
            <Barra si={x.si} total={x.total} />
          </div>)}</CardContent>
        </Card>
      </div>}

      <Card className="border-white/10 bg-white/[.035]">
        <CardHeader className="gap-3 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-56 flex-1"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <input aria-label="Buscar" placeholder="Buscar por nombre, correo o teléfono" className={cn(control, "w-full pl-9")} value={texto} onChange={(e) => { setTexto(e.target.value); setVer(POR_PAGINA) }} /></div>
            {([["todos", "Todos"], ["confirmados", "Confirmaron"], ["sin", "No confirmaron"]] as const).map(([v, t]) =>
              <button key={v} type="button" aria-pressed={estado === v} onClick={() => { setEstado(v); setVer(POR_PAGINA) }} className={cn(control, estado === v && "bg-white font-semibold text-black")}>{t}</button>)}
            <button type="button" disabled={!lista.length} onClick={() => bajarCsv(lista)} className={cn(control, "inline-flex items-center gap-2 disabled:opacity-40")}><Download className="h-4 w-4" />Descargar</button>
          </div>
        </CardHeader>
        <CardContent>
          {lista.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">{base.length ? "Nadie coincide con ese filtro." : "Todavía no hay registros en este período."}</p> :
            <div className="overflow-x-auto"><Table>
              <TableHeader><TableRow><TableHead>Persona</TableHead><TableHead>WhatsApp</TableHead><TableHead>Lead magnet</TableHead><TableHead>Origen</TableHead><TableHead>Registro</TableHead><TableHead>Correo</TableHead><TableHead className="text-right">Entradas</TableHead></TableRow></TableHeader>
              <TableBody>{lista.slice(0, ver).map((l) => <TableRow key={l.id}>
                <TableCell><p className="font-semibold">{l.nombre}</p><a className="text-xs text-muted-foreground hover:underline" href={`mailto:${l.email}`}>{l.email}</a></TableCell>
                <TableCell className="whitespace-nowrap"><a href={linkWhatsapp(l)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-emerald-300 hover:underline"><MessageCircle className="h-4 w-4" />{l.telefono}</a></TableCell>
                <TableCell>{RECURSOS[l.recurso] ? <a href={`https://exposure.com.ar${RECURSOS[l.recurso].ruta}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">{nombreRecurso(l.recurso)}<ExternalLink className="h-3 w-3" /></a> : l.recurso}</TableCell>
                <TableCell className="max-w-48 truncate" title={origenDe(l)}>{origenDe(l)}</TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">{hora(l.creado_at)}</TableCell>
                <TableCell className="whitespace-nowrap"><span className="inline-flex items-center gap-1.5" title={l.verificado_at ? `Confirmó el ${hora(l.verificado_at)}` : undefined}><span className="h-2 w-2 rounded-full" style={{ background: l.verificado_at ? VERDE : AMBAR }} />{l.verificado_at ? "Confirmó" : "No confirmó"}</span></TableCell>
                <TableCell className="text-right tabular-nums">{l.accesos}</TableCell>
              </TableRow>)}</TableBody>
            </Table></div>}
          {lista.length > ver && <button type="button" onClick={() => setVer(ver + POR_PAGINA)} className={cn(control, "mt-4 w-full")}>Ver más ({lista.length - ver})</button>}
        </CardContent>
      </Card>
    </>}
  </div>
}
