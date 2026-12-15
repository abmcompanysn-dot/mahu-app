"use client"

import { ArrowDown, ArrowUp, Landmark, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FIELD_LABELS, PAYMENT_TYPES, type PaymentMethod, type PaymentType } from "@/lib/payments"

// Editeur des moyens de paiement (carte MAHU PAYME), partage entre le tableau
// de bord du client et la fiche client de l'admin. Controle : la liste vit
// chez le parent, qui l'enregistre dans Paiements_JSON.
export function PaymentsEditor({
  value,
  onChange,
  compact,
}: {
  value: PaymentMethod[]
  onChange: (list: PaymentMethod[]) => void
  compact?: boolean
}) {
  const set = (i: number, patch: Partial<PaymentMethod>) => onChange(value.map((p, j) => (j === i ? { ...p, ...patch } : p)))
  const move = (i: number, d: -1 | 1) => {
    const j = i + d
    if (j < 0 || j >= value.length) return
    const next = [...value]
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }

  return (
    <div className="space-y-3">
      {value.map((p, i) => {
        const t = PAYMENT_TYPES[p.type]
        return (
          <div key={i} className="rounded-xl border border-border/60 bg-muted/20 p-3 space-y-3">
            <div className="flex items-center gap-2">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-black"
                style={{ background: t.color, color: t.ink }}
              >
                {p.type === "banque" ? <Landmark className="h-4 w-4" /> : t.short}
              </span>
              <select
                value={p.type}
                onChange={(e) => set(i, { type: e.target.value as PaymentType })}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm font-medium"
              >
                {Object.entries(PAYMENT_TYPES).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
              <div className="ml-auto flex gap-1">
                <Button type="button" size="icon" variant="ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Monter">
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button type="button" size="icon" variant="ghost" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label="Descendre">
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button type="button" size="icon" variant="ghost" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Supprimer">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">{t.hint}</p>
            <div className={`grid gap-2 ${compact ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
              {(["titre", ...t.fields] as const).map((f) => (
                <label key={f} className="space-y-1 text-xs text-muted-foreground">
                  {FIELD_LABELS[f].label}
                  <Input
                    value={p[f] || ""}
                    placeholder={FIELD_LABELS[f].placeholder}
                    inputMode={f === "numero" ? "tel" : f === "lien" ? "url" : undefined}
                    onChange={(e) => set(i, { [f]: e.target.value })}
                  />
                </label>
              ))}
            </div>
          </div>
        )
      })}

      <div className="flex flex-wrap gap-2">
        {(Object.keys(PAYMENT_TYPES) as PaymentType[]).map((k) => (
          <Button key={k} type="button" size="sm" variant="outline" onClick={() => onChange([...value, { type: k }])}>
            <Plus className="mr-1 h-4 w-4" /> {PAYMENT_TYPES[k].label}
          </Button>
        ))}
      </div>
    </div>
  )
}
