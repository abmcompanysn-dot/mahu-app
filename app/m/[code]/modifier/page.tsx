import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { OwnerSpace } from "@/components/print/owner-space"
import { PRINT_CODE } from "@/lib/print"

export const metadata: Metadata = {
  title: "Votre espace | MAHU Émotion+",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
}

// Aucune lecture ici : la page ne dit pas si le code existe, seul le code secret l'ouvre.
export default async function PrintOwnerPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  if (!PRINT_CODE.test(code)) notFound()
  return <OwnerSpace code={code} />
}
