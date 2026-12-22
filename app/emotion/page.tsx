import type { Metadata, Viewport } from "next"
import Link from "next/link"
import { Gabarito } from "next/font/google"
import { letterFont } from "@/components/print/fonts"
import { LetterDemo } from "@/components/print/letter-demo"
import { OrderForm } from "@/components/print/order-form"
import { PrintShop } from "@/components/print/shop"
import { EMOTION_NAME, PRINT_DEMO, PRINT_ITEMS, PRINT_WHATSAPP_LABEL, prix, printWaLink } from "@/lib/print"
import styles from "@/components/print/shop.module.css"
import e from "@/components/print/emotion.module.css"

const gabarito = Gabarito({ subsets: ["latin", "latin-ext"] })

const { mug, mugqr, cartes, dames } = PRINT_ITEMS
const MOTTO = "Laissez-vous des émotions. Laissez-vous des souvenirs."
const title = `${EMOTION_NAME} · Tableaux QR pour vous écrire, mugs et jeux avec vos photos`
const description = `${MOTTO} Tableaux d'amour et d'union avec un QR code pour vous écrire, mug ${prix(mug.price!)} FCFA, jeu de cartes ${prix(cartes.price!)} FCFA, jeu de dames ${prix(dames.price!)} FCFA, ludo avec vos photos. Imprimé à Dakar, commande en ligne.`
const OG = "/emotion/og.jpg"

export const metadata: Metadata = {
  title,
  description,
  authors: [{ name: EMOTION_NAME }],
  keywords: "tableau personnalisé QR code Dakar, tableau d'amour, cadeau couple, cadeau mariage, mug personnalisé Dakar, jeu de cartes personnalisé, jeu de dames personnalisé, ludo personnalisé, cadeau photo famille",
  icons: { icon: [{ url: "/print/icon.svg", type: "image/svg+xml" }], apple: [{ url: "/print/icon-180.png", sizes: "180x180" }] },
  appleWebApp: { capable: false, title: EMOTION_NAME },
  openGraph: { title, description, siteName: EMOTION_NAME, images: [{ url: OG, width: 1200, height: 630, alt: "Un couple tient son tableau d'amour MAHU Émotion+ avec leurs photos et un QR code" }] },
  twitter: { card: "summary_large_image", title, description, images: [OG] },
}
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" }

const ORDER_OTHER = printWaLink(`Bonjour ${EMOTION_NAME}, je voudrais faire imprimer : `)

// Photos de la bande des emotions, et leur legende.
const FEELINGS = [
  { src: "joie", text: "La joie d'un anniversaire", r: -2 },
  { src: "surprise", text: "La surprise en ouvrant le cadeau", r: 2 },
  { src: "saut", text: "Le jour où elle a dit oui", r: -1 },
  { src: "appel", text: "Le mot qu'on crie de loin", r: 2 },
  { src: "complices", text: "Les fous rires entre sœurs", r: -2 },
  { src: "fierte", text: "« Appelle-moi quand tu le vois ! »", r: 1 },
  { src: "waouh", text: "Waouh… c'est nous, là ?", r: -1 },
  { src: "musique", text: "La chanson de votre mariage", r: 2 },
  { src: "bravo", text: "La fierté d'un diplôme", r: -2 },
]

const KINDS = [
  {
    name: "Le tableau d'amour",
    text: "Un tableau, un couple. On scanne le QR code et on s'écrit à deux, comme dans une lettre qui ne finit jamais.",
    img: "/emotion/tableau-couple.jpg",
    alt: "Un couple tient son tableau d'amour avec leurs deux photos et un QR code",
    tag: "Pour deux",
  },
  {
    name: "Un tableau pour chacun",
    text: "Deux tableaux, un chez chacun : les amoureux loin l'un de l'autre, une mère et son fils, deux sœurs. Les deux QR codes ouvrent la même conversation.",
    img: "/emotion/tableau-anniversaire.jpg",
    alt: "Une jeune femme tient son tableau d'anniversaire avec sa photo et un QR code",
    tag: "Un chez chacun",
    pos: "50% 62%",
  },
  {
    name: "Le tableau d'union",
    text: "Pour un mariage ou toute une famille : jusqu'à 12 personnes s'écrivent sur le même tableau, les jours de fête comme les jours tristes.",
    img: "/emotion/tableau-famille.jpg",
    alt: "Une famille tient son tableau d'union avec les photos de chacun et un QR code",
    tag: "Jusqu'à 12",
  },
]

