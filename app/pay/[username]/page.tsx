import { cache } from "react"
import type { Metadata } from "next"
import { PaymeView, type PaymeProfile } from "@/components/payments/payme-view"
import { optimizedImage } from "@/lib/image"

const BACKEND_URL = process.env.BACKEND_URL || "http://127.0.0.1:4000"
const SERVICE_API_KEY = process.env.BACKEND_API_KEY || ""

// Page de la carte MAHU PAYME : page d'organisation creee par MAHU, sinon le
// profil du client (getPaymeData), recuperee cote serveur pour que la page
// s'affiche des l'arrivee.
const getProfile = cache(async (username: string): Promise<PaymeProfile | null> => {
  if (!SERVICE_API_KEY) return null
  try {
    const url = new URL("/api/legacy", BACKEND_URL)
    url.searchParams.set("action", "getPaymeData")
    url.searchParams.set("user", username)
    const response = await fetch(url, {
      headers: { "x-api-key": SERVICE_API_KEY },
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    })
    if (!response.ok) return null
    const data = (await response.json()) as PaymeProfile
    return data && !data.error ? data : null
  } catch {
    return null
  }
})

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params
  const profile = await getProfile(username)
  if (!profile) return { title: "MAHU PAYME" }
  const name = profile.Compagnie || profile.Nom_Complet || "MAHU PAYME"
  const title = `Payer ${name}`
  const description = "Wave, Orange Money, virement : tous les moyens de paiement au meme endroit."
  const image = profile.URL_Photo ? optimizedImage(profile.URL_Photo, 600) : undefined
  return {
    title: `${title} | MAHU PAYME`,
    description,
    openGraph: { title, description, images: image ? [image] : undefined },
  }
}

export default async function PaymePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params
  const profile = await getProfile(username)
  return <PaymeView username={username} initialProfile={profile} />
}
