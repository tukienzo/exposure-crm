import { NextResponse } from "next/server"
import { createSupabaseAdmin } from "@/lib/supabase-admin"
import { usuarioActual } from "@/lib/push"
import { nombreCanonico } from "@/lib/equipo"
import { MOMENTOS, PREFIJO_PROPIAS, TIPOS_FUP, type PlantillaSeguimiento } from "@/lib/seguimientos-plantillas"
import { cargarPlantillasPropias } from "@/lib/seguimientos-plantillas-server"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

// Seguimientos cargados a mano (Nahuel, 14/12/2026): botón «Agregar seguimiento» de Ventas → Seguimientos.
// Se guardan en crm_config (clave seg_plantilla:<id>, valor JSON). El archivo (audio, video, imagen o PDF) se sube
// directo del navegador a Supabase con una URL firmada (Vercel corta los cuerpos de más de 4,5 MB) al bucket privado
// de los adjuntos, y se sirve por /api/seguimientos/adjunto (con login).
//
//   GET                                   → { plantillas }
//   POST { subir: { nombre, tipo } }      → { url_subida, path, url }   (URL firmada para subir el archivo)
//   POST { nombre, tipo, momento?, texto?, link?, objetivo?, archivos? } → la plantilla creada
//   DELETE ?id=                           → borra (quien la cargó o un manager). Los FUP que la usaron quedan como «sin elegir».

const BUCKET = "seguimientos-adjuntos"
const MAX_BYTES = 50 * 1024 * 1024
const MIMES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "application/pdf", "audio/*", "video/*"]
const MANAGERS = new Set(["CEO", "Sales Manager", "Manager MKT"])
const txt = (v: unknown, max: number) => { const t = String(v ?? "").trim(); return t ? t.slice(0, max) : undefined }
const slug = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)
const mimeOk = (m: string) => /^(image\/(jpeg|png|webp|gif|avif)|application\/pdf|audio\/[\w.+-]+|video\/[\w.+-]+)$/.test(m)

export async function GET() {
  const u = await usuarioActual()
  if (!u) return NextResponse.json({ error: "No autenticado" }, { status: 401 })
  try { return NextResponse.json({ plantillas: await cargarPlantillasPropias() }) }
  catch (e) { console.error("plantillas GET", e); return NextResponse.json({ error: "No se pudieron leer los seguimientos" }, { status: 500 }) }
}

export async function POST(request: Request) {
  const u = await usuarioActual()
  if (!u) return NextResponse.json({ error: "No autenticado" }, { status: 401 })
  try {
    const b = await request.json().catch(() => ({}))
    const sb = createSupabaseAdmin()

    if (b.subir) {
      const mime = String(b.subir.tipo || "")
      if (!mimeOk(mime)) return NextResponse.json({ error: "Formato no permitido. Usá imagen, audio, video o PDF." }, { status: 400 })
      // El bucket nació para capturas de 8 MB: se amplía para audio y video (el límite de 8 MB de los adjuntos de FUP sigue en su ruta).
      const { data: bk } = await sb.storage.getBucket(BUCKET)
      if (!bk) { const { error } = await sb.storage.createBucket(BUCKET, { public: false, fileSizeLimit: MAX_BYTES, allowedMimeTypes: MIMES }); if (error && !/already exists/i.test(error.message)) throw error }
      else if (bk.file_size_limit !== MAX_BYTES || !(bk.allowed_mime_types || []).includes("video/*")) {
        const { error } = await sb.storage.updateBucket(BUCKET, { public: false, fileSizeLimit: MAX_BYTES, allowedMimeTypes: MIMES }); if (error) throw error
      }
      const ext = (String(b.subir.nombre || "").match(/\.([a-z0-9]{1,5})$/i)?.[1] || mime.split("/")[1] || "bin").toLowerCase()
      const path = `plantillas/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}-${slug(String(b.subir.nombre || "archivo").replace(/\.[a-z0-9]+$/i, "")) || "archivo"}.${ext}`
      const { data, error } = await sb.storage.from(BUCKET).createSignedUploadUrl(path)
      if (error || !data) throw error || new Error("sin url")
      return NextResponse.json({ url_subida: data.signedUrl, path, url: `/api/seguimientos/adjunto?path=${encodeURIComponent(path)}` })
    }

    const nombre = txt(b.nombre, 120)
    if (!nombre) return NextResponse.json({ error: "Poné un nombre" }, { status: 400 })
    const tipo = (TIPOS_FUP as readonly string[]).includes(String(b.tipo)) ? b.tipo : "Texto"
    const archivos = (Array.isArray(b.archivos) ? b.archivos : []).slice(0, 6)
      .filter((a: any) => typeof a?.url === "string" && a.url.startsWith("/api/seguimientos/adjunto?path=plantillas%2F") && mimeOk(String(a.tipo || "")))
      .map((a: any) => ({ url: a.url, tipo: String(a.tipo), nombre: txt(a.nombre, 120) }))
    const link = txt(b.link, 500)
    const existentes = await cargarPlantillasPropias(sb)
    const p: PlantillaSeguimiento = {
      id: `m-${slug(nombre) || "seguimiento"}-${crypto.randomUUID().slice(0, 6)}`,
      nombre, tipo, orden: 10 + existentes.length + 1,
      texto: txt(b.texto, 4000), link: link && /^https?:\/\//i.test(link) ? link : undefined, objetivo: txt(b.objetivo, 600),
      momento: (MOMENTOS as readonly string[]).includes(String(b.momento)) ? b.momento : undefined,
      archivos: archivos.length ? archivos : undefined,
      imagenes: archivos.filter((a: any) => a.tipo.startsWith("image/")).map((a: any) => a.url),
      autor: nombreCanonico(u.nombre) || u.email, creado_por: u.email, propia: true,
    }
    if (!p.imagenes?.length) delete p.imagenes
    const { error } = await sb.from("crm_config").insert({ clave: `${PREFIJO_PROPIAS}${p.id}`, valor: JSON.stringify(p), updated_at: new Date().toISOString() })
    if (error) throw error
    return NextResponse.json(p)
  } catch (e) {
    console.error("plantillas POST", e)
    return NextResponse.json({ error: "No se pudo guardar. Probá de nuevo." }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const u = await usuarioActual()
  if (!u) return NextResponse.json({ error: "No autenticado" }, { status: 401 })
  try {
    const id = new URL(request.url).searchParams.get("id") || ""
    const sb = createSupabaseAdmin()
    const clave = `${PREFIJO_PROPIAS}${id}`
    const { data } = await sb.from("crm_config").select("valor").eq("clave", clave).maybeSingle()
    if (!data) return NextResponse.json({ error: "No existe" }, { status: 404 })
    const p = JSON.parse(data.valor) as PlantillaSeguimiento
    if (!MANAGERS.has(u.rol) && p.creado_por !== u.email) return NextResponse.json({ error: "Solo lo puede borrar quien lo cargó o un manager" }, { status: 403 })
    const { error } = await sb.from("crm_config").delete().eq("clave", clave)
    if (error) throw error
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error("plantillas DELETE", e)
    return NextResponse.json({ error: "No se pudo borrar" }, { status: 500 })
  }
}
