// Calendario mensual de Centro Agendas (pedido de Alex, 01/12/2026): por cada día del mes, cuántas llamadas hubo,
// cuántas se presentaron y cuántos cierres. Usa la regla única de lib/metricas-ventas.ts para que los números
// coincidan con Métricas y el Resumen de ventas:
//  · Llamadas y presentadas: por el día de la llamada (fecha_closer, hora de Argentina), un lead por persona.
//  · Cierres: por el día del pago de venta nueva. Los fees van aparte y no son cierres.
import { createClient } from "@supabase/supabase-js"
import { NextResponse } from "next/server"
import { metricasVentas, type LlamadaClasificada } from "@/lib/metricas-ventas"

export const maxDuration = 60

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error("Supabase credentials not configured")
  return createClient(url, key)
}

type Persona = { nombre: string; closer: string; estado?: LlamadaClasificada["estado_llamada"]; monto?: number; hora?: string | null }
type Dia = {
  fecha: string
  agendas: number; presentadas: number; no_show: number; pendientes: number; sin_resultado: number; canceladas: number
  cierres: number; cierres_monto: number; fees: number
  llamadas: Persona[]; lista_cierres: Persona[]; lista_fees: Persona[]
}

const dosDigitos = (n: number) => String(n).padStart(2, "0")

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const mes = searchParams.get("mes") || ""
    const m = /^(\d{4})-(\d{2})$/.exec(mes)
    if (!m) return NextResponse.json({ error: "Pasá el mes como AAAA-MM" }, { status: 400 })
    const anio = Number(m[1]); const nMes = Number(m[2])
    if (nMes < 1 || nMes > 12) return NextResponse.json({ error: "Mes inválido" }, { status: 400 })
    const diasDelMes = new Date(Date.UTC(anio, nMes, 0)).getUTCDate()
    const desde = `${mes}-01`
    const hasta = `${mes}-${dosDigitos(diasDelMes)}`
    const closer = searchParams.get("closer")

    const met = await metricasVentas(getSupabase(), { desde, hasta, closer })

    const dias = new Map<string, Dia>()
    for (let d = 1; d <= diasDelMes; d++) {
      const fecha = `${mes}-${dosDigitos(d)}`
      dias.set(fecha, { fecha, agendas: 0, presentadas: 0, no_show: 0, pendientes: 0, sin_resultado: 0, canceladas: 0, cierres: 0, cierres_monto: 0, fees: 0, llamadas: [], lista_cierres: [], lista_fees: [] })
    }

    for (const l of met.llamadas) {
      const dia = dias.get(String(l.fecha_closer || "").slice(0, 10))
      if (!dia) continue
      dia.agendas++
      if (l.estado_llamada === "presentada") dia.presentadas++
      else if (l.estado_llamada === "no_show") dia.no_show++
      else if (l.estado_llamada === "pendiente") dia.pendientes++
      else if (l.estado_llamada === "sin_resultado") dia.sin_resultado++
      else if (l.estado_llamada === "cancelada") dia.canceladas++
      dia.llamadas.push({ nombre: l.nombre, closer: l.closer, estado: l.estado_llamada, hora: String(l.fecha_closer || "").slice(11, 16) || null })
    }
    for (const c of met.lista_cierres) {
      const dia = dias.get(String(c.fecha).slice(0, 10))
      if (!dia) continue
      dia.cierres++
      dia.cierres_monto += c.monto
      dia.lista_cierres.push({ nombre: c.nombre, closer: c.closer, monto: c.monto })
    }
    for (const f of met.lista_fees) {
      const dia = dias.get(String(f.fecha).slice(0, 10))
      if (!dia) continue
      dia.fees++
      dia.lista_fees.push({ nombre: f.nombre, closer: f.closer, monto: f.monto })
    }
    for (const dia of dias.values()) dia.llamadas.sort((a, b) => String(a.hora || "").localeCompare(String(b.hora || "")))

    return NextResponse.json({
      mes, desde, hasta,
      totales: {
        agendas: met.agendas, presentadas: met.presentadas, no_show: met.no_show, pendientes: met.pendientes,
        sin_resultado: met.sin_resultado, canceladas: met.canceladas, cierres: met.cierres, fees: met.fees,
        show_rate: met.show_rate, tasa_cierre: met.tasa_cierre,
      },
      dias: [...dias.values()],
    })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Error de servidor" }, { status: 500 })
  }
}
