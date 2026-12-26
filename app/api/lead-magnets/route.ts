import { NextResponse } from "next/server"
import { createSupabaseAdmin } from "@/lib/supabase-admin"
import type { LeadMagnet } from "@/lib/lead-magnets"

export const dynamic = "force-dynamic"

// Personas que se registraron en los recursos gratis. Solo lectura; no expone tokens ni la IP.
export async function GET() {
  try {
    const db = createSupabaseAdmin()
    const leads: LeadMagnet[] = []
    for (let i = 0; ; i += 1000) {
      const { data, error } = await db.from("recursos_registros")
        .select("id,recurso,nombre,email,telefono,pais,utm,creado_at,verificado_at,accesos,ultimo_acceso")
        .order("creado_at", { ascending: false }).order("id")
        .range(i, i + 999)
      if (error) throw error
      leads.push(...((data || []) as LeadMagnet[]))
      if ((data || []).length < 1000) break
    }
    return NextResponse.json({ leads }, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    console.error("lead-magnets", e)
    return NextResponse.json({ error: "No se pudieron cargar los registros" }, { status: 500 })
  }
}
