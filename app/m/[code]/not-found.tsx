import { PrintNotice } from "@/components/print/notice"

export default function PrintNotFound() {
  return (
    <PrintNotice title="Cette lettre n'est pas disponible">
      <p>Elle est peut-être en pause, ou l&apos;adresse est incomplète. Scannez à nouveau le QR code, ou demandez à la personne qui vous a offert le cadeau.</p>
    </PrintNotice>
  )
}
