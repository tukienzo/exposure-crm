// Catálogo de seguimientos (Nahuel, 14/12/2026): los mensajes que el equipo manda en cada FUP, para medir cuál funciona.
// Fuentes: Google Doc «Seguimientos» (1BOkN7jRvOLiyXIO8oarvRWhg5VtMD9sLZ9T-doMRulY) y «Estructura de seguimiento comercial»
// de Cristian, protocolo nov/dic 2026 (15gUzbawAUeJ7Gid2UKbFzZvGEM4FW7IP). Las imágenes están en public/seguimientos/.
// Para sumar uno nuevo: agregalo acá con un id que no cambie nunca (los FUP guardan ese id en `fups.N.plantilla`).

export const TIPOS_FUP = ["Texto", "Audio", "Foto 1 VW", "Video 1 VW", "Sticker", "Imagen", "Demo app", "Llamada"] as const

// Criterio operativo del protocolo de Cristian: qué recurso según el momento comercial
export const MOMENTOS = ["Lead frío", "Lead interesado", "Lead indeciso", "Cliente activo", "Próxima cuota"] as const

export type PlantillaSeguimiento = {
  id: string
  nombre: string
  tipo: (typeof TIPOS_FUP)[number]
  orden: number              // en qué paso de la secuencia se suele mandar
  texto?: string
  imagenes?: string[]
  link?: string
  objetivo?: string
  momento?: (typeof MOMENTOS)[number]
  autor?: string
  archivos?: { url: string; tipo: string; nombre?: string }[]   // subidos a mano desde el CRM (audio, video, imagen, PDF)
  propia?: boolean           // cargado a mano desde Ventas → Seguimientos (vive en crm_config, no en este archivo)
  creado_por?: string
}

export const PLANTILLAS_SEGUIMIENTO: PlantillaSeguimiento[] = [
  // Secuencia de textos cortos (doc «Seguimientos»)
  { id: "viste-mi-msj", nombre: "¿Viste mi msj?", tipo: "Texto", orden: 1, texto: "Viste mi msj?", momento: "Lead frío" },
  { id: "estas", nombre: "¿Estás?", tipo: "Texto", orden: 2, texto: "Estas?", momento: "Lead frío" },
  { id: "quedo-atento", nombre: "Quedo atento", tipo: "Texto", orden: 3, texto: "Quedo atento", momento: "Lead frío" },
  { id: "foto-1vw", nombre: "Foto para ver una vez (calavera con mate)", tipo: "Foto 1 VW", orden: 4,
    texto: "(Foto para ver una vez) · «Así me quedé esperando tu respuesta 🤣»", imagenes: ["/seguimientos/foto-1vw-a.jpg", "/seguimientos/foto-1vw-b.jpg"],
    objetivo: "Romper el hielo, recuperar atención y humanizar el contacto. Mandarla con un mensaje breve y natural, sin presentación comercial.", momento: "Lead frío" },
  { id: "sticker-se-que-estas", nombre: "Sticker «Sé que estás ahí»", tipo: "Sticker", orden: 5, imagenes: ["/seguimientos/sticker.jpg"],
    objetivo: "Generar cercanía sin saturar con texto. Como complemento de una conversación iniciada, no como único seguimiento repetido.", momento: "Lead frío" },
  // Protocolo de Cristian (nov/dic 2026)
  { id: "audio-30s", nombre: "Audio de 30 segundos", tipo: "Audio", orden: 6, autor: "Cristian", momento: "Lead interesado",
    objetivo: "Recuperar atención y transmitir intención humana.",
    texto: "¿Cómo estás, [nombre]? Te mando este audio para retomar lo que habíamos hablado. Estuve pensando en tu situación y creo que estaría bueno que puedas ver cómo funciona la aplicación y todo lo que estamos trabajando dentro del ecosistema. La idea es que tengas una visión más clara de lo que podrías implementar y cómo avanzar. ¿Pudiste revisar lo que te había enviado?" },
  { id: "demo-app", nombre: "DEMO de la aplicación", tipo: "Demo app", orden: 7, autor: "Cristian", momento: "Lead interesado",
    link: "https://demo.exposure.com.ar/registro",
    objetivo: "Tangibilizar el producto y reforzar el valor percibido. Mandarla con una intro de qué va a ver y por qué le sirve a su situación." },
  { id: "captura-fomo", nombre: "Captura de la app + FOMO", tipo: "Imagen", orden: 8, autor: "Cristian", momento: "Lead indeciso",
    imagenes: ["/seguimientos/captura-demo-fomo.png"],
    objetivo: "Reactivar interés y generar urgencia legítima: solo novedades, fechas límite o avances reales, nunca escasez ficticia.",
    texto: "[Nombre], mirá esto. Te comparto una captura para que puedas ver cómo se está trabajando dentro de la aplicación. Justamente quería mostrártelo porque creo que te puede ayudar a visualizar mejor lo que hablamos. Hay algunas novedades y oportunidades que estaría bueno que tengas presentes antes de tomar una decisión." },
  { id: "recordatorio-cuota", nombre: "Recordatorio de próxima cuota", tipo: "Texto", orden: 9, autor: "Cristian", momento: "Próxima cuota",
    objetivo: "Continuidad y cumplimiento: recordar antes del vencimiento, confirmar el pago y actualizar el estado.",
    texto: "Buenas, [nombre]. ¿Cómo venís? Te escribo para recordarte que se acerca la fecha de tu próxima cuota, correspondiente al [fecha]. Quería anticipártelo para que podamos mantener todo organizado y que sigas avanzando con el programa sin inconvenientes. Cualquier cosa, estoy atento." },
  { id: "puedo-hacerte-una-pregunta", nombre: "¿Puedo hacerte una pregunta?", tipo: "Texto", orden: 10, texto: "Puedo hacerte una pregunta?", momento: "Lead frío" },
]

// Los que se cargan a mano desde el CRM (botón «Agregar seguimiento»). Viven en crm_config (clave seg_plantilla:<id>)
// y se registran al leerlos de /api/seguimientos/plantillas (cliente) o con cargarPlantillasPropias (servidor).
let PROPIAS: PlantillaSeguimiento[] = []
export const PREFIJO_PROPIAS = "seg_plantilla:"
export function registrarPlantillas(lista: PlantillaSeguimiento[]) { PROPIAS = lista.map(p => ({ ...p, propia: true })) }
export const todasPlantillas = () => [...PLANTILLAS_SEGUIMIENTO, ...PROPIAS]

export const plantillaPorId = (id?: string | null) => todasPlantillas().find(p => p.id === id) || null
