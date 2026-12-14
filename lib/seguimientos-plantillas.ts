// Catálogo de seguimientos (Nahuel, 14/12/2026): los mensajes que el equipo manda en cada FUP, para medir cuál funciona.
// Fuente: Google Doc «Seguimientos» (1BOkN7jRvOLiyXIO8oarvRWhg5VtMD9sLZ9T-doMRulY). Las imágenes están en public/seguimientos/.
// Para sumar uno nuevo: agregalo acá con un id que no cambie nunca (los FUP guardan ese id en `fups.N.plantilla`).
// Faltan los de Cristian.

export const TIPOS_FUP = ["Texto", "Audio", "Foto 1 VW", "Video 1 VW", "Sticker", "Llamada"] as const

export type PlantillaSeguimiento = {
  id: string
  nombre: string
  tipo: (typeof TIPOS_FUP)[number]
  orden: number            // en qué número de FUP se suele mandar
  texto?: string
  imagenes?: string[]
  autor?: string
}

export const PLANTILLAS_SEGUIMIENTO: PlantillaSeguimiento[] = [
  { id: "viste-mi-msj", nombre: "¿Viste mi msj?", tipo: "Texto", orden: 1, texto: "Viste mi msj?" },
  { id: "estas", nombre: "¿Estás?", tipo: "Texto", orden: 2, texto: "Estas?" },
  { id: "quedo-atento", nombre: "Quedo atento", tipo: "Texto", orden: 3, texto: "Quedo atento" },
  { id: "foto-1vw", nombre: "Foto para ver una vez", tipo: "Foto 1 VW", orden: 4, texto: "(Foto para ver una vez)", imagenes: ["/seguimientos/foto-1vw-a.jpg", "/seguimientos/foto-1vw-b.jpg"] },
  { id: "sticker-se-que-estas", nombre: "Sticker «Sé que estás ahí»", tipo: "Sticker", orden: 5, imagenes: ["/seguimientos/sticker.jpg"] },
]

export const plantillaPorId = (id?: string | null) => PLANTILLAS_SEGUIMIENTO.find(p => p.id === id) || null
