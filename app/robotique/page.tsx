import type { Metadata } from "next"
import { Manrope } from "next/font/google"
import { RobotiqueView } from "./robotique-view"

// Police du site et des ecrans dessines en 3D (les textures la lisent par son nom).
const manrope = Manrope({ subsets: ["latin"], weight: ["500", "700", "800"] })

const title = "MAHU Robotique System · Bornes et robots fabriqués à Dakar"
const description =
  "Bornes de ticket, de commande et de paiement, et robot chariot pour l'atelier, fabriqués et entretenus à Dakar par MAHU. Voyez chaque machine en 3D et demandez un devis."

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    title,
    description,
    siteName: "MAHU Robotique",
    images: [{ url: "/robotique/og.jpg", width: 1200, height: 630, alt: "Les bornes MAHU et le Robot MAHU Atelier" }],
  },
  twitter: { card: "summary_large_image", title, description, images: ["/robotique/og.jpg"] },
}

export default function RobotiquePage() {
  return <RobotiqueView font={manrope.style.fontFamily} fontClass={manrope.className} />
}
