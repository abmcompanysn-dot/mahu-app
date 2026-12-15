// Carte MAHU PAYME : moyens de paiement d'un profil (Paiements_JSON), affiches
// sur /pay/<adresse>. L'argent va directement chez le client (son Wave, son
// Orange Money, sa banque) : MAHU affiche seulement les informations.
// Le serveur valide la meme forme (backend/internal/handlers/payments.go).

export type PaymentType = "wave" | "orange_money" | "mixx" | "banque" | "lien" | "autre"

export interface PaymentMethod {
  type: PaymentType
  titre?: string
  numero?: string
  lien?: string
  code?: string
  titulaire?: string
  banque?: string
  compte?: string
  swift?: string
  note?: string
}

type Field = keyof Omit<PaymentMethod, "type">

export const PAYMENT_TYPES: Record<
  PaymentType,
  { label: string; short: string; color: string; ink: string; fields: Field[]; hint: string }
> = {
  wave: {
    label: "Wave", short: "W", color: "#1DC8F2", ink: "#04243a",
    fields: ["numero", "lien", "titulaire", "note"],
    hint: "Lien de paiement Wave (celui du QR code, https://pay.wave.com/...) et/ou numero Wave",
  },
  orange_money: {
    label: "Orange Money", short: "OM", color: "#FF7900", ink: "#1a0d00",
    fields: ["numero", "code", "titulaire", "note"],
    hint: "Numero Orange Money et, si besoin, le code a composer (ex. #144#...)",
  },
  mixx: {
    label: "Mixx by Yas", short: "Mx", color: "#FFD200", ink: "#1d1a00",
    fields: ["numero", "code", "titulaire", "note"],
    hint: "Numero Mixx (ex-Free Money) et code a composer si besoin",
  },
  banque: {
    label: "Virement bancaire", short: "€", color: "#3B5BDB", ink: "#ffffff",
    fields: ["banque", "titulaire", "compte", "swift", "note"],
    hint: "Banque, titulaire du compte, RIB ou IBAN",
  },
  lien: {
    label: "Lien de paiement", short: "↗", color: "#12B886", ink: "#ffffff",
    fields: ["lien", "note"],
    hint: "Lien de paiement en ligne (PayDunya, PayPal, Stripe...)",
  },
  autre: {
    label: "Autre", short: "+", color: "#868E96", ink: "#ffffff",
    fields: ["numero", "code", "lien", "titulaire", "compte", "note"],
    hint: "Tout autre moyen : donnez-lui un titre",
  },
}

export const FIELD_LABELS: Record<Field, { label: string; placeholder: string }> = {
  titre: { label: "Titre (optionnel)", placeholder: "ex. Projet domicile, Boutique..." },
  numero: { label: "Numero", placeholder: "+221 77 123 45 67" },
  lien: { label: "Lien de paiement", placeholder: "https://pay.wave.com/m/..." },
  code: { label: "Code a composer", placeholder: "#144#..." },
  titulaire: { label: "Au nom de", placeholder: "Nom du compte" },
  banque: { label: "Banque", placeholder: "ex. Ecobank, CBAO..." },
  compte: { label: "RIB / IBAN", placeholder: "SN094 01004 ..." },
  swift: { label: "Code SWIFT / BIC", placeholder: "ECOCSNDA" },
  note: { label: "Precision (optionnel)", placeholder: "ex. Indiquez votre nom en motif" },
}

export function parsePayments(json?: string): PaymentMethod[] {
  try {
    const list = JSON.parse(json || "[]")
    if (!Array.isArray(list)) return []
    return list.filter((p) => p && typeof p === "object" && p.type in PAYMENT_TYPES) as PaymentMethod[]
  } catch {
    return []
  }
}

// Retire les champs vides et les lignes sans rien a payer (comme le serveur).
export function cleanPayments(list: PaymentMethod[]): PaymentMethod[] {
  return list
    .map((p) => {
      const out: PaymentMethod = { type: p.type }
      for (const [k, v] of Object.entries(p)) {
        if (k !== "type" && typeof v === "string" && v.trim()) (out as unknown as Record<string, string>)[k] = v.trim()
      }
      return out
    })
    .filter((p) => p.numero || p.lien || p.code || p.compte)
}

// Un code USSD se compose via tel: avec # encode (%23), sinon le telephone coupe au #.
export function dialHref(code: string) {
  return "tel:" + code.replace(/\s+/g, "").replace(/#/g, "%23")
}

// Code a composer qui contient des mots a remplacer (MONTANT, CODE...) : on ne
// peut pas le lancer tel quel, on l'affiche seulement.
export function dialable(code: string) {
  return /^[0-9*#+]+$/.test(code.replace(/\s+/g, ""))
}

export function paymentTitle(p: PaymentMethod) {
  return p.titre || PAYMENT_TYPES[p.type]?.label || "Paiement"
}
