import { notFound } from "next/navigation"
import { PanelNegocio } from "@/components/panel-negocio"
import { Objetivos2027 } from "@/components/objetivos-2027"
import { TareasEquipo } from "@/components/tareas-equipo"
import { esPaginaPanel, TITULOS_PANEL } from "@/lib/panel-paginas"

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<{ pagina: string }> }) {
  const { pagina } = await params
  const titulo = esPaginaPanel(pagina) ? TITULOS_PANEL[pagina] : null
  return { title: titulo ? `${titulo} · Panel del negocio | Exposure OS` : "Panel del negocio | Exposure OS" }
}

export default async function PaginaPanelNegocio({ params }: { params: Promise<{ pagina: string }> }) {
  const { pagina } = await params
  if (!esPaginaPanel(pagina)) notFound()
  // «El equipo» ya no es la página del panel embebido: son las tareas de cada miembro (las ve todo el equipo).
  if (pagina === "equipo") return <TareasEquipo />
  if (pagina === "objetivos") return <Objetivos2027 />
  return <PanelNegocio pagina={pagina} />
}
