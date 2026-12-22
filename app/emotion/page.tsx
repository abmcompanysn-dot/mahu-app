import type { Metadata, Viewport } from "next"
import Link from "next/link"
import { Gabarito } from "next/font/google"
import { letterFont } from "@/components/print/fonts"
import { PersoArt } from "@/components/print/perso"
import { PrintShop } from "@/components/print/shop"
import { EMOTION_NAME, PRINT_DEMO, PRINT_ITEMS, PRINT_WHATSAPP_LABEL, prix, printWaLink } from "@/lib/print"
import styles from "@/components/print/shop.module.css"

const gabarito = Gabarito({ subsets: ["latin", "latin-ext"] })

const { mug, mugqr, cartes, dames } = PRINT_ITEMS
const MOTTO = "Laissez-vous des émotions. Laissez-vous des souvenirs."
const title = `${EMOTION_NAME} · Tableaux QR pour vous écrire, mugs et jeux avec vos photos`
const description = `${MOTTO} Tableaux d'amour et d'union avec un QR code pour vous écrire, mug ${prix(mug.price!)} FCFA, jeu de cartes ${prix(cartes.price!)} FCFA, jeu de dames ${prix(dames.price!)} FCFA, ludo avec vos photos. Imprimé à Dakar.`

export const metadata: Metadata = {
  title,
  description,
  authors: [{ name: EMOTION_NAME }],
  keywords: "tableau personnalisé QR code Dakar, tableau d'amour, cadeau couple, cadeau mariage, mug personnalisé Dakar, jeu de cartes personnalisé, jeu de dames personnalisé, ludo personnalisé, cadeau photo famille",
  icons: { icon: [{ url: "/print/icon.svg", type: "image/svg+xml" }], apple: [{ url: "/print/icon-180.png", sizes: "180x180" }] },
  appleWebApp: { capable: false, title: EMOTION_NAME },
  openGraph: { title, description, siteName: EMOTION_NAME, images: [{ url: "/print/og.jpg", width: 1200, height: 630, alt: "Un jeu de cartes MAHU avec les visages de la famille" }] },
  twitter: { card: "summary_large_image", title, description, images: ["/print/og.jpg"] },
}
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" }

const ORDER_OTHER = printWaLink(`Bonjour ${EMOTION_NAME}, je voudrais faire imprimer : `)

const QUESTIONS = [
  { q: "Qui peut lire nos messages du tableau ?", a: "Seulement les personnes du tableau. Chacune entre dans la conversation avec l'adresse e-mail que vous nous avez donnée. Quelqu'un d'autre peut scanner le QR code : il lit votre mot, mais il ne voit jamais la conversation." },
  { q: "Faut-il installer une application ?", a: "Non. La conversation s'ouvre dans Yes ABMCY, directement dans le navigateur du téléphone. La première fois, on entre son adresse e-mail et le code reçu par e-mail ; ensuite le téléphone s'en souvient." },
  { q: "Combien coûte un tableau ?", a: "Le prix dépend de la taille et du nombre de tableaux. Écrivez-nous sur WhatsApp avec la photo : nous vous donnons le prix et le délai." },
  { q: "Mes photos vont-elles sur internet ?", a: "Non. L'aperçu se fait dans votre téléphone et rien n'est enregistré sur le site. Nous recevons vos photos seulement quand vous nous les envoyez sur WhatsApp." },
  { q: "Je n'arrive pas à mettre mes photos, je fais comment ?", a: "Commandez quand même. Envoyez vos photos sur WhatsApp et dites-nous qui va où (le roi, la dame, les pions) : nous plaçons les photos pour vous." },
  { q: "Qui peut lire la lettre du QR code ?", a: "Seulement les personnes qui ont l'objet ou son lien. L'adresse est tirée au hasard et Google ne la montre pas. Avec votre code secret, vous changez le texte, vous lisez les réponses, et vous mettez la page en pause si l'objet est perdu." },
]

