import { createSupabaseAdmin } from "@/lib/supabase-admin"
import { PREFIJO_PROPIAS, registrarPlantillas, type PlantillaSeguimiento } from "@/lib/seguimientos-plantillas"

// Lee los seguimientos cargados a mano (crm_config, clave seg_plantilla:<id>) y los registra para plantillaPorId.
export async function cargarPlantillasPropias(sb: any = createSupabaseAdmin()): Promise<PlantillaSeguimiento[]> {
  const { data, error } = await sb.from("crm_config").select("clave,valor").like("clave", `${PREFIJO_PROPIAS}%`).limit(500)
  if (error) throw new Error(error.message)
  const out: PlantillaSeguimiento[] = []
  for (const r of data || []) { try { out.push(JSON.parse(r.valor)) } catch { /* fila corrupta */ } }
  out.sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre))
  registrarPlantillas(out)
  return out
}
