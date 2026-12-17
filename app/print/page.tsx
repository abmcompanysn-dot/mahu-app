import type { Metadata } from "next"
import Link from "next/link"
import { Bricolage_Grotesque } from "next/font/google"
import { letterFont } from "@/components/print/fonts"
import { PrintStudio } from "@/components/print/studio"
import { PRINT_DEMO, PRINT_WHATSAPP_LABEL, printWaLink } from "@/lib/print"
import styles from "@/components/print/showcase.module.css"

const bricolage = Bricolage_Grotesque({ subsets: ["latin", "latin-ext"] })

const title = "MAHU PRINT · Impression numérique personnalisée à Dakar"
const description =
  "Mugs, tableaux, cartes : écrivez une phrase, MAHU PRINT l'imprime à Dakar. Avec un QR code, l'objet ouvre votre lettre, et on peut vous répondre."

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, siteName: "MAHU PRINT", images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Mahu" }] },
}

const HEADLINE = "Un cadeau qui parle, et à qui on répond"

export default function PrintPage() {
  const demo = PRINT_DEMO.mots![0]
  return (
    <main className={`${styles.page} ${bricolage.className}`}>
      <div className={`${styles.wrap} ${styles.top}`}>
        <span>MAHU PRINT</span>
        <Link href="/">mahu.cards</Link>
      </div>

      <section className={`${styles.wrap} ${styles.hero}`}>
        <div>
          <h1 className={styles.h1} data-text={HEADLINE}>{HEADLINE}</h1>
          <p className={styles.lead}>
            MAHU PRINT fait l&apos;impression numérique personnalisée à Dakar. Écrivez votre phrase, nous l&apos;imprimons. Ajoutez un QR code :
            l&apos;objet ouvre votre lettre, que vous changez quand vous voulez.
          </p>
        </div>
        <PrintStudio />
      </section>

      <section className={styles.letter}>
        <div className={`${styles.wrap} ${styles.letterGrid}`}>
          <div>
            <h2 className={styles.h2}>Derrière le QR code, il y a votre histoire</h2>
            <ol className={styles.steps}>
              <li><span><strong>Vous écrivez</strong>Un petit mot, un souvenir ou une longue lettre, avec une photo si vous voulez.</span></li>
              <li><span><strong>La personne scanne</strong>Sa lettre s&apos;ouvre dans son téléphone, sans application et sans compte.</span></li>
              <li><span><strong>Elle vous répond</strong>Vous lisez sa réponse dans votre espace, avec votre code secret.</span></li>
            </ol>
            <Link href={`/m/${PRINT_DEMO.code}`} className={styles.demoLink}>Lire une lettre d&apos;exemple</Link>
          </div>
          <div className={`${styles.note} ${letterFont.className}`}>
            <h3>{demo.titre}</h3>
            {demo.texte.split("\n\n").map((p) => <p key={p}>{p}</p>)}
            <p className={styles.answer}>« {PRINT_DEMO.reponses[0].texte} »<small className="font-sans">Réponse de {PRINT_DEMO.reponses[0].nom}, lettre d&apos;exemple</small></p>
          </div>
        </div>
      </section>

      <section className={`${styles.wrap} ${styles.access}`}>
        <h2 className={styles.h2}>Vos mots restent entre vous</h2>
        <dl className={styles.rows}>
          <div><dt>Avec le QR code</dt><dd>On lit la lettre et on envoie une réponse. L&apos;adresse est tirée au hasard, elle ne se devine pas, et Google ne la montre pas.</dd></div>
          <div><dt>Avec votre code secret</dt><dd>Vous changez le texte, vous lisez les réponses et vous choisissez celles qui s&apos;affichent. Objet perdu ? Vous mettez la page en pause.</dd></div>
          <div><dt>Sans QR code</dt><dd>Votre phrase est seulement imprimée. Rien n&apos;est mis en ligne.</dd></div>
        </dl>
      </section>

      <section className={`${styles.wrap} ${styles.end}`}>
        <div>
          <h2 className={styles.h2}>Une idée de cadeau ?</h2>
          <p>Cartes de visite, autres objets, grandes quantités : nous imprimons tout ça aussi, demandez-nous. WhatsApp <span className="whitespace-nowrap">{PRINT_WHATSAPP_LABEL}</span></p>
        </div>
        <a className={styles.order} href={printWaLink("Bonjour MAHU PRINT, j'ai une idée de cadeau à imprimer : ")} target="_blank" rel="noopener noreferrer">Écrire sur WhatsApp</a>
      </section>
    </main>
  )
}
