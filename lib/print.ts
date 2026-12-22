// MAHU Emotion+ (ex-MAHU PRINT) : objets imprimes (tableau, mug, jeux...) avec
// ou sans QR code. Avec QR code, la page /m/<code> affiche les mots et la
// personne qui a recu le cadeau peut repondre ; un tableau peut aussi ouvrir une
// conversation privee dans Yes ABMCY entre les personnes du tableau.
// Memes regles cote serveur : backend/internal/handlers/print_*.go.

import { PUBLIC_PROFILE_URL } from "@/lib/site"

export type PrintType =
  | "tableau-amour" | "tableau-duo" | "tableau-union" | "mug" | "jeu-cartes" | "jeu-dames" | "jeu-ludo"
  | "tableau" | "carte" | "tshirt" | "affiche" | "porte-cles" | "autre"

export const PRINT_TYPES: { value: PrintType; label: string }[] = [
  { value: "tableau-amour", label: "Tableau d'amour" },
  { value: "tableau-duo", label: "Tableau (un pour chacun)" },
  { value: "tableau-union", label: "Tableau d'union" },
  { value: "mug", label: "Mug" },
  { value: "jeu-cartes", label: "Jeu de cartes" },
  { value: "jeu-dames", label: "Jeu de dames" },
  { value: "jeu-ludo", label: "Jeu de ludo" },
  { value: "tableau", label: "Tableau" },
  { value: "carte", label: "Carte" },
  { value: "tshirt", label: "T-shirt" },
  { value: "affiche", label: "Affiche" },
  { value: "porte-cles", label: "Porte-clés" },
  { value: "autre", label: "Autre objet" },
]

// Boutique /emotion. Un produit = un objet a regarder (et sa couleur d'encre) ;
// un article = une ligne de commande avec son prix en FCFA. Prix null : le prix
// se donne sur WhatsApp (il n'est pas encore fixe).
export type PrintProduct = "tableau" | "mug" | "cartes" | "dames" | "ludo"
export const PRINT_PRODUCTS: Record<PrintProduct, { ink: string; onInk: string }> = {
  tableau: { ink: "#d3062f", onInk: "#ffffff" },
  mug: { ink: "#00a3e4", onInk: "#14161a" },
  cartes: { ink: "#e5007d", onInk: "#ffffff" },
  dames: { ink: "#ffdd00", onInk: "#14161a" },
  ludo: { ink: "#0b8f4d", onInk: "#ffffff" },
}
export type PrintItem = "amour" | "duo" | "union" | "mug" | "mugqr" | "cartes" | "cartesqr" | "dames" | "ludo"
export const PRINT_ITEMS: Record<PrintItem, { name: string; price: number | null; product: PrintProduct }> = {
  amour: { name: "Tableau d'amour", price: null, product: "tableau" },
  duo: { name: "Deux tableaux, un pour chacun", price: null, product: "tableau" },
  union: { name: "Tableau d'union", price: null, product: "tableau" },
  mug: { name: "Mug simple", price: 3500, product: "mug" },
  mugqr: { name: "Mug avec QR code", price: 5000, product: "mug" },
  cartes: { name: "Jeu de cartes", price: 6500, product: "cartes" },
  cartesqr: { name: "Jeu de cartes avec QR code", price: null, product: "cartes" },
  dames: { name: "Jeu de dames", price: 10000, product: "dames" },
  ludo: { name: "Jeu de ludo", price: null, product: "ludo" },
}
/** Les objets dont le QR code peut ouvrir une conversation Yes ABMCY. */
export const EMOTION_TABLEAUX: PrintItem[] = ["amour", "duo", "union"]
/** Couleurs du QR code : toutes assez foncees pour rester lisibles au telephone. */
export const QR_COLORS = [
  { name: "Noir", value: "#14161a" },
  { name: "Bleu", value: "#0a4f94" },
  { name: "Rose", value: "#b4005c" },
  { name: "Vert", value: "#0b6238" },
]
/** 6500 -> « 6 500 », identique cote serveur et navigateur. */
export const prix = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, "\u00a0")

export const PRINT_LIMITS = { mots: 30, titre: 120, texte: 3000, nomReponse: 60, reponse: 1500 }

export interface PrintMot {
  id?: string
  titre: string
  texte: string
}

export interface PrintPublicReply {
  nom: string
  texte: string
  createdAt: string
}

export interface PrintReply extends PrintPublicReply {
  id: string
  publiee: boolean
  lue: boolean
}

interface PrintContent {
  code: string
  type: PrintType
  pour: string
  de: string
  titre: string
  urlPhoto: string
  couleurTheme: string
  mots: PrintMot[] | null
  reponsesOuvertes: boolean
}

export interface PrintPage extends PrintContent {
  reponses: PrintPublicReply[]
  /** Vrai quand le QR ouvre aussi une conversation Yes ABMCY. */
  conversation?: boolean
  /** Prenoms des personnes de la conversation (jamais leurs e-mails). */
  personnes?: string[]
}

