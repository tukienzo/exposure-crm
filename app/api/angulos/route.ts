import { NextResponse } from "next/server"
import { createSupabaseAdmin } from "@/lib/supabase-admin"
import { ANGULOS_SEED, DOLORES_SEED } from "@/lib/angulos-exposure"

export const dynamic = "force-dynamic"

// Banco de ángulos editable (tabla crm_angulos). Es la fuente de verdad de los ángulos de
// contenido; lib/angulos-exposure solo guarda los 25 originales como semilla y respaldo.
//   GET                                  → ángulos + dolores + cuántas piezas usa cada uno
//   POST   { titulo, dolor, notas }      → agrega uno nuevo con el número siguiente
//   PATCH  { id, titulo?, dolor?, ... }  → edita uno
//   PUT    { destino, origenes, titulo?, dolor? } → une los repetidos: sus piezas pasan al que queda
//   DELETE { id }                        → lo elimina. Si tiene piezas queda la fila con eliminado_at: no se ve en
//                                          ningún lado, pero el histórico conserva su categoría y su número

const texto = (v: unknown, max: number) => { const t = String(v ?? "").replace(/\s+/g, " ").trim(); return t ? t.slice(0, max) : "" }

// Título repetido: se compara sin mayúsculas, tildes ni signos, contra los que siguen en el banco.
const clave = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
async function repetido(sb: ReturnType<typeof createSupabaseAdmin>, titulo: string, menos: string[] = []) {
  const { data } = await sb.from("crm_angulos").select("id,numero,titulo").is("eliminado_at", null)
  return (data || []).find((a) => !menos.includes(a.id) && clave(a.titulo) === clave(titulo)) || null
}
const yaExiste = (a: { numero: number; titulo: string }) => NextResponse.json({ error: `Ya existe: ${a.numero} · ${a.titulo}` }, { status: 409 })

