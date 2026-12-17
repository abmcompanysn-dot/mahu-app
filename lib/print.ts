// MAHU PRINT : objets imprimes (mug, tableau, carte...) avec ou sans QR code.
// Avec QR code, la page /m/<code> affiche les mots et la personne qui a recu le
// cadeau peut repondre. Memes regles cote serveur : backend/internal/handlers/print_*.go.

import { PUBLIC_PROFILE_URL } from "@/lib/site"

export type PrintType = "mug" | "jeu-cartes" | "jeu-dames" | "tableau" | "carte" | "tshirt" | "affiche" | "porte-cles" | "autre"

export const PRINT_TYPES: { value: PrintType; label: string }[] = [
  { value: "mug", label: "Mug" },
  { value: "jeu-cartes", label: "Jeu de cartes" },
  { value: "jeu-dames", label: "Jeu de dames" },
  { value: "tableau", label: "Tableau" },
  { value: "carte", label: "Carte" },
  { value: "tshirt", label: "T-shirt" },
  { value: "affiche", label: "Affiche" },
  { value: "porte-cles", label: "Porte-clés" },
  { value: "autre", label: "Autre objet" },
]

// Boutique /print. Un produit = un objet a regarder (et sa couleur d'encre) ;
// un article = une ligne de commande avec son prix en FCFA.
export type PrintProduct = "mug" | "cartes" | "dames"
export const PRINT_PRODUCTS: Record<PrintProduct, { ink: string; onInk: string }> = {
  mug: { ink: "#00a3e4", onInk: "#14161a" },
  cartes: { ink: "#e5007d", onInk: "#ffffff" },
  dames: { ink: "#ffdd00", onInk: "#14161a" },
}
export type PrintItem = "mug" | "mugqr" | "cartes" | "dames"
export const PRINT_ITEMS: Record<PrintItem, { name: string; price: number; product: PrintProduct }> = {
  mug: { name: "Mug simple", price: 3500, product: "mug" },
  mugqr: { name: "Mug avec QR code", price: 5000, product: "mug" },
  cartes: { name: "Jeu de cartes", price: 6500, product: "cartes" },
  dames: { name: "Jeu de dames", price: 10000, product: "dames" },
}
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

/** Appel au serveur MAHU PRINT depuis le navigateur (proxy /api/backend). */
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

// Page d'exemple (/m/exemple) : ouverte depuis /print, rien n'est enregistre.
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
