import Link from "next/link"
import { ReplyForm } from "@/components/print/reply-form"
import { letterFont } from "@/components/print/fonts"
import { EMOTION_NAME, printColor, printDate, printDemo, yesBoardUrl, type PrintPage } from "@/lib/print"
import { optimizedImage } from "@/lib/image"
import styles from "./message.module.css"

const paragraphs = (texte: string) => texte.split(/\n{2,}/).filter((p) => p.trim())

// Page d'un objet MAHU Emotion+ : l'enveloppe, la lettre, la conversation Yes
// ABMCY du tableau s'il en a une, puis la carte-reponse.
// Tous les textes viennent des clients : affiches comme du texte, jamais du HTML.

/** « Fatou », « Fatou et Moussa », « Fatou, Awa et Moussa ». */
const together = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} et ${names[names.length - 1]}`)

export function MessageView({ page }: { page: PrintPage }) {
  const demo = !!printDemo(page.code)
  const mots = page.mots || []
  const initial = (page.pour || page.titre || "M").trim().charAt(0).toUpperCase()

  return (
    <main className={styles.page} style={{ "--c": printColor(page.couleurTheme) } as React.CSSProperties}>
      <div className={styles.col}>
        <header className={`${styles.envelope} ${letterFont.className}`}>
          <div className={styles.stamps}>
            <div className={styles.stampShadow}>
              <div className={styles.stamp}>
                {page.urlPhoto ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={optimizedImage(page.urlPhoto, 600)} alt={page.pour ? `Photo de ${page.pour}` : ""} referrerPolicy="no-referrer" />
                ) : (
                  <div className={styles.monogram} aria-hidden="true">{initial}</div>
                )}
              </div>
            </div>
            <Postmark />
          </div>
          <div className={styles.address}>
            <p className={styles.to}>{page.pour ? "Pour" : "Une lettre pour vous"}</p>
            <p className={styles.name}>{page.pour || page.titre || "Ouvrez-la"}</p>
            <a href="#lettre" className={`${styles.button} font-sans`}>Lire la lettre</a>
          </div>
        </header>

        <article id="lettre" className={`${styles.letter} ${letterFont.className}`}>
          <h1 className={styles.title}>{page.titre || (page.pour ? `Pour ${page.pour}` : "Un mot pour vous")}</h1>
          {mots.length === 0 && <p className={styles.note}>Le message n&apos;est pas encore écrit. Revenez bientôt.</p>}
          {mots.map((mot, i) => (
            <section key={mot.id || i} className={styles.mot}>
              {mot.titre && <h2 className={styles.motTitle}>{mot.titre}</h2>}
              <div className={`${styles.text} ${i === 0 && mot.texte.length > 180 ? styles.lead : ""}`}>
                {paragraphs(mot.texte).map((p, j) => <p key={j}>{p}</p>)}
              </div>
            </section>
          ))}
          {page.de && (
            <p className={styles.sign}>
              <span>De la part de</span>
              {page.de}
            </p>
          )}
        </article>

        {page.conversation && (
          <section className={styles.chat} aria-labelledby="conversation">
            <p className={styles.kicker}>Votre conversation</p>
            <h2 id="conversation" className={`${styles.h2} ${letterFont.className}`}>
              {page.personnes?.length ? `${together(page.personnes)}, écrivez-vous ici` : "Écrivez-vous ici"}
            </h2>
            <p className={styles.note}>
              Ce tableau ouvre une conversation privée dans Yes ABMCY, la messagerie d&apos;ABMCY. Seules les personnes du tableau y entrent :
              connectez-vous avec l&apos;adresse e-mail que vous avez donnée à MAHU. Pas d&apos;application à installer.
            </p>
            {demo ? (
              <Link className={`${styles.button} mt-5 font-sans`} href="/emotion#conversation">Voir la conversation d&apos;exemple</Link>
            ) : (
              <a className={`${styles.button} mt-5 font-sans`} href={yesBoardUrl(page.code)} rel="noopener">Ouvrir la conversation</a>
            )}
          </section>
        )}

        {page.reponsesOuvertes && <ReplyForm code={page.code} to={page.de} demo={demo} />}

        {page.reponses.length > 0 && (
          <section className={styles.replies}>
            <h2 className={`${styles.h2} ${letterFont.className}`}>Réponses affichées ici</h2>
            <div className="mt-4">
              {page.reponses.map((r, i) => (
                <article key={i} className={styles.reply}>
                  <p className={letterFont.className}>{r.texte}</p>
                  <footer>{[r.nom, printDate(r.createdAt)].filter(Boolean).join(", ")}</footer>
                </article>
              ))}
            </div>
          </section>
        )}

        <footer className={styles.foot}>
          <Link href="/emotion">Offrir un cadeau {EMOTION_NAME}</Link>
          {!demo && <Link href={`/m/${page.code}/modifier`} prefetch={false}>C&apos;est moi qui offre ce cadeau</Link>}
        </footer>
      </div>
    </main>
  )
}

function Postmark() {
  return (
    <svg viewBox="0 0 200 110" className={styles.postmark} fill="none" stroke="currentColor" aria-hidden="true">
      <defs>
        <path id="cachet" d="M55 92.5a37.5 37.5 0 1 1 .1 0" />
      </defs>
      <circle cx="55" cy="55" r="52" strokeWidth="2.4" />
      <circle cx="55" cy="55" r="32" strokeWidth="1.6" />
      <text fontSize="13" fontWeight="600" fill="currentColor" stroke="none" fontFamily="var(--font-inter), sans-serif">
        <textPath href="#cachet" textLength="234" lengthAdjust="spacing">MAHU ÉMOTION+ · DAKAR · </textPath>
      </text>
      <path d="M55 72C44 63 37 57 37 49c0-6 4-9 9-9 4 0 7 2 9 6 2-4 5-6 9-6 5 0 9 3 9 9 0 8-7 14-18 23Z" fill="currentColor" stroke="none" />
      {[30, 42, 54, 66, 78].map((y) => (
        <path key={y} d={`M${y === 30 || y === 78 ? 103 : 109} ${y}q11 -7 22 0t22 0t22 0t22 0`} strokeWidth="2.2" />
      ))}
    </svg>
  )
}