const GAMES = [
  { name: "Le jeu de dames", text: "Chaque pion porte un visage : les bleus contre les roses, papa contre les enfants.", img: "/emotion/jeu-dames.jpg", alt: "Un jeu de dames dont les pions portent des photos de visages", price: `${prix(dames.price!)} FCFA` },
  { name: "Le ludo", text: "Quatre camps, quatre couleurs, et une photo différente sur chaque pion si vous voulez.", img: "/emotion/jeu-ludo.jpg", alt: "Un plateau de ludo dont les pions portent des photos", price: "Sur devis" },
  { name: "Le jeu de cartes", text: "Le roi, la dame, le valet et le joker ont vos visages. Avec un QR code au dos, si vous voulez.", img: "/emotion/jeu-cartes.jpg", alt: "Quatre cartes à jouer avec les visages de la famille", price: `${prix(cartes.price!)} FCFA` },
]

const QUESTIONS = [
  { q: "Comment je commande ?", a: "Avec le formulaire « Commander » en bas de la page, ou depuis la boutique avec vos photos. Vous recevez un numéro de commande ; nous vous appelons pour confirmer le prix, le délai et la livraison, puis vous envoyez vos photos sur WhatsApp avec ce numéro." },
  { q: "Le QR code des photos marche vraiment ?", a: "Oui. Scannez le QR code d'un des tableaux en photo sur cette page : il ouvre la lettre d'exemple de Fatou et Moussa, comme le fera le vôtre." },
  { q: "Qui peut lire nos messages du tableau ?", a: "Seulement les personnes du tableau. Chacune entre dans la conversation avec l'adresse e-mail que vous nous avez donnée. Quelqu'un d'autre peut scanner le QR code : il lit votre mot, mais il ne voit jamais la conversation." },
  { q: "Faut-il installer une application ?", a: "Non. La lettre et la conversation s'ouvrent dans le navigateur du téléphone. Pour la conversation (Yes ABMCY), on entre la première fois son adresse e-mail et le code reçu ; ensuite le téléphone s'en souvient." },
  { q: "Combien coûte un tableau ?", a: "Le prix dépend de la taille et du nombre de tableaux. Commandez en ligne ou écrivez-nous sur WhatsApp : nous vous donnons le prix et le délai." },
  { q: "Mes photos vont-elles sur internet ?", a: "Non. L'aperçu se fait dans votre téléphone et rien n'est enregistré sur le site. Nous recevons vos photos seulement quand vous nous les envoyez sur WhatsApp." },
  { q: "Qui peut lire la lettre du QR code ?", a: "Seulement les personnes qui ont l'objet ou son lien. L'adresse est tirée au hasard et Google ne la montre pas. Avec votre code secret, vous changez le texte, vous lisez les réponses, et vous mettez la page en pause si l'objet est perdu." },
]

const Mark = () => (
  <svg viewBox="0 0 2 2" aria-hidden="true"><path fill="#00a3e4" d="M0 0h1v1H0z" /><path fill="#e5007d" d="M1 0h1v1H1z" /><path fill="#ffdd00" d="M0 1h1v1H0z" /><path fill="#d3062f" d="M1 1h1v1H1z" /></svg>
)

