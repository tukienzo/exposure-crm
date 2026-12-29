// Objetivos de enero a junio de 2027 (Panel del negocio → Objetivos 2027).
// Los números salen de la planilla «Proyección 2027 por embudo» (Alex confirmó el 27/12/2026: USD 40.000 de cash
// collected en marzo y USD 100.000 en junio, solo con Orgánico + Follow Me Ads, que son un mismo embudo).
// Si cambia un objetivo: se cambia en la planilla y se copian acá los valores del mes.

export const PLANILLA_OBJETIVOS = "https://docs.google.com/spreadsheets/d/1G69RlhmuQbnhfOwyICeQf-y0Oov35fBa9uOkCpV4JrE/edit"
export const MESES_OBJETIVO = ["2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06"] as const
export const MES_PREVIO = "2026-12" // último mes real antes de arrancar: sirve de punto de partida
export const DIAS_MES = 365 / 12    // el mismo promedio que usa la planilla para los valores por día

export const EMBUDOS_OBJETIVO = ["principal", "retargeting", "webinar"] as const
export type EmbudoObjetivo = (typeof EMBUDOS_OBJETIVO)[number]
export type Ritmo = "hoy" | "kpi"

// Lo que se cuenta. Las tasas, los costos y los valores por día se calculan siempre desde acá.
export type Conteo = {
  leads: number; agendas: number; efectivas: number; cierres: number
  feccu: number; feccp: number; becc: number; cash: number; pauta: number
}
export type ConteoReal = { [K in keyof Conteo]: number | null } // null = sin dato (no es lo mismo que cero)
export type RespuestaObjetivos = { hoy: string; real: Record<string, Record<EmbudoObjetivo, ConteoReal>>; avisos: string[] }

// KPI del equipo (CRM CENTRAL 2026). Con el mismo cash, piden menos agendas.
export const KPI_EQUIPO = { cierre: 0.3, efectiva: 0.6, aov: 1000 }

const fila = (leads: number, agendas: number, efectivas: number, cierres: number, feccu: number, feccp: number, becc: number, cash: number, pauta: number): Conteo =>
  ({ leads, agendas, efectivas, cierres, feccu, feccp, becc, cash, pauta })

// Tasas reales del embudo principal: agosto al 27 de diciembre de 2026 (la de agenda, desde septiembre).
const TASAS = { agenda: 452 / 37593, efectiva: 294 / 547, cierre: 52 / 294, aov: 44790 / 52, pautaPorCierre: 7469 / 52 }
const principal = (feccu: number, feccp: number, cash: number): Conteo => {
  const cierres = feccu / TASAS.aov, efectivas = cierres / TASAS.cierre, agendas = efectivas / TASAS.efectiva
  return fila(agendas / TASAS.agenda, agendas, efectivas, cierres, feccu, feccp, 3103, cash, cierres * TASAS.pautaPorCierre)
}
const PRINCIPAL = [
  principal(13259, 1219, 17581), principal(19226, 6218, 28548), principal(27880, 9017, 40000),
  principal(38292, 13075, 54470), principal(52592, 17958, 73653), principal(72232, 24665, 100000),
]
const RETARGETING = fila(623, 65, 21, 0, 0, 0, 0, 0, 1048)
const WEBINAR = fila(2227, 41, 11, 0.4, 378, 0, 0, 378, 1489)

export const PROMEDIO_AGO_DIC: Record<EmbudoObjetivo, Conteo> = {
  principal: principal(9143, 4288, 16534),
  retargeting: fila(623, 65, 21, 0, 0, 0, 0, 0, 1048),
  webinar: WEBINAR,
}

export function objetivoDe(mes: string, embudo: EmbudoObjetivo, ritmo: Ritmo = "hoy"): Conteo | null {
  const i = (MESES_OBJETIVO as readonly string[]).indexOf(mes)
  if (i < 0) return null
  if (embudo === "retargeting") return RETARGETING
  if (embudo === "webinar") return WEBINAR
  const base = PRINCIPAL[i]
  if (ritmo === "hoy") return base
  // mismo cash; cambian las tasas. La tasa de agenda y el costo por lead quedan como hoy.
  const cierres = base.feccu / KPI_EQUIPO.aov
  const efectivas = cierres / KPI_EQUIPO.cierre
  const agendas = efectivas / KPI_EQUIPO.efectiva
  const leads = agendas * (base.leads / base.agendas)
  return { ...base, cierres, efectivas, agendas, leads, pauta: base.pauta * (leads / base.leads) }
}

// Los leads de los tres embudos no se suman: en el webinar son registrados.
export function sumar(filas: ConteoReal[]): ConteoReal {
  const s = (k: keyof Conteo) => filas.reduce((t, f) => t + (f[k] ?? 0), 0)
  return { leads: null, agendas: s("agendas"), efectivas: s("efectivas"), cierres: s("cierres"), feccu: s("feccu"), feccp: s("feccp"), becc: s("becc"), cash: s("cash"), pauta: filas.some((f) => f.pauta === null) ? null : s("pauta") }
}

