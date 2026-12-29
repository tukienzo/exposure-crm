import { NextResponse } from "next/server"
import { createSupabaseAdmin } from "@/lib/supabase-admin"
import { inversionAds } from "@/lib/ads-embudos"
import { metricasVentas } from "@/lib/metricas-ventas"
import { hoyArgentina } from "@/lib/tareas"
import { EMBUDOS_OBJETIVO, MES_PREVIO, MESES_OBJETIVO, embudoDeCampanaObjetivo, type Conteo, type ConteoReal, type EmbudoObjetivo, type RespuestaObjetivos } from "@/lib/objetivos"

export const dynamic = "force-dynamic"
export const maxDuration = 60

// GET → lo real de cada mes ya empezado, separado en los tres embudos de Objetivos 2027. Solo lectura.
//  · Agendas, presentadas, cierres y cash: lib/metricas-ventas (la misma regla que Métricas y Resumen de ventas).
//  · Leads del embudo principal: conversaciones asignadas del Inbox de ManyChat (metricas_manual).
//  · Pauta: Meta Ads, campaña por campaña.
// Una agenda es de retargeting solo si su fuente lo dice ("Retargeting…"); las que dicen "Instagram" van al principal.

const vacio = (): Conteo => ({ leads: 0, agendas: 0, efectivas: 0, cierres: 0, feccu: 0, feccp: 0, becc: 0, cash: 0, pauta: 0 })
const finDeMes = (mes: string) => { const [y, m] = mes.split("-").map(Number); return `${mes}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}` }

export async function GET() {
  try {
    const sb = createSupabaseAdmin()
    const hoy = hoyArgentina()
    const meses = [MES_PREVIO, ...MESES_OBJETIVO].filter((m) => m <= hoy.slice(0, 7))
    const [ventas, ads, manual, ret] = await Promise.all([
      Promise.all(meses.map((m) => metricasVentas(sb, { desde: `${m}-01`, hasta: finDeMes(m) }))),
      inversionAds(sb, meses).catch(() => null),
      sb.from("metricas_manual").select("mes,valor").eq("tipo", "conversaciones_asignadas").in("mes", meses).limit(1000),
      sb.from("agendas").select("id").ilike("fuente", "%retarget%").gte("fecha_closer", `${MES_PREVIO}-01`).limit(1000),
    ])
    if (manual.error) throw new Error(manual.error.message)
    if (ret.error) throw new Error(ret.error.message)
    const deRetargeting = new Set((ret.data || []).map((a) => String(a.id)))
    const embudo = (id: string | null, crm: string): EmbudoObjetivo => (id && deRetargeting.has(id) ? "retargeting" : crm === "Webinar" ? "webinar" : "principal")

    const real: RespuestaObjetivos["real"] = {}
    const avisos = new Set<string>()
    meses.forEach((mes, i) => {
      const r = Object.fromEntries(EMBUDOS_OBJETIVO.map((e) => [e, vacio()])) as Record<EmbudoObjetivo, Conteo>
      const v = ventas[i]
      for (const l of v.llamadas) {
        const c = r[embudo((l.agenda_ids || []).find((x) => deRetargeting.has(x)) || l.agenda_id, l.embudo)]
        c.agendas++
        if (l.estado_llamada === "presentada") c.efectivas++
      }
      for (const x of v.lista_cierres) r[embudo(x.agenda_id, x.embudo)].cierres++
      for (const p of v.lista_pagos) {
        const c = r[embudo(p.agenda_id, p.embudo)]
        c.cash += p.monto
        if (p.grupo === "FECCU") c.feccu += p.monto
        else if (p.grupo === "FECCP") c.feccp += p.monto
        else if (p.grupo !== "Otro") c.becc += p.monto
      }
      const leads = (manual.data || []).filter((x) => x.mes === mes)
      r.principal.leads = leads.reduce((s, x) => s + Number(x.valor || 0), 0)
      const gasto = ads?.[mes]
      if (gasto?.actualizado) {
        for (const c of gasto.campanas) r[embudoDeCampanaObjetivo(c.campaign_name, c.embudo)].pauta += c.spend
      }
      if (!gasto?.actualizado || gasto.error) avisos.add("No se pudo leer Meta Ads: la inversión puede estar desactualizada.")
      real[mes] = Object.fromEntries(EMBUDOS_OBJETIVO.map((e): [EmbudoObjetivo, ConteoReal] => {
        const c: ConteoReal = { ...r[e], leads: e === "principal" && leads.length ? r[e].leads : null, pauta: gasto?.actualizado ? r[e].pauta : null }
        // sin ninguna agenda ni pago con esa fuente no se sabe si hubo cero o si nadie la cargó
        if (e !== "principal" && !r[e].agendas && !r[e].cash) c.agendas = c.efectivas = c.cierres = c.feccu = c.feccp = c.becc = c.cash = null
        return [e, c]
      })) as Record<EmbudoObjetivo, ConteoReal>
    })
    return NextResponse.json({ hoy, real, avisos: [...avisos] } satisfies RespuestaObjetivos, { headers: { "Cache-Control": "private, no-store" } })
  } catch (e) {
    console.error("[panel/objetivos]", e)
    return NextResponse.json({ error: "No se pudieron leer los datos reales" }, { status: 500 })
  }
}
