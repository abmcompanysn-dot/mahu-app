import { cache } from "react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { MessageView } from "@/components/print/message-view"
import { PRINT_CODE, printDemo, type PrintPage } from "@/lib/print"

const BACKEND_URL = process.env.BACKEND_URL || "http://127.0.0.1:4000"
const SERVICE_API_KEY = process.env.BACKEND_API_KEY || ""

// L'adresse du QR suffit pour lire la page : pas de referencement, et le titre
// (visible dans un apercu WhatsApp ou l'historique) ne dit rien du message.
export const metadata: Metadata = {
  title: "Une lettre vous attend | MAHU Émotion+",
  description: "Scannez, lisez, répondez.",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
  openGraph: { title: "Une lettre vous attend", description: "Scannez, lisez, répondez.", siteName: "MAHU Émotion+" },
}

// null = page inconnue ou en pause ; une panne du serveur passe par error.tsx.
const getPage = cache(async (code: string): Promise<PrintPage | null> => {
  const demo = printDemo(code)
  if (demo) return demo
  if (!PRINT_CODE.test(code)) return null
  const response = await fetch(new URL(`/api/print/${code}`, BACKEND_URL), {
    headers: { "x-api-key": SERVICE_API_KEY },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`MAHU Emotion+ : le serveur a repondu ${response.status}`)
  return (await response.json()) as PrintPage
})

export default async function PrintMessagePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const page = await getPage(code)
  if (!page) notFound()
  return <MessageView page={page} />
}
