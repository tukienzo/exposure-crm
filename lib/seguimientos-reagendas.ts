// Re-agendas desde seguimiento (Nahuel, 14/12/2026): qué seguimiento hizo que el lead volviera a agendar.
// Dos fuentes, sin contar doble:
//   · automática: una agenda NUEVA de la misma persona (person_id o teléfono) creada después del día de la call.
//     Se la lleva el último FUP hecho antes (o el mismo día) de esa agenda nueva (último toque).
//   · manual: el closer marca «agendó» en el FUP (fups.N.agendo). Cuenta solo si ninguna agenda automática ya se
//     atribuyó a ese FUP (p. ej. la 2da call se agendó por WhatsApp sin pasar por iClosed).
export type AgendaPosterior = { id: string; creada: string; fecha_call?: string | null; show?: boolean | null; cerro?: boolean | null }
export type Reagenda = { fecha: string; plantilla: string | null; fup: string | null; tipo: string | null; origen: "auto" | "manual"; agenda_id?: string }

export function reagendasDe(fups: Record<string, any> | null | undefined, posteriores: AgendaPosterior[] = []): Reagenda[] {
  const hechos = Object.entries(fups || {})
    .filter(([k, e]) => /^\d+$/.test(k) && e?.hecho && e.fecha)
    .map(([k, e]) => ({ k, e }))
    .sort((a, b) => String(a.e.fecha).localeCompare(String(b.e.fecha)))
  const out: Reagenda[] = []
  const usados = new Set<string>()
  for (const ag of posteriores) {
    const d = String(ag.creada || "").slice(0, 10)
    const ult = hechos.filter(h => String(h.e.fecha) <= d).pop()
    if (!ult) continue                               // re-agendó sin ningún FUP antes: no es por seguimiento
    usados.add(ult.k)
    out.push({ fecha: d, plantilla: ult.e.plantilla || null, fup: ult.k, tipo: ult.e.tipo || null, origen: "auto", agenda_id: ag.id })
  }
  for (const h of hechos) if (h.e.agendo === true && !usados.has(h.k)) {
    out.push({ fecha: String(h.e.fecha).slice(0, 10), plantilla: h.e.plantilla || null, fup: h.k, tipo: h.e.tipo || null, origen: "manual" })
  }
  return out
}