export interface PrintOwnerPage extends PrintContent {
  statut: "actif" | "pause"
  reponses: PrintReply[]
}

export const PRINT_CODE = /^[a-hjkmnp-z2-9]{12}$/
export const DEFAULT_PRINT_COLOR = "#0040a8"

export const printColor = (c?: string) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c : DEFAULT_PRINT_COLOR)
export const printUrl = (code: string) => `${PUBLIC_PROFILE_URL}/m/${code}`

export const printDate = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Dakar" })

/** Appel au serveur MAHU Emotion+ depuis le navigateur (proxy /api/backend). */
export async function printFetch<T>(path: string, options: { method?: string; body?: unknown; token?: string } = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/backend/api/print/${path}`, {
      method: options.method || "GET",
      headers: {
        ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
    })
  } catch {
    throw new PrintError("Pas de connexion internet. Vérifiez votre réseau, puis réessayez.", 0)
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const known = response.status < 500 && typeof data?.error === "string"
    throw new PrintError(known ? data.error : "Le service ne répond pas. Réessayez dans un instant.", response.status)
  }
  return data as T
}

export class PrintError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

export const PRINT_WHATSAPP = "221769047999"
export const PRINT_WHATSAPP_LABEL = "+221 76 904 79 99"
export const printWaLink = (text: string) => `https://wa.me/${PRINT_WHATSAPP}?text=${encodeURIComponent(text)}`

export const EMOTION_NAME = "MAHU Émotion+"
/** La conversation d'un tableau, dans l'appli Yes ABMCY (yes.abmcy.com/e/<code>). */
export const YES_APP_URL = "https://yes.abmcy.com"
export const yesBoardUrl = (code: string) => `${YES_APP_URL}/e/${code}`

// Page d'exemple (/m/exemple) : ouverte depuis /emotion, rien n'est enregistre.
export const PRINT_DEMO: PrintPage = {
  code: "exemple",
  type: "mug",
  pour: "Grande sœur",
  de: "Ton petit frère",
  titre: "Ce mug a une histoire",
  urlPhoto: "",
  couleurTheme: "#c2185b",
  mots: [
    {
      titre: "Le premier café",
      texte:
        "Tu te souviens du matin où tu m'as appris à faire le café ? J'avais mis trois cuillères de sel à la place du sucre, et tu as tout bu sans rien dire.\n\nDepuis ce jour, chaque tasse me fait penser à toi.",
    },
    { titre: "Merci", texte: "Pour les cahiers couverts la veille de la rentrée, pour les secrets gardés, et pour toutes les fois où tu as dit « c'est moi » à ma place." },
  ],
  reponsesOuvertes: true,
  reponses: [{ nom: "Tata Aïssatou", texte: "J'ai ri, puis j'ai pleuré. Gardez ce mug précieusement.", createdAt: "2026-12-12T10:00:00Z" }],
}

// Tableau d'exemple (/m/amour) : le QR code des photos du site y mene. Rien
// n'est enregistre ; le bouton de la conversation montre la demonstration.
export const PRINT_DEMO_TABLEAU: PrintPage = {
  code: "amour",
  type: "tableau-amour",
  pour: "Fatou",
  de: "Moussa",
  titre: "Fatou & Moussa",
  urlPhoto: "/emotion/couple.jpg",
  couleurTheme: "#d3062f",
  mots: [
    {
      titre: "Le jour où tout a commencé",
      texte:
        "Tu te souviens de la Corniche, ce soir de juin ? Tu riais si fort que les vendeurs de café Touba se retournaient. Moi, je savais déjà.\n\nCe tableau, c'est notre maison à nous. Chaque fois que tu passes devant, scanne-le et écris-moi : un mot, un souvenir, une bêtise. Je réponds toujours.",
    },
  ],
  reponsesOuvertes: true,
  reponses: [{ nom: "Fatou", texte: "Je l'ai accroché au salon. Tout le monde veut le même !", createdAt: "2026-12-20T18:30:00Z" }],
  conversation: true,
  personnes: ["Fatou", "Moussa"],
}

const DEMOS = [PRINT_DEMO, PRINT_DEMO_TABLEAU]
/** La page d'exemple de ce code, s'il en est une. */
export const printDemo = (code: string) => DEMOS.find((d) => d.code === code)

// ---- commande en ligne (/emotion#commander) ----

export interface PrintOrderLine {
  article: PrintItem
  quantite: number
}
export interface PrintOrderResult {
  numero: string
  total: number
  devis: boolean
}
/** Brouillon envoye par la boutique au formulaire de commande. */
export interface PrintOrderDraft {
  lignes: PrintOrderLine[]
  details: string
}
export const ORDER_EVENT = "emotion:commande"

