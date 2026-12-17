"use client"

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react"
import { PRINT_LIMITS, type PrintMot } from "@/lib/print"

interface Props {
  value: PrintMot[]
  onChange: (mots: PrintMot[]) => void
  classes: { input: string; textarea: string; icon: string; add: string; item: string }
}

/** Liste des mots et histoires d'un gadget (admin et espace du proprietaire). */
export function MotsEditor({ value, onChange, classes }: Props) {
  const set = (i: number, patch: Partial<PrintMot>) => onChange(value.map((m, j) => (j === i ? { ...m, ...patch } : m)))
  const move = (i: number, by: number) => {
    const next = [...value]
    const [mot] = next.splice(i, 1)
    next.splice(i + by, 0, mot)
    onChange(next)
  }

  return (
    <div className="space-y-4">
      {value.map((mot, i) => (
        <fieldset key={i} className={classes.item}>
          <div className="flex items-center gap-1">
            <p className="flex-1 font-semibold">Passage {i + 1}</p>
            <button type="button" className={classes.icon} disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Monter le passage ${i + 1}`}>
              <ArrowUp className="h-4 w-4" />
            </button>
            <button type="button" className={classes.icon} disabled={i === value.length - 1} onClick={() => move(i, 1)} aria-label={`Descendre le passage ${i + 1}`}>
              <ArrowDown className="h-4 w-4" />
            </button>
            <button type="button" className={classes.icon} onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={`Supprimer le passage ${i + 1}`}>
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
          <label className="mt-1 block text-sm font-medium">
            Titre (facultatif)
            <input className={classes.input} value={mot.titre} maxLength={PRINT_LIMITS.titre} onChange={(e) => set(i, { titre: e.target.value })} />
          </label>
          <label className="mt-3 block text-sm font-medium">
            Texte
            <textarea className={classes.textarea} rows={6} value={mot.texte} maxLength={PRINT_LIMITS.texte} onChange={(e) => set(i, { texte: e.target.value })} />
          </label>
          {mot.texte.length > PRINT_LIMITS.texte - 300 && (
            <p className="mt-1 text-xs opacity-70">{mot.texte.length} / {PRINT_LIMITS.texte} caractères. Pour une histoire plus longue, ajoutez un passage.</p>
          )}
        </fieldset>
      ))}
      {value.length < PRINT_LIMITS.mots && (
        <button type="button" className={classes.add} onClick={() => onChange([...value, { titre: "", texte: "" }])}>
          <Plus className="h-4 w-4" /> Ajouter un passage
        </button>
      )}
    </div>
  )
}
