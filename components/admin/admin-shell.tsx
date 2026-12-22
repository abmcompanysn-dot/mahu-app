"use client"

import { useEffect } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Activity, BarChart3, Loader2, Megaphone, Shield, Sparkles, Users, Wallet, IdCard, ShoppingBag, Package, MessageSquare, Building2, BadgeDollarSign, Mail, Monitor, GraduationCap, Printer, Server, QrCode, HandCoins, Store, Gift } from "lucide-react"
import { cn } from "@/lib/utils"
import { useAdminAuth } from "@/contexts/admin-auth-context"

const NAV_ITEMS = [
  { href: "/admin", label: "Paiements", icon: Wallet },
  { href: "/admin/orders", label: "Commandes", icon: ShoppingBag },
  { href: "/admin/products", label: "Catalogue", icon: Package },
  { href: "/admin/pricing", label: "Tarifs", icon: BadgeDollarSign },
  { href: "/admin/contacts", label: "Messages contact", icon: MessageSquare },
  { href: "/admin/enterprise", label: "Demandes entreprise", icon: Building2 },
  { href: "/admin/emailing", label: "Emailing clients", icon: Mail },
  { href: "/admin/cloud-pc", label: "Cloud PC", icon: Monitor },
  { href: "/admin/users", label: "Utilisateurs", icon: Users },
  { href: "/admin/cartes-sans-compte", label: "Cartes sans compte", icon: Store },
  { href: "/admin/announcements", label: "Annonces", icon: Megaphone },
  { href: "/admin/payme", label: "MAHU PAYME", icon: HandCoins },
  { href: "/admin/print", label: "MAHU Émotion+", icon: Gift },
  { href: "/admin/print/commandes", label: "Commandes Émotion+", icon: ShoppingBag },
  { href: "/admin/cards", label: "Cartes & revendeurs", icon: IdCard },
  { href: "/admin/cartes-etudiants", label: "Cartes etudiants", icon: GraduationCap },
  { href: "/admin/cartes-bu-bees", label: "Generateur Bu Bees", icon: Printer },
  { href: "/admin/qr-studio", label: "Studio QR", icon: QrCode },
  { href: "/admin/consumption", label: "Consommation IA", icon: BarChart3 },
  { href: "/admin/litellm", label: "Etat LiteLLM", icon: Activity },
  { href: "/admin/services", label: "Services du serveur", icon: Server },
  { href: "/admin/beta", label: "Beta carte IA", icon: Sparkles },
  { href: "/admin/security", label: "Securite", icon: Shield },
]

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { isAuthenticated, isLoading } = useAdminAuth()

  const isLoginPage = pathname === "/admin/login"

  useEffect(() => {
    if (!isLoading && !isAuthenticated && !isLoginPage) {
      router.replace("/admin/login")
    }
  }, [isLoading, isAuthenticated, isLoginPage, router])

  if (isLoginPage) {
    return <>{children}</>
  }

  if (isLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border/50 bg-card/30 backdrop-blur-xl sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 md:px-6 flex items-center gap-1 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            // Le lien le plus precis gagne : /admin/print/commandes n'allume pas aussi /admin/print.
            const matches = (href: string) => pathname === href || (href !== "/admin" && pathname.startsWith(href + "/"))
            const active = matches(item.href) && !NAV_ITEMS.some((o) => o.href.length > item.href.length && matches(o.href))
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2 px-4 py-4 text-sm font-medium whitespace-nowrap border-b-2 transition-colors",
                  active
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                <item.icon className="w-4 h-4" />
                {item.label}
              </Link>
            )
          })}
        </div>
      </nav>
      {children}
    </div>
  )
}