const KINDS = [
  {
    name: "Le tableau d'amour",
    text: "Un tableau, un couple. On scanne le QR code et on s'écrit à deux, comme dans une lettre qui ne finit jamais.",
    bg: "#ffd3e0",
    art: (
      <>
        <path d="M150 182C64 124 40 88 40 58c0-26 20-44 44-44 26 0 42 16 66 40 24-24 40-40 66-40 24 0 44 18 44 44 0 30-24 66-110 124z" fill="#fff" opacity=".6" />
        <svg x="0" y="8" width="186" height="186" viewBox="0 0 200 200" overflow="visible"><PersoArt who="papa" /></svg>
        <svg x="114" y="12" width="186" height="186" viewBox="0 0 200 200" overflow="visible"><PersoArt who="maman" /></svg>
      </>
    ),
  },
  {
    name: "Un tableau pour chacun",
    text: "Deux tableaux, un chez chacun : les amoureux loin l'un de l'autre, une mère et son fils, deux sœurs. Les deux QR codes ouvrent la même conversation.",
    bg: "#bfe9fb",
    art: (
      <>
        <g transform="rotate(-6 82 88)">
          <rect x="22" y="40" width="120" height="96" rx="4" fill="#241812" />
          <svg x="31" y="49" width="102" height="78" viewBox="30 6 140 107" preserveAspectRatio="xMidYMin slice"><rect x="-50" width="300" height="220" fill="#ffd3e0" /><PersoArt who="maman" /></svg>
        </g>
        <g transform="rotate(6 218 88)">
          <rect x="158" y="40" width="120" height="96" rx="4" fill="#241812" />
          <svg x="167" y="49" width="102" height="78" viewBox="30 6 140 107" preserveAspectRatio="xMidYMin slice"><rect x="-50" width="300" height="220" fill="#ffdd00" /><PersoArt who="fils" /></svg>
        </g>
        <path d="M0 30C-26 12-34 0-34-12c0-10 8-18 18-18 8 0 12 5 16 10 4-5 8-10 16-10 10 0 18 8 18 18 0 12-8 24-34 42z" transform="translate(150 150) scale(.8)" fill="#d3062f" />
      </>
    ),
  },
  {
    name: "Le tableau d'union",
    text: "Pour un mariage ou toute une famille : jusqu'à 12 personnes s'écrivent sur le même tableau, les jours de fête comme les jours tristes.",
    bg: "#ffdd00",
    art: (
      <>
        <circle cx="150" cy="112" r="96" fill="#fff" opacity=".55" />
        <svg x="-6" y="8" width="186" height="186" viewBox="0 0 200 200" overflow="visible"><PersoArt who="papa" /></svg>
        <svg x="118" y="12" width="186" height="186" viewBox="0 0 200 200" overflow="visible"><PersoArt who="maman" /></svg>
        <svg x="97" y="100" width="106" height="106" viewBox="0 0 200 200" overflow="visible"><PersoArt who="fille" /></svg>
      </>
    ),
  },
]

const Mark = () => (
  <svg viewBox="0 0 2 2" aria-hidden="true"><path fill="#00a3e4" d="M0 0h1v1H0z" /><path fill="#e5007d" d="M1 0h1v1H1z" /><path fill="#ffdd00" d="M0 1h1v1H0z" /><path fill="#d3062f" d="M1 1h1v1H1z" /></svg>
)

export default function EmotionPage() {
  const demo = PRINT_DEMO.mots![0]
  return (
    <main className={`${styles.page} ${gabarito.className}`}>
      <header className={styles.bar}>
        <a href="#creer" className={styles.brand}><Mark />{EMOTION_NAME}</a>
        <a href="#ecrire" className={styles.wide}>S&apos;écrire</a>
        <a href="#questions" className={styles.wide}>Questions</a>
        <a href={ORDER_OTHER} target="_blank" rel="noopener noreferrer">WhatsApp</a>
      </header>

      <PrintShop font={gabarito.style.fontFamily} />

      <section className={`${styles.band} ${styles.motto}`}>
        <p>{MOTTO}</p>
        <p>Chaque objet est une émotion que vous laissez à la personne à côté de vous : la joie d&apos;un anniversaire, la fierté d&apos;un mariage, le manque de quelqu&apos;un qui est loin.</p>
      </section>

      <section id="ecrire" className={`${styles.band} ${styles.ecrire}`}>
        <h2 className={styles.h2}>Le tableau sur lequel on s&apos;écrit</h2>
        <p className={styles.lead}>Tout le monde connaît les tableaux avec un QR code. Avec {EMOTION_NAME}, le QR code ouvre une conversation privée : les personnes du tableau s&apos;y écrivent, aujourd&apos;hui et dans dix ans.</p>
        <ul className={styles.tips}>
          {KINDS.map((k) => (
            <li key={k.name}>
              <svg viewBox="0 0 300 200" aria-hidden="true"><rect width="300" height="200" fill={k.bg} />{k.art}</svg>
              <h3>{k.name}</h3>
              <p>{k.text}</p>
            </li>
          ))}
        </ul>
        <ol className={styles.steps}>
          <li><strong>Vous nous donnez les prénoms et les e-mails</strong>Ceux des personnes qui s&apos;écriront, rien de plus.</li>
          <li><strong>On scanne le QR code du tableau</strong>Votre mot s&apos;ouvre, puis la conversation dans Yes ABMCY, la messagerie d&apos;ABMCY.</li>
          <li><strong>Vous vous écrivez quand vous voulez</strong>Seules les personnes du tableau entrent. Les messages restent, comme des souvenirs.</li>
        </ol>
      </section>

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
            <p className={styles.price}>Le mug avec QR code : <b>{prix(mugqr.price!)} FCFA</b></p>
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
          <p>Cartes de visite, grandes quantités, un objet qui n&apos;est pas ici : écrivez-nous sur WhatsApp au <span className="whitespace-nowrap">{PRINT_WHATSAPP_LABEL}</span>. {MOTTO}</p>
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
