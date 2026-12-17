"use client"

import { PrintNotice } from "@/components/print/notice"
import styles from "@/components/print/message.module.css"

export default function PrintErrorPage() {
  return (
    <PrintNotice title="La lettre n'a pas pu s'ouvrir">
      <p>Le service ne répond pas pour le moment. Votre message est toujours là : réessayez dans un instant.</p>
      <button type="button" className={`${styles.button} mt-6`} onClick={() => window.location.reload()}>Réessayer</button>
    </PrintNotice>
  )
}
