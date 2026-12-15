// Contenu du site MAHU Robotique System (robotique.mahu.cards).
// Textes, prix et contacts a modifier ici, sans toucher a la mise en page.
import type { ProductKey } from "./_3d/kit"

export const WHATSAPP_NUMBER = "221769047999"
export const WHATSAPP_LABEL = "+221 76 904 79 99"
export const waLink = (text: string) => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`

// Les demandes de devis arrivent comme contacts du profil support520
// (tableau de bord + e-mail), comme celles de la page /sites-web.
export const LEAD_PROFILE = "support520"

export interface Product {
  key: ProductKey
  tab: string
  name: string
  tagline: string
  desc: string
  specs: [string, string][]
  uses: string
  // Prix affiche sur le site. Mettre null pour afficher « Sur devis ».
  price: string | null
  priceNote: string
}

export const PRODUCTS: Product[] = [
  {
    key: "b10",
    tab: "Borne 10\"",
    name: "Borne MAHU 10 pouces",
    tagline: "La borne compacte pour la file d’attente",
    desc: "Le client touche l’écran ou présente son QR code, et son ticket numéroté sort tout de suite. Petite et légère, elle se pose dans toutes les salles d’attente.",
    specs: [
      ["1,40 m", "de haut, écran incliné vers la personne"],
      ["10 pouces", "écran tactile"],
      ["QR", "lecteur juste sous l’écran"],
      ["58 mm", "ticket imprimé"],
    ],
    uses: "Pharmacies, cliniques, petites agences, mairies de quartier",
    price: null,
    priceNote: "Selon l’écran choisi et le nombre de bornes, livrée à Dakar.",
  },
  {
    key: "b21",
    tab: "Borne 21,5\"",
    name: "Borne MAHU 21,5 pouces",
    tagline: "La grande borne pour commander, payer ou prendre un ticket",
    desc: "Un grand écran à hauteur des yeux, une console pour le QR code et la carte MAHU, le ticket juste dessous. Le client choisit son service, paie s’il le faut, et repart avec son numéro.",
    specs: [
      ["1,70 m", "de haut, écran à hauteur des yeux"],
      ["21,5 pouces", "écran tactile en portrait"],
      ["QR + NFC", "QR code, et carte MAHU en option"],
      ["58 mm", "ticket imprimé sous la console"],
    ],
    uses: "Banques, assurances, restaurants, hôpitaux",
    price: null,
    priceNote: "Selon les options (QR code, carte MAHU, paiement) et le nombre de bornes.",
  },
  {
    key: "at",
    tab: "Robot Atelier",
    name: "Robot MAHU Atelier",
    tagline: "Le chariot qui livre tout seul d’un poste à l’autre",
    desc: "Il suit une bande collée au sol, s’arrête aux postes marqués et ralentit quand quelqu’un passe. Deux étages, jusqu’à 100 kg de pièces, de cartons ou de plateaux.",
    specs: [
      ["100 kg", "sur 2 étages"],
      ["1 m/s", "au plus, là où il y a des gens"],
      ["24 V", "batterie LiFePO4 20 Ah"],
      ["0,5 m", "il s’arrête devant un obstacle"],
    ],
    uses: "Usines, entrepôts, hôpitaux, cuisines centrales",
    price: null,
    priceNote: "Selon la charge à porter et les capteurs choisis.",
  },
]

export const SUBSCRIPTION_NOTE = "Logiciel, installation et maintenance : abonnement mensuel, sur devis."
