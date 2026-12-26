// Registros de los recursos gratis (tabla recursos_registros, la llena la Edge Function recursos-acceso).
export type LeadMagnet = {
  id: string
  recurso: string
  nombre: string
  email: string
  telefono: string
  pais: string | null
  utm: Record<string, string> | null
  creado_at: string
  verificado_at: string | null
  accesos: number
  ultimo_acceso: string | null
}

export const RECURSOS: Record<string, { nombre: string; ruta: string }> = {
  "negocio-con-agentes": { nombre: "4 agentes de inteligencia artificial", ruta: "/recursos/negocio-con-agentes/" },
}
export const nombreRecurso = (r: string) => RECURSOS[r]?.nombre || r

/** Fecha del registro en hora argentina (AAAA-MM-DD). */
export const diaRegistro = (iso: string) => new Date(new Date(iso).getTime() - 3 * 3600000).toISOString().slice(0, 10)

export function origenDe(l: LeadMagnet) {
  const u = l.utm || {}
  if (u.utm_source) return [u.utm_source, u.utm_campaign].filter(Boolean).join(" · ")
  if (u.referrer) { try { return new URL(u.referrer).hostname.replace(/^www\./, "") } catch { return "Otro sitio" } }
  return "Directo"
}

/** Link de WhatsApp. Los celulares argentinos necesitan el 9 después del 54. */
export function linkWhatsapp(l: LeadMagnet) {
  let n = l.telefono.replace(/\D/g, "")
  if (n.startsWith("54") && !n.startsWith("549")) n = `549${n.slice(2)}`
  return `https://wa.me/${n}`
}
