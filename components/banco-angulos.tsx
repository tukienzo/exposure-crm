"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { Checkbox } from "@/components/ui/checkbox"
import { Loader2, Merge, Plus, Save, Search, Trash2, EyeOff, Eye, X } from "lucide-react"
import { useAngulos } from "@/lib/use-angulos"
import { colorAngulo, CATEGORIAS_CON_COLOR } from "@/lib/colores-angulo"
import type { AnguloBanco } from "@/lib/angulos-exposure"

// Banco de ángulos: la lista que alimenta el desplegable de ángulo de cada pieza de contenido
// y la rotación de Volumen. Editable acá mismo; antes había que tocar el código.

type Borrador = { titulo: string; dolor: string; notas: string }

export function BancoAngulos() {
  const { angulos, dolores, cargando, error, recargar } = useAngulos()
  const [editando, setEditando] = useState<string | null>(null)
  const [borrador, setBorrador] = useState<Borrador>({ titulo: "", dolor: "", notas: "" })
  const [creando, setCreando] = useState(false)
  const [nuevo, setNuevo] = useState<Borrador>({ titulo: "", dolor: "", notas: "" })
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)
  const [verInactivos, setVerInactivos] = useState(false)

  const [busca, setBusca] = useState("")
  // Unir repetidos: null = apagado; si no, los ids marcados, cuál queda y con qué título y categoría.
  const [unir, setUnir] = useState<{ ids: string[]; queda: string; titulo: string; dolor: string } | null>(null)

  const sinTildes = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  const visibles = angulos
    .filter((a) => verInactivos || a.activo)
    .filter((a) => unir?.ids.includes(a.id) || sinTildes(`${a.etiqueta} ${a.dolor}`).includes(sinTildes(busca.trim())))
  const inactivos = angulos.filter((a) => !a.activo).length

  async function llamar(metodo: "POST" | "PUT" | "PATCH" | "DELETE", cuerpo: Record<string, unknown>, etiqueta: string) {
    setOcupado(etiqueta); setAviso(null)
    try {
      const r = await fetch("/api/angulos", { method: metodo, headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || "No se pudo guardar")
      await recargar()
      return j as { ok?: boolean; piezas?: number; etiqueta?: string }
    } catch (e) {
      setAviso({ ok: false, texto: (e as Error).message })
      return null
    } finally { setOcupado(null) }
  }

  function abrirEdicion(a: AnguloBanco) {
    setEditando(a.id)
    setBorrador({ titulo: a.titulo, dolor: a.dolor, notas: a.notas || "" })
    setAviso(null)
  }

  async function guardar(a: AnguloBanco) {
    const r = await llamar("PATCH", { id: a.id, titulo: borrador.titulo, dolor: borrador.dolor, notas: borrador.notas }, a.id)
    if (r) { setEditando(null); setAviso({ ok: true, texto: `Ángulo ${a.numero} actualizado.` }) }
  }

  async function crear() {
    const r = await llamar("POST", nuevo, "nuevo")
    if (r) { setNuevo({ titulo: "", dolor: "", notas: "" }); setCreando(false); setAviso({ ok: true, texto: "Ángulo agregado al banco." }) }
  }

  async function borrar(a: AnguloBanco) {
    const detalle = a.usos === 0 ? "No lo usa ninguna pieza." : a.usos === 1 ? "Lo usa 1 pieza, que conserva el nombre y las métricas." : `Lo usan ${a.usos} piezas, que conservan el nombre y las métricas.`
    if (!window.confirm(`¿Eliminar el ángulo ${a.numero} · ${a.titulo}?\n\n${detalle}\n\nDeja de aparecer en el banco y en los desplegables. Si querés poder volver a activarlo, usá el ojo en vez de eliminarlo.`)) return
    const r = await llamar("DELETE", { id: a.id }, a.id)
    if (r) setAviso({ ok: true, texto: `Ángulo ${a.numero} eliminado.` })
  }

  // El que queda por defecto es el que más piezas tiene; cambiar cuál queda trae su título y su categoría.
  function marcar(id: string) {
    setUnir((u) => {
      if (!u) return u
      const ids = u.ids.includes(id) ? u.ids.filter((x) => x !== id) : [...u.ids, id]
      if (ids.includes(u.queda) && ids.length > 2) return { ...u, ids }
      const mejor = angulos.filter((a) => ids.includes(a.id)).sort((a, b) => b.usos - a.usos)[0]
      return { ids, queda: mejor?.id || "", titulo: mejor?.titulo || "", dolor: mejor?.dolor || "" }
    })
  }

  async function confirmarUnion() {
    if (!unir) return
    const queda = angulos.find((a) => a.id === unir.queda)
    const otros = angulos.filter((a) => unir.ids.includes(a.id) && a.id !== unir.queda)
    if (!queda || !otros.length) return
    const piezas = otros.reduce((t, a) => t + a.usos, 0)
    if (!window.confirm(`Queda: ${queda.numero} · ${unir.titulo.trim()}\n\nSalen del banco:\n${otros.map((a) => `${a.numero} · ${a.titulo}`).join("\n")}\n\n${piezas === 0 ? "No tienen piezas." : piezas === 1 ? "Su pieza pasa al que queda." : `Sus ${piezas} piezas pasan al que queda.`} ¿Los unís?`)) return
    const r = await llamar("PUT", { destino: queda.id, origenes: otros.map((a) => a.id), titulo: unir.titulo, dolor: unir.dolor }, "unir")
    if (r) { setUnir(null); setAviso({ ok: true, texto: `Unidos en ${r.etiqueta}.` }) }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-black">Banco de ángulos</h2>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Los ángulos que aparecen para elegir en cada pieza de contenido y los que rota el Volumen semanal.
            Editá el título, cambiá la categoría o agregá uno nuevo. El número es la clave: si renombrás un ángulo,
            las piezas viejas lo siguen y las métricas no se parten.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {inactivos > 0 && (
            <Button variant="outline" size="sm" onClick={() => setVerInactivos((v) => !v)}>
              {verInactivos ? <EyeOff className="mr-1.5 h-4 w-4" /> : <Eye className="mr-1.5 h-4 w-4" />}
              {verInactivos ? "Ocultar inactivos" : `Ver inactivos (${inactivos})`}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => { setUnir((u) => (u ? null : { ids: [], queda: "", titulo: "", dolor: "" })); setEditando(null); setCreando(false); setAviso(null) }}>
            {unir ? <X className="mr-1.5 h-4 w-4" /> : <Merge className="mr-1.5 h-4 w-4" />}
            {unir ? "Salir de unir" : "Unir repetidos"}
          </Button>
          <Button size="sm" onClick={() => { setCreando((v) => !v); setUnir(null); setAviso(null) }}>
            {creando ? <X className="mr-1.5 h-4 w-4" /> : <Plus className="mr-1.5 h-4 w-4" />}
            {creando ? "Cancelar" : "Nuevo ángulo"}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-muted-foreground">Cada categoría tiene su color en todo el CRM:</span>
        {CATEGORIAS_CON_COLOR.map((c) => (
          <span key={c} className={cn("inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-semibold", colorAngulo(c).chip)}>
            <span className={cn("h-2 w-2 rounded-full", colorAngulo(c).punto)} />{c}
          </span>
        ))}
      </div>

      {error && <p className="text-sm text-red-300">No se pudo cargar el banco: {String(error.message || error)}. Se muestra la lista de respaldo.</p>}
      {aviso && <p className={cn("text-sm", aviso.ok ? "text-emerald-400" : "text-red-300")}>{aviso.texto}</p>}

      {creando && (
        <Card className="border-primary/30 bg-primary/5">
          <CardHeader className="pb-2"><CardTitle className="text-base">Ángulo nuevo</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label className="text-xs text-muted-foreground">Título</Label>
              <Input value={nuevo.titulo} onChange={(e) => setNuevo((v) => ({ ...v, titulo: e.target.value }))}
                placeholder="Cómo lo nombra el lead, no cómo lo nombrarías vos" className="mt-1" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label className="text-xs text-muted-foreground">Categoría</Label>
                <Select value={nuevo.dolor} onValueChange={(v) => setNuevo((x) => ({ ...x, dolor: v }))}>
                  <SelectTrigger className="mt-1"><SelectValue placeholder="Elegí la categoría" /></SelectTrigger>
                  <SelectContent>{dolores.map((d) => (
                    <SelectItem key={d} value={d}>
                      <span className="flex items-center gap-2"><span className={cn("h-2.5 w-2.5 rounded-full", colorAngulo(d).punto)} />{d}</span>
                    </SelectItem>
                  ))}</SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Notas (opcional)</Label>
                <Input value={nuevo.notas} onChange={(e) => setNuevo((v) => ({ ...v, notas: e.target.value }))}
                  placeholder="De dónde salió, en qué DM apareció…" className="mt-1" />
              </div>
            </div>
            <Button onClick={crear} disabled={ocupado !== null || !nuevo.titulo.trim() || !nuevo.dolor}>
              {ocupado === "nuevo" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}Agregar al banco
            </Button>
          </CardContent>
        </Card>
      )}

      {unir && (
        <Card className="z-20 border-primary/40 sm:sticky sm:top-2 bg-background shadow-lg">
          <CardContent className="space-y-3 py-3">
            {unir.ids.length < 2 ? (
              <p className="text-sm">Marcá en la lista los ángulos que dicen lo mismo.{unir.ids.length === 1 && " Falta al menos uno más."}</p>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_180px]">
                  <div className="min-w-0">
                    <Label className="text-xs text-muted-foreground">Cuál queda</Label>
                    <Select value={unir.queda} onValueChange={(v) => { const a = angulos.find((x) => x.id === v); if (a) setUnir((u) => u && { ...u, queda: v, titulo: a.titulo, dolor: a.dolor }) }}>
                      <SelectTrigger className="mt-1 w-full min-w-0 overflow-hidden"><SelectValue /></SelectTrigger>
                      <SelectContent>{angulos.filter((a) => unir.ids.includes(a.id)).map((a) => <SelectItem key={a.id} value={a.id}>{a.etiqueta}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="min-w-0">
                    <Label className="text-xs text-muted-foreground" htmlFor="unir-titulo">Título final</Label>
                    <Input id="unir-titulo" className="mt-1" value={unir.titulo} onChange={(e) => setUnir((u) => u && { ...u, titulo: e.target.value })} />
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Categoría</Label>
                    <Select value={unir.dolor} onValueChange={(v) => setUnir((u) => u && { ...u, dolor: v })}>
                      <SelectTrigger className="mt-1 w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>{dolores.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
                <Button size="sm" onClick={confirmarUnion} disabled={ocupado !== null || !unir.titulo.trim()}>
                  {ocupado === "unir" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Merge className="mr-1.5 h-4 w-4" />}Unir {unir.ids.length} ángulos
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      )}

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar un ángulo" aria-label="Buscar un ángulo" className="!pl-10" />
      </div>
      {!cargando && busca.trim() && !visibles.length && <p className="text-sm text-muted-foreground">Ningún ángulo coincide con «{busca.trim()}».</p>}

      {cargando && <p className="text-sm text-muted-foreground">Cargando el banco…</p>}

      <div className="space-y-2">
        {visibles.map((a) => (
          <Card key={a.id} className={cn("border-border bg-muted/40", !a.activo && "opacity-55", unir?.ids.includes(a.id) && "border-primary/60")}>
            <CardContent className="py-3">
              {editando === a.id ? (
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <span className="mt-2 w-8 shrink-0 text-center font-mono text-sm font-bold text-muted-foreground">{a.numero}</span>
                    <div className="min-w-0 flex-1 space-y-3">
                      <Textarea value={borrador.titulo} onChange={(e) => setBorrador((v) => ({ ...v, titulo: e.target.value }))} rows={2} className="text-sm" />
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Select value={borrador.dolor} onValueChange={(v) => setBorrador((x) => ({ ...x, dolor: v }))}>
                          <SelectTrigger><SelectValue placeholder="Categoría" /></SelectTrigger>
                          <SelectContent>{dolores.map((d) => (
                    <SelectItem key={d} value={d}>
                      <span className="flex items-center gap-2"><span className={cn("h-2.5 w-2.5 rounded-full", colorAngulo(d).punto)} />{d}</span>
                    </SelectItem>
                  ))}</SelectContent>
                        </Select>
                        <Input value={borrador.notas} onChange={(e) => setBorrador((v) => ({ ...v, notas: e.target.value }))} placeholder="Notas (opcional)" />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pl-11">
                    <Button size="sm" onClick={() => guardar(a)} disabled={ocupado !== null}>
                      {ocupado === a.id ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}Guardar
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setEditando(null)}>Cancelar</Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-start gap-3">
                  {unir && <Checkbox className="mt-1" checked={unir.ids.includes(a.id)} onCheckedChange={() => marcar(a.id)} aria-label={`Marcar ${a.etiqueta}`} />}
                  <span className="mt-0.5 flex w-8 shrink-0 items-center justify-center gap-1.5 font-mono text-sm font-bold text-muted-foreground">
                    <span className={cn("h-2.5 w-2.5 rounded-full", colorAngulo(a.dolor).punto)} />{a.numero}
                  </span>
                  <button type="button" onClick={() => (unir ? marcar(a.id) : abrirEdicion(a))} className="min-w-0 flex-1 text-left">
                    <p className="text-sm font-semibold leading-snug">{a.titulo}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className={cn("rounded-md border px-2 py-0.5 font-semibold", colorAngulo(a.dolor).chip)}>{a.dolor}</span>
                      <span>{a.usos === 0 ? "sin piezas todavía" : a.usos === 1 ? "1 pieza" : `${a.usos} piezas`}</span>
                      {!a.activo && <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-amber-300">inactivo</span>}
                      {a.notas && <span className="italic">{a.notas}</span>}
                    </p>
                  </button>
                  {!unir && <div className="flex shrink-0 gap-1">
                    <Button size="sm" variant="ghost" onClick={() => abrirEdicion(a)}>Editar</Button>
                    <Button size="sm" variant="ghost" onClick={() => llamar("PATCH", { id: a.id, activo: !a.activo }, a.id)} disabled={ocupado !== null} title={a.activo ? "Dejar de ofrecerlo para contenido nuevo" : "Volver a ofrecerlo"}>
                      {a.activo ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </Button>
                    <Button size="sm" variant="ghost" className="text-red-400 hover:text-red-300" onClick={() => borrar(a)} disabled={ocupado !== null} title="Eliminar del banco">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <p className="text-xs text-muted-foreground">
        El ojo lo saca de los desplegables y lo podés reactivar cuando quieras. El tacho lo elimina del banco.
        En los dos casos las piezas viejas conservan su ángulo y sus métricas. Al unir, las piezas pasan al ángulo que queda.
      </p>
    </div>
  )
}