/* eslint-disable @next/next/no-img-element */
export default function EmotionPage() {
  const demo = PRINT_DEMO.mots![0]
  return (
    <main className={`${styles.page} ${gabarito.className}`}>
      <header className={styles.bar}>
        <a href="#accueil" className={styles.brand}><Mark />{EMOTION_NAME}</a>
        <a href="#ecrire" className={styles.wide}>Tableaux</a>
        <a href="#jeux" className={styles.wide}>Jeux</a>
        <a href="#questions" className={styles.wide}>Questions</a>
        <a href="#commander">Commander</a>
      </header>

      <section id="accueil" className={e.hero}>
        <div>
          <p className={e.kicker}>La startup des émotions · Dakar</p>
          <h1>Laissez-vous des <em>émotions</em>. Laissez-vous des <em>souvenirs</em>.</h1>
          <p className={e.heroLead}>
            Des tableaux avec un QR code pour vous écrire, des mugs qui cachent une lettre, des jeux de cartes, de dames et de ludo avec les visages de ceux que vous aimez.
          </p>
          <div className={e.ctas}>
            <a className={e.cta} href="#creer">Créer mon cadeau</a>
            <a className={e.ghost} href="#conversation">Voir comment ça marche</a>
          </div>
          <ul className={e.proofs}>
            <li>Imprimé à Dakar</li>
            <li>Un vrai QR code</li>
            <li>Sans application</li>
            <li>Commande en ligne</li>
          </ul>
        </div>
        <div className={e.heroArt}>
          <figure className={`${e.shot} ${e.shotMain}`}>
            <img src="/emotion/tableau-couple.jpg" alt="Fatou et Moussa tiennent leur tableau d'amour : leurs photos, leurs prénoms et un QR code" width="1470" height="986" fetchPriority="high" />
          </figure>
          <figure className={`${e.shot} ${e.shotMug}`}>
            <img src="/emotion/mug-photo.jpg" alt="Un mug avec la photo d'un couple et leurs prénoms" width="900" height="1125" />
          </figure>
          <p className={e.scanMe}>Scannez le QR code<small>Il marche, essayez !</small></p>
          <div className={`${e.sticker} ${e.st1}`}><img src="/emotion/perso/maman.jpg" alt="" /><span>Joie</span></div>
          <div className={`${e.sticker} ${e.st2}`}><img src="/emotion/perso/fille.jpg" alt="" /><span>Surprise</span></div>
          <div className={`${e.sticker} ${e.st3}`}><img src="/emotion/perso/papa.jpg" alt="" /><span>Fierté</span></div>
        </div>
      </section>

      <section className={e.feel} aria-labelledby="emotions">
        <h2 id="emotions" className={styles.h2}>Chaque objet garde une émotion</h2>
        <p>La joie d&apos;un anniversaire, la fierté d&apos;un mariage, le manque de quelqu&apos;un qui est loin. Vous l&apos;offrez aujourd&apos;hui, elle est encore là dans dix ans.</p>
        <div className={e.marquee}>
          <div className={e.track}>
            {[0, 1].map((copy) =>
              FEELINGS.map((f) => (
                <figure key={`${copy}-${f.src}`} style={{ "--r": `${f.r}deg` } as React.CSSProperties} aria-hidden={copy === 1 || undefined}>
                  <img src={`/emotion/emotions/${f.src}.jpg`} alt="" width="600" height="800" loading="lazy" />
                  <figcaption>{f.text}</figcaption>
                </figure>
              )),
            )}
          </div>
        </div>
      </section>

      <PrintShop font={gabarito.style.fontFamily} />

      <section id="ecrire" className={`${styles.band} ${styles.ecrire}`}>
        <h2 className={styles.h2}>Le tableau sur lequel on s&apos;écrit</h2>
        <p className={styles.lead}>Votre photo, vos prénoms et un QR code. On le scanne : votre lettre s&apos;ouvre, puis une conversation privée où les personnes du tableau s&apos;écrivent, aujourd&apos;hui et dans dix ans.</p>
        <ul className={e.kinds}>
          {KINDS.map((k) => (
            <li key={k.name}>
              <figure>
                <img src={k.img} alt={k.alt} loading="lazy" style={k.pos ? { objectPosition: k.pos } : undefined} />
                <span className={e.tag}>{k.tag}</span>
              </figure>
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
        <div className={e.tryIt}>
          <p>Les QR codes des photos marchent : scannez-en un avec votre téléphone, ou ouvrez le tableau d&apos;exemple ici.</p>
          <Link className={e.cta} href="/m/amour">Ouvrir le tableau de Fatou &amp; Moussa</Link>
        </div>
      </section>

      <section id="conversation" className={e.conv}>
        <p className={e.kicker}>En direct</p>
        <h2 className={styles.h2}>Ce que voit la personne qui scanne</h2>
        <p className={e.lead}>Pas d&apos;application, pas de compte pour lire : l&apos;appareil photo suffit. La conversation reste privée, seulement pour les personnes du tableau.</p>
        <LetterDemo />
      </section>

      <section id="jeux" className={`${styles.band} ${e.games}`}>
        <h2 className={styles.h2}>Jouez avec les visages de ceux que vous aimez</h2>
        <p className={e.lead}>Les soirées de jeux deviennent des souvenirs : chaque carte, chaque pion porte une photo de la famille ou des amis.</p>
        <ul className={e.gameGrid}>
          {GAMES.map((g) => (
            <li key={g.name} className={e.game}>
              <img src={g.img} alt={g.alt} width="1600" height="1067" loading="lazy" />
              <div>
                <h3>{g.name}</h3>
                <p>{g.text}</p>
                <b>{g.price}</b>
              </div>
            </li>
          ))}
        </ul>
        <div className={e.life}>
          <figure>
            <img src="/emotion/jeu-bibliotheque.jpg" alt="Deux personnes jouent une partie autour d'une table" width="736" height="1104" loading="lazy" />
            <figcaption>Les parties du dimanche</figcaption>
          </figure>
          <figure>
            <img src="/emotion/jeu-pique-nique.jpg" alt="Des amis rient autour d'un plateau de jeu pendant un pique-nique" width="736" height="910" loading="lazy" />
            <figcaption>Les pique-niques entre amis</figcaption>
          </figure>
        </div>
        <div className={e.ctas}><a className={e.cta} href="#creer">Mettre nos visages sur un jeu</a></div>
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
          <div className={e.mugStack}>
            <img src="/emotion/mug-photo.jpg" alt="Un mug avec la photo d'un couple, tenu par une main" width="900" height="1125" loading="lazy" />
            <div className={`${styles.paper} ${letterFont.className}`}>
              <h3>{demo.titre}</h3>
              <p>{demo.texte.split("\n\n")[0]}</p>
              <p className={styles.reply}>« {PRINT_DEMO.reponses[0].texte} »<small>Réponse de {PRINT_DEMO.reponses[0].nom}</small></p>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.band}>
        <h2 className={styles.h2}>Choisissez bien vos photos</h2>
        <ul className={styles.tips}>
          <li>
            <img className={e.tipImg} src="/emotion/perso/maman.jpg" alt="" loading="lazy" />
            <h3>Le visage de près</h3>
            <p>Une personne par photo, de face. Sur une carte ou un pion, un visage lointain ne se voit plus.</p>
          </li>
          <li>
            <img className={e.tipImg} src="/emotion/emotions/joie.jpg" alt="" loading="lazy" style={{ objectPosition: "50% 30%" }} />
            <h3>En plein jour</h3>
            <p>La lumière du jour donne de belles couleurs. Évitez les filtres et les photos prises la nuit.</p>
          </li>
          <li>
            <img className={e.tipImg} src="/emotion/emotions/complices.jpg" alt="" loading="lazy" style={{ objectPosition: "50% 40%" }} />
            <h3>En qualité HD</h3>
            <p>Dans WhatsApp, touchez « HD » avant d&apos;envoyer, ou envoyez la photo comme document.</p>
          </li>
        </ul>
      </section>

      <section id="commander" className={`${styles.band} ${e.orderBand}`}>
        <div className={e.orderGrid}>
          <div className={e.orderIntro}>
            <p className={e.kicker}>Commande en ligne</p>
            <h2 className={styles.h2}>Commandez en deux minutes</h2>
            <p className={e.lead}>Choisissez vos objets, laissez votre nom et votre numéro WhatsApp. C&apos;est tout.</p>
            <ol className={e.orderSteps}>
              <li>Vous recevez votre numéro de commande</li>
              <li>Nous vous appelons pour confirmer le prix et le délai</li>
              <li>Vous envoyez vos photos sur WhatsApp</li>
              <li>Nous imprimons à Dakar et nous livrons</li>
            </ol>
          </div>
          <OrderForm />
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
