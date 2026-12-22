import { letterFont } from "./fonts"
import styles from "./emotion.module.css"

// Ce que voit la personne qui scanne : le QR code du tableau, l'enveloppe qui
// s'ouvre, la lettre qui s'ecrit, puis la conversation. En CSS seulement
// (boucle de 16 s) ; sans animation, la conversation s'affiche directement.

const STEPS = [
  { t: "On scanne le QR code", d: "Avec l'appareil photo du téléphone, sans application." },
  { t: "L'enveloppe s'ouvre", d: "Avec la photo et le prénom de la personne." },
  { t: "La lettre s'écrit", d: "Votre mot, votre souvenir, aussi long que vous voulez." },
  { t: "On s'écrit, à deux ou à douze", d: "La conversation privée des personnes du tableau, sur Yes ABMCY." },
]

export function LetterDemo() {
  return (
    <div className={styles.demoGrid}>
      <ol className={styles.demoSteps}>
        {STEPS.map((s, i) => (
          <li key={s.t} className={styles[`hl${i + 1}`]}>
            <strong>{s.t}</strong>
            {s.d}
          </li>
        ))}
      </ol>

      <div className={styles.phone} role="img" aria-label="Animation : on scanne le QR code du tableau, une enveloppe s'ouvre, la lettre s'écrit, puis Fatou et Moussa s'écrivent dans leur conversation.">
        <div className={styles.notch} />
        <div className={styles.screen}>
          {/* 1. le scan */}
          <div className={`${styles.scene} ${styles.s1}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/emotion/tableau-couple.jpg" alt="" className={styles.camera} />
            <div className={styles.viewfinder}><i /><i /><i /><i /><span className={styles.scanline} /></div>
            <p className={styles.found}>call.mahu.cards/m/amour</p>
          </div>

          {/* 2. l'enveloppe */}
          <div className={`${styles.scene} ${styles.s2}`}>
            <div className={`${styles.envelope} ${letterFont.className}`}>
              <div className={styles.peek} />
              <div className={styles.envBody}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/emotion/couple.jpg" alt="" className={styles.stamp} />
                <p>Pour<b>Fatou</b></p>
              </div>
              <div className={styles.flap} />
            </div>
          </div>

          {/* 3. la lettre */}
          <div className={`${styles.scene} ${styles.s3}`}>
            <div className={`${styles.paper} ${letterFont.className}`}>
              <h4 className={styles.l1}>Le jour où tout a commencé</h4>
              <p className={styles.l2}>Tu te souviens de la Corniche,</p>
              <p className={styles.l3}>ce soir de juin ? Tu riais si fort…</p>
              <p className={styles.l4}>Scanne ce tableau et écris-moi.</p>
              <p className={`${styles.l5} ${styles.sig}`}>Moussa</p>
            </div>
          </div>

          {/* 4. la conversation */}
          <div className={`${styles.scene} ${styles.s4}`}>
            <div className={styles.chatHead}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/emotion/couple.jpg" alt="" />
              <p><b>💞 Fatou &amp; Moussa</b><small>Conversation privée · 2 personnes</small></p>
            </div>
            <div className={styles.bubbles}>
              <p className={`${styles.b1} ${styles.them}`}>J&apos;ai scanné le tableau ce matin 😍</p>
              <p className={`${styles.b2} ${styles.me}`}>Tu as lu jusqu&apos;au bout ?</p>
              <p className={`${styles.b3} ${styles.them}`}>Deux fois. Et j&apos;ai pleuré 🥹</p>
              <p className={`${styles.b4} ${styles.me}`}>Ce soir, thé sur la Corniche ? ❤️</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