// Cuántas piezas de contenido usan cada ángulo. La etiqueta guardada es "N · título", así que
// se cuenta por el número del prefijo: si Alex renombra un ángulo, el histórico lo sigue.
async function usosPorNumero(sb: ReturnType<typeof createSupabaseAdmin>) {
  const usos = new Map<number, number>()
  for (let desde = 0; desde < 20000; desde += 1000) {
    const { data, error } = await sb.from("crm_content_assets").select("angle").not("angle", "is", null).range(desde, desde + 999)
    if (error) break
    for (const row of data || []) {
      const n = Number(String(row.angle || "").trim().match(/^#?\s*(\d{1,3})\s*(?:[·—\-:)]|$)/)?.[1])
      if (Number.isFinite(n)) usos.set(n, (usos.get(n) || 0) + 1)
    }
    if (!data || data.length < 1000) break
  }
  return usos
}

export async function GET() {
  try {
    const sb = createSupabaseAdmin()
    const { data, error } = await sb.from("crm_angulos").select("id,numero,titulo,dolor,activo,notas,updated_at,eliminado_at").order("numero")
    if (error) throw new Error(error.message)
    const usos = await usosPorNumero(sb)
    // Los eliminados van aparte: solo sirven para saber la categoría (el color) de las piezas viejas.
    const eliminados = (data || []).filter((a) => a.eliminado_at).map((a) => ({ numero: a.numero, dolor: a.dolor }))
    const angulos = (data || []).filter((a) => !a.eliminado_at).map(({ eliminado_at: _, ...a }) => ({ ...a, etiqueta: `${a.numero} · ${a.titulo}`, usos: usos.get(a.numero) || 0 }))
    const dolores = [...new Set([...DOLORES_SEED, ...angulos.map((a) => a.dolor)])].sort((a, b) => a.localeCompare(b, "es"))
    return NextResponse.json({ angulos, dolores, eliminados })
  } catch (e) {
    // Sin base, el banco original: la pantalla sigue mostrando algo en vez de romperse.
    return NextResponse.json({ angulos: ANGULOS_SEED.map((a) => ({ ...a, id: String(a.numero), activo: true, notas: null, etiqueta: `${a.numero} · ${a.titulo}`, usos: 0 })), dolores: [...DOLORES_SEED], degradado: String((e as Error).message) })
  }
}

export async function POST(request: Request) {
  try {
    const b = await request.json().catch(() => ({}))
    const titulo = texto(b.titulo, 300)
    const dolor = texto(b.dolor, 60)
    if (!titulo) return NextResponse.json({ error: "Escribí el título del ángulo" }, { status: 400 })
    if (!dolor) return NextResponse.json({ error: "Elegí el dolor al que pertenece" }, { status: 400 })
    const sb = createSupabaseAdmin()
    const igual = await repetido(sb, titulo)
    if (igual) return yaExiste(igual)
    const { data: ultimo } = await sb.from("crm_angulos").select("numero").order("numero", { ascending: false }).limit(1).maybeSingle()
    const numero = Number(ultimo?.numero || 0) + 1
    const { data, error } = await sb.from("crm_angulos").insert({ numero, titulo, dolor, notas: texto(b.notas, 500) || null }).select("id,numero,titulo,dolor,activo,notas").single()
    if (error) throw new Error(error.message)
    return NextResponse.json({ ok: true, angulo: { ...data, etiqueta: `${data.numero} · ${data.titulo}`, usos: 0 } }, { status: 201 })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  try {
    const b = await request.json().catch(() => ({}))
    const id = String(b.id || "")
    if (!id) return NextResponse.json({ error: "Falta el ángulo" }, { status: 400 })
    const cambios: Record<string, unknown> = {}
    if (b.titulo !== undefined) { const t = texto(b.titulo, 300); if (!t) return NextResponse.json({ error: "El título no puede quedar vacío" }, { status: 400 }); cambios.titulo = t }
    if (b.dolor !== undefined) { const d = texto(b.dolor, 60); if (!d) return NextResponse.json({ error: "El dolor no puede quedar vacío" }, { status: 400 }); cambios.dolor = d }
    if (b.activo !== undefined) cambios.activo = Boolean(b.activo)
    if (b.notas !== undefined) cambios.notas = texto(b.notas, 500) || null
    if (!Object.keys(cambios).length) return NextResponse.json({ error: "Nada para cambiar" }, { status: 400 })
    const sb = createSupabaseAdmin()
    const igual = cambios.titulo ? await repetido(sb, String(cambios.titulo), [id]) : null
    if (igual) return NextResponse.json({ error: `Ya existe: ${igual.numero} · ${igual.titulo}. Si son el mismo, unilos.` }, { status: 409 })
    const { data, error } = await sb.from("crm_angulos").update(cambios).eq("id", id).select("id,numero,titulo,dolor,activo,notas").single()
    if (error) throw new Error(error.message)
    // La pieza guarda "N · título": al renombrar se pone al día, si no el desplegable muestra dos nombres.
    if (cambios.titulo) {
      const { error: e2 } = await sb.rpc("crm_angulos_unir", { p_destino: id, p_origenes: [] })
      if (e2) throw new Error(e2.message)
    }
    return NextResponse.json({ ok: true, angulo: { ...data, etiqueta: `${data.numero} · ${data.titulo}` } })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  try {
    const b = await request.json().catch(() => ({}))
    const destino = String(b.destino || "")
    const origenes = [...new Set((Array.isArray(b.origenes) ? b.origenes : []).map(String))].filter((x) => x !== destino) as string[]
    if (!destino || !origenes.length) return NextResponse.json({ error: "Elegí al menos dos ángulos" }, { status: 400 })
    const sb = createSupabaseAdmin()
    const titulo = texto(b.titulo, 300)
    const igual = titulo ? await repetido(sb, titulo, [destino, ...origenes]) : null
    if (igual) return yaExiste(igual)
    const { data, error } = await sb.rpc("crm_angulos_unir", { p_destino: destino, p_origenes: origenes, p_titulo: titulo || null, p_dolor: texto(b.dolor, 60) || null })
    if (error) throw new Error(error.message)
    return NextResponse.json({ ok: true, ...data })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  try {
    const b = await request.json().catch(() => ({}))
    const id = String(b.id || "")
    if (!id) return NextResponse.json({ error: "Falta el ángulo" }, { status: 400 })
    const sb = createSupabaseAdmin()
    const { data: angulo, error: eLee } = await sb.from("crm_angulos").select("numero,titulo").eq("id", id).maybeSingle()
    if (eLee) throw new Error(eLee.message)
    if (!angulo) return NextResponse.json({ error: "Ese ángulo ya no existe" }, { status: 404 })
    const usos = (await usosPorNumero(sb)).get(angulo.numero) || 0
    if (usos > 0) {
      // La fila queda (marcada) para que las piezas viejas no pierdan la categoría ni se reuse el número.
      const { error } = await sb.from("crm_angulos").update({ activo: false, eliminado_at: new Date().toISOString() }).eq("id", id)
      if (error) throw new Error(error.message)
      return NextResponse.json({ ok: true, borrado: true, usos })
    }
    const { error } = await sb.from("crm_angulos").delete().eq("id", id)
    if (error) throw new Error(error.message)
    return NextResponse.json({ ok: true, borrado: true })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
}
