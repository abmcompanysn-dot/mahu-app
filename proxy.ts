import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { PUBLIC_PROFILE_HOST, PUBLIC_PROFILE_URL } from "@/lib/site"

// L'espace admin (/admin/*) n'est joignable QUE via ce sous-domaine dedie -
// sur tout autre domaine (ai.mahu.cards, previews, etc.) ces routes renvoient
// un simple 404, comme si elles n'existaient pas. Meme deploiement Next.js,
// juste un deuxieme enregistrement DNS (CNAME/A) pointant vers le meme
// serveur - voir la note de deploiement donnee a l'utilisateur.
const ADMIN_HOST = "mahu.mahu.cards"

// Sur ai.mahu.cards, le mode IA est l'experience d'accueil : la racine ("/")
// affiche directement /ai, mais le reste du site (dashboard, profils publics,
// pages legales) reste joignable normalement sur ce meme sous-domaine.
const AI_HOST = "ai.mahu.cards"

// cloud.mahu.cards est la porte d'entree du back-office entreprise : la
// racine redirige vers /enterprise-portal. Contrairement a /admin, ce chemin
// n'est pas verrouille aux autres domaines - c'est un espace client, pas un
// panel interne, donc pas de raison de le bloquer ailleurs (ex: dashboard
// principal, previews).
const CLOUD_HOST = "cloud.mahu.cards"

// myfocus.mahu.cards : page de l'appli Android MyFocus (app/myfocus). Le lien
// de confidentialite affiche dans l'appli pointe sur /confidentialite.
const MYFOCUS_HOST = "myfocus.mahu.cards"
const MYFOCUS_PATHS: Record<string, string> = { "/": "/myfocus", "/confidentialite": "/myfocus/confidentialite" }

// robotique.mahu.cards : site MAHU Robotique System (app/robotique).
const ROBOTIQUE_HOST = "robotique.mahu.cards"

// emotion.mahu.cards : site MAHU Emotion+ (app/emotion). print.mahu.cards est
// son ancienne adresse (cartes de visite, QR et liens deja partages) : elle
// continue de marcher et montre le meme site.
const EMOTION_HOSTS = ["emotion.mahu.cards", "print.mahu.cards"]

// Robots d'IA (entrainement, resume, agents) : refuses sur tout le site.
// Les moteurs de recherche (Googlebot, Bingbot) et les apercus de liens
// (WhatsApp, facebookexternalhit, LinkedIn) restent autorises.
const AI_BOTS =
  /GPTBot|ChatGPT-User|OAI-SearchBot|ClaudeBot|Claude-Web|Claude-User|Claude-SearchBot|anthropic-ai|CCBot|PerplexityBot|Perplexity-User|Bytespider|Amazonbot|meta-externalagent|meta-externalfetcher|FacebookBot|Diffbot|cohere-ai|cohere-training-data-crawler|YouBot|Timpibot|ImagesiftBot|omgili|Google-CloudVertexBot|AI2Bot|Ai2Bot-Dolma|PanguBot|Kangaroo Bot|Sidetrade|Scrapy|DuckAssistBot|MistralAI-User|iaskspider|ICC-Crawler|VelenPublicWebCrawler|Webzio-Extended|img2dataset|Brightbot|Crawlspace|QualifiedBot|SemrushBot-OCOB|Novellum/i

function isDevHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".local")
}

export function proxy(request: NextRequest) {
  // request.nextUrl.hostname is unreliable when self-hosted behind a
  // reverse proxy (Caddy/Cloudflare Tunnel here) - it reflects the address
  // Next.js's own server is bound to, not the client's Host header. Read
  // the real Host header directly instead (strip the port, if any).
  if (AI_BOTS.test(request.headers.get("user-agent") || "")) {
    return new NextResponse("Forbidden", { status: 403 })
  }

  const hostname = (request.headers.get("host") || request.nextUrl.hostname).split(":")[0]
  const { pathname } = request.nextUrl

  // MAHU PRINT est devenu MAHU Emotion+ : /print mene a /emotion, sur le meme domaine.
  if (pathname === "/print" || pathname === "/print/") {
    const base = isDevHost(hostname) ? request.url : `https://${hostname}`
    return NextResponse.redirect(new URL("/emotion" + request.nextUrl.search, base), 308)
  }

  // En local (npm run dev), pas de sous-domaine dedie disponible : /admin
  // reste accessible normalement pour pouvoir developper/tester.
  if (isDevHost(hostname)) {
    return NextResponse.next()
  }

  const isAdminPath = pathname === "/admin" || pathname.startsWith("/admin/")
  const isInternal =
    pathname.startsWith("/_next") || pathname.startsWith("/api") || pathname === "/favicon.ico"

  if (hostname === ADMIN_HOST) {
    if (isInternal) return NextResponse.next()
    if (!isAdminPath) {
      // Built from the known-good external host, not request.url (which
      // carries the same unreliable localhost-based origin as nextUrl).
      return NextResponse.redirect(new URL("/admin/login", `https://${ADMIN_HOST}`))
    }
    return NextResponse.next()
  }

  // Sur tout autre domaine, l'espace admin n'existe pas.
  if (isAdminPath) {
    return new NextResponse("Not found", { status: 404 })
  }

  // Profils publics et cartes : une seule adresse officielle (call.mahu.cards,
  // voir lib/site.ts). Un lien ouvert sur un autre domaine Mahu y est
  // redirige, pour que tous les liens partages et QR restent identiques.
  // /pay/ = page de paiement de la carte MAHU PAYME, /m/ = page d'un objet MAHU Emotion+.
  const isPublicCardPath = ["/p/", "/c/", "/pay/", "/m/"].some((prefix) => pathname.startsWith(prefix))
  if (isPublicCardPath && hostname !== PUBLIC_PROFILE_HOST && hostname.endsWith("mahu.cards")) {
    const target = new URL(pathname + request.nextUrl.search, PUBLIC_PROFILE_URL)
    return NextResponse.redirect(target, 308)
  }

  if (hostname === AI_HOST && pathname === "/") {
    // A redirect, not a rewrite: self-hosted Next.js serves the statically
    // cached "/" HTML regardless of an x-middleware-rewrite target when both
    // routes are fully static (confirmed via x-nextjs-cache: HIT even with
    // the rewrite header present) - a real client round-trip avoids that.
    return NextResponse.redirect(new URL("/ai", `https://${AI_HOST}`))
  }

  if (hostname === MYFOCUS_HOST && MYFOCUS_PATHS[pathname]) {
    return NextResponse.redirect(new URL(MYFOCUS_PATHS[pathname], `https://${MYFOCUS_HOST}`))
  }

  if (hostname === ROBOTIQUE_HOST && pathname === "/") {
    return NextResponse.redirect(new URL("/robotique", `https://${ROBOTIQUE_HOST}`))
  }

  if (EMOTION_HOSTS.includes(hostname) && pathname === "/") {
    return NextResponse.redirect(new URL("/emotion", `https://${hostname}`))
  }

  if (hostname === CLOUD_HOST && pathname === "/") {
    return NextResponse.redirect(new URL("/enterprise-portal", `https://${CLOUD_HOST}`))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
}
