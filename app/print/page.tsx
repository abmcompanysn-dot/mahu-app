import type { Metadata, Viewport } from "next"
import Link from "next/link"
import { Gabarito } from "next/font/google"
import { letterFont } from "@/components/print/fonts"
import { PersoArt } from "@/components/print/perso"
import { PrintShop } from "@/components/print/shop"
import { PRINT_DEMO, PRINT_ITEMS, PRINT_WHATSAPP_LABEL, prix, printWaLink } from "@/lib/print"
import styles from "@/components/print/shop.module.css"

const gabarito = Gabarito({ subsets: ["latin", "latin-ext"] })

const { mug, mugqr, cartes, dames } = PRINT_ITEMS
const title = "MAHU PRINT · Mug, jeu de cartes et jeu de dames avec vos photos"
const description = `Vos photos de famille imprimées à Dakar : mug ${prix(mug.price)} FCFA, mug avec QR code ${prix(mugqr.price)} FCFA, jeu de cartes ${prix(cartes.price)} FCFA, jeu de dames ${prix(dames.price)} FCFA. Voyez le résultat avant de commander.`

export const metadata: Metadata = {
  title,
  description,
  authors: [{ name: "MAHU PRINT" }],
  keywords: "mug personnalisé Dakar, jeu de cartes personnalisé, jeu de dames personnalisé, cadeau photo famille, impression numérique Dakar",
  icons: { icon: [{ url: "/print/icon.svg", type: "image/svg+xml" }], apple: [{ url: "/print/icon-180.png", sizes: "180x180" }] },
  appleWebApp: { capable: false, title: "MAHU PRINT" },
  openGraph: { title, description, siteName: "MAHU PRINT", images: [{ url: "/print/og.jpg", width: 1200, height: 630, alt: "Un jeu de cartes MAHU PRINT avec les visages de la famille" }] },
  twitter: { card: "summary_large_image", title, description, images: ["/print/og.jpg"] },
}
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" }

const ORDER_OTHER = printWaLink("Bonjour MAHU PRINT, je voudrais faire imprimer : ")

const QUESTIONS = [
  { q: "Mes photos vont-elles sur internet ?", a: "Non. L'aperçu se fait dans votre téléphone et rien n'est enregistré sur le site. Nous recevons vos photos seulement quand vous nous les envoyez sur WhatsApp." },
  { q: "Je n'arrive pas à mettre mes photos, je fais comment ?", a: "Commandez quand même. Envoyez vos photos sur WhatsApp et dites-nous qui est le roi, qui est la dame et qui est le valet : nous plaçons les photos pour vous." },
  { q: "Qui peut lire la lettre du QR code ?", a: "Seulement les personnes qui ont l'objet ou son lien. L'adresse est tirée au hasard et Google ne la montre pas. Avec votre code secret, vous changez le texte, vous lisez les réponses, et vous mettez la page en pause si l'objet est perdu." },
  { q: "Vous imprimez aussi autre chose ?", a: "Oui : tableaux, cartes de visite et autres objets. Dites-nous ce que vous voulez sur WhatsApp et nous vous donnons le prix." },
]

const Mark = () => (
  <svg viewBox="0 0 2 2" aria-hidden="true"><path fill="#00a3e4" d="M0 0h1v1H0z" /><path fill="#e5007d" d="M1 0h1v1H1z" /><path fill="#ffdd00" d="M0 1h1v1H0z" /><path fill="#14161a" d="M1 1h1v1H1z" /></svg>
)