const div = (a: number | null, b: number | null) => (a !== null && b ? a / b : null)

export type Kpi = {
  id: string; nombre: string; corto?: string; formato: "n" | "usd" | "pct" | "dec"
  tipo: "acumula" | "tasa" | "costo" | "neutro" // acumula: se compara con lo que tocaría a esta altura del mes
  valor: (c: ConteoReal, dias: number) => number | null
  soloVentas?: boolean // no aplica a la suma de los tres embudos
}
export const KPIS: Kpi[] = [
  { id: "cash", nombre: "Cash collected", formato: "usd", tipo: "acumula", valor: (c) => c.cash },
  { id: "feccu", nombre: "Ventas nuevas (FECCU)", formato: "usd", tipo: "acumula", valor: (c) => c.feccu },
  { id: "feccp", nombre: "Cuotas (FECCP)", formato: "usd", tipo: "acumula", valor: (c) => c.feccp },
  { id: "becc", nombre: "Renovaciones y ventas internas (BECC)", formato: "usd", tipo: "acumula", valor: (c) => c.becc },
  { id: "leads", nombre: "Leads", formato: "n", tipo: "acumula", valor: (c) => c.leads, soloVentas: true },
  { id: "leads_dia", nombre: "Leads por día", formato: "n", tipo: "tasa", valor: (c, d) => div(c.leads, d), soloVentas: true },
  { id: "agendas", nombre: "Agendas", formato: "n", tipo: "acumula", valor: (c) => c.agendas },
  { id: "agendas_dia", nombre: "Agendas por día", formato: "dec", tipo: "tasa", valor: (c, d) => div(c.agendas, d) },
  { id: "efectivas", nombre: "Llamadas presentadas", formato: "n", tipo: "acumula", valor: (c) => c.efectivas },
  { id: "cierres", nombre: "Cierres", formato: "n", tipo: "acumula", valor: (c) => c.cierres },
  { id: "t_agenda", nombre: "Tasa de agenda", formato: "pct", tipo: "tasa", valor: (c) => div(c.agendas, c.leads), soloVentas: true },
  { id: "t_efectiva", nombre: "Se presentan", formato: "pct", tipo: "tasa", valor: (c) => div(c.efectivas, c.agendas) },
  { id: "t_cierre", nombre: "Tasa de cierre", formato: "pct", tipo: "tasa", valor: (c) => div(c.cierres, c.efectivas) },
  { id: "aov", nombre: "AOV por cierre", formato: "usd", tipo: "tasa", valor: (c) => div(c.feccu, c.cierres) },
  { id: "pauta", nombre: "Inversión en Meta Ads", formato: "usd", tipo: "neutro", valor: (c) => c.pauta },
  { id: "costo_cierre", nombre: "Costo por cierre (solo pauta)", formato: "usd", tipo: "costo", valor: (c) => div(c.pauta, c.cierres) },
]

export function formatear(v: number | null | undefined, f: Kpi["formato"]) {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—"
  const n = (d: number) => v.toLocaleString("es-AR", { maximumFractionDigits: d })
  if (f === "usd") return `$${n(0)}`
  if (f === "pct") return `${(v * 100).toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`
  return n(f === "dec" ? 1 : 0)
}

// Cuánto del mes ya pasó, contando hoy (0 si no empezó, 1 si terminó).
export function avanceDelMes(mes: string, hoy: string) {
  const [y, m] = mes.split("-").map(Number)
  const dias = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const pasados = hoy.slice(0, 7) < mes ? 0 : hoy.slice(0, 7) > mes ? dias : Number(hoy.slice(8, 10))
  return { dias, pasados, quedan: dias - pasados, parte: pasados / dias }
}

export type Estado = "bien" | "cerca" | "lejos" | null
// Compara lo real con el objetivo; lo que se acumula se mide contra lo que tocaría a esta altura del mes.
export function estadoDe(k: Kpi, real: number | null, meta: number | null, parte: number): Estado {
  if (k.tipo === "neutro" || real === null || !meta || parte === 0) return null
  const r = k.tipo === "costo" ? (real > 0 ? meta / real : 0) : real / (k.tipo === "acumula" ? meta * parte : meta)
  return r >= 0.98 ? "bien" : r >= 0.8 ? "cerca" : "lejos"
}

// Embudo de una campaña de Meta para esta página: RET-… es retargeting a WhatsApp; captación, nutrición y
// recordatorios de una clase son del webinar; el resto (Follow Me Ads) es del embudo principal.
export function embudoDeCampanaObjetivo(nombre: string | null | undefined, embudoCrm: string): EmbudoObjetivo {
  const n = String(nombre || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim()
  if (/^ret-/.test(n)) return "retargeting"
  if (embudoCrm === "Webinar" || /captacion|nutricion|reminder|recordatorio/.test(n)) return "webinar"
  return "principal"
}
