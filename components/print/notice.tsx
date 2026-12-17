import { letterFont } from "@/components/print/fonts"
import { DEFAULT_PRINT_COLOR } from "@/lib/print"
import styles from "./message.module.css"

/** Message simple, dans le style de la lettre (page absente, panne). */
export function PrintNotice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className={styles.page} style={{ "--c": DEFAULT_PRINT_COLOR } as React.CSSProperties}>
      <div className={styles.col}>
        <div className={styles.letter}>
          <h1 className={`${styles.title} ${letterFont.className}`}>{title}</h1>
          <div className={styles.note}>{children}</div>
        </div>
      </div>
    </main>
  )
}