export default function PrintPage() {
  const demo = PRINT_DEMO.mots![0]
  return (
    <main className={`${styles.page} ${gabarito.className}`}>
      <header className={styles.bar}>
        <a href="#creer" className={styles.brand}><Mark />MAHU PRINT</a>
        <a href="#lettre" className={styles.wide}>La lettre QR</a>
        <a href="#questions" className={styles.wide}>Questions</a>
        <a href={ORDER_OTHER} target="_blank" rel="noopener noreferrer">WhatsApp</a>
      </header>

      <PrintShop font={gabarito.style.fontFamily} />

      <section className={styles.band}>
        <h2 className={styles.h2}>Choisissez bien vos photos</h2>
        <ul className={styles.tips}>
          <li>
            <svg viewBox="0 0 300 200" aria-hidden="true">
              <rect width="300" height="200" fill="#00a3e4" />
              <svg x="40" y="-4" width="220" height="220" viewBox="0 0 200 200"><PersoArt who="maman" /></svg>
            </svg>
            <h3>Le visage de près</h3>
            <p>Une personne par photo, de face. Sur une carte ou un pion, un visage lointain ne se voit plus.</p>
          </li>
          <li>
            <svg viewBox="0 0 300 200" aria-hidden="true">
              <rect width="300" height="200" fill="#ffdd00" />
              <circle cx="256" cy="38" r="58" fill="#fff" />
              <circle cx="256" cy="38" r="36" fill="#ff9d00" />
              <svg x="20" y="-2" width="214" height="214" viewBox="0 0 200 200"><PersoArt who="fils" /></svg>
            </svg>
            <h3>En plein jour</h3>
            <p>La lumière du jour donne de belles couleurs. Évitez les filtres et les photos prises la nuit.</p>
          </li>
          <li>
            <svg viewBox="0 0 300 200" aria-hidden="true">
              <rect width="300" height="200" fill="#e5007d" />
              <path d="M70 26h160a16 16 0 0 1 16 16v130l26 18H70a16 16 0 0 1-16-16V42a16 16 0 0 1 16-16z" fill="#fff" />
              <svg x="68" y="40" width="112" height="136" viewBox="16 6 168 200" preserveAspectRatio="xMidYMin slice"><rect x="-40" width="300" height="220" fill="#bfe9fb" /><PersoArt who="fille" /></svg>
              <rect x="190" y="138" width="46" height="34" rx="8" fill="#14161a" />
              <text x="213" y="162" textAnchor="middle" fontWeight="800" fontSize="20" fill="#fff">HD</text>
            </svg>
            <h3>En qualité HD</h3>
            <p>Dans WhatsApp, touchez « HD » avant d&apos;envoyer, ou envoyez la photo comme document.</p>
          </li>
        </ul>
      </section>

      <section id="lettre" className={`${styles.band} ${styles.letter}`}>
        <div className={styles.letterGrid}>
          <div>
            <h2 className={styles.h2}>Cachez une lettre derrière un QR code</h2>
            <ol>
              <li><strong>Vous écrivez votre histoire</strong>Un petit mot, un souvenir ou une longue lettre. Vous changez le texte quand vous voulez.</li>
              <li><strong>La personne scanne</strong>La lettre s&apos;ouvre dans son téléphone, sans application et sans compte.</li>
              <li><strong>Elle vous répond</strong>Vous lisez sa réponse avec votre code secret.</li>
            </ol>
            <p className={styles.price}>Le mug avec QR code : <b>{prix(mugqr.price)} FCFA</b></p>
            <Link href={`/m/${PRINT_DEMO.code}`} className={styles.demo}>Lire une lettre d&apos;exemple</Link>
          </div>
          <div className={`${styles.paper} ${letterFont.className}`}>
            <h3>{demo.titre}</h3>
            {demo.texte.split("\n\n").map((p) => <p key={p}>{p}</p>)}
            <p className={styles.reply}>« {PRINT_DEMO.reponses[0].texte} »<small>Réponse de {PRINT_DEMO.reponses[0].nom}, lettre d&apos;exemple</small></p>
          </div>
        </div>
      </section>

      <section id="questions" className={`${styles.band} ${styles.faq}`}>
        <h2 className={styles.h2}>Vos questions</h2>
        <div>
          {QUESTIONS.map(({ q, a }) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </div>
      </section>

      <footer className={styles.foot}>
        <div>
          <h2 className={styles.h2}>Autre chose à imprimer ?</h2>
          <p>Tableaux, cartes de visite, grandes quantités : écrivez-nous sur WhatsApp au <span className="whitespace-nowrap">{PRINT_WHATSAPP_LABEL}</span>.</p>
        </div>
        <a className={styles.order} href={ORDER_OTHER} target="_blank" rel="noopener noreferrer">Écrire sur WhatsApp</a>
        <nav aria-label="Liens">
          <a href="https://mahu.cards">mahu.cards</a>
          <Link href="/confidentialite">Confidentialité</Link>
          <Link href="/conditions-utilisation">Conditions</Link>
        </nav>
      </footer>
    </main>
  )
}
