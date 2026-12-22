"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Check, Copy, Download, ExternalLink, Gift, ImagePlus, KeyRound, Link2, Link2Off, Loader2, MessageCircle, Plus, Save, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { MotsEditor } from "@/components/print/mots-editor"
import { useAdminAuth } from "@/contexts/admin-auth-context"
import { adminApi, type PrintGadget, type PrintMembre } from "@/lib/admin-api"
import { uploadToCloudinary } from "@/lib/cloudinary"
import { DEFAULT_PRINT_COLOR, EMOTION_NAME, PRINT_TYPES, printColor, printDate, printUrl, yesBoardUrl, type PrintMot, type PrintReply, type PrintType } from "@/lib/print"
import { DEFAULT_STYLE, buildQrSvg, downloadBlob, svgToPng, verifyQr } from "@/lib/qr-studio"

type Draft = Pick<PrintGadget, "type" | "avecQr" | "statut" | "clientNom" | "clientContact" | "noteAtelier" | "quantite" | "impression" | "pour" | "de" | "titre" | "urlPhoto" | "couleurTheme" | "reponsesOuvertes" | "emailAvis"> & { mots: PrintMot[] }

const IMPRESSIONS: { value: PrintGadget["impression"]; label: string }[] = [
  { value: "a_faire", label: "À faire" },
  { value: "en_cours", label: "En cours" },
  { value: "imprime", label: "Imprimé" },
  { value: "livre", label: "Livré" },
]

const STATUTS: { value: PrintGadget["statut"]; label: string }[] = [
  { value: "actif", label: "En ligne" },
  { value: "pause", label: "En pause" },
  { value: "bloque", label: "Bloquée par MAHU" },
]

// Les autres impressions MAHU ont deja leur page : MAHU Emotion+ y mene.
const AUTRES = [
  { href: "/admin/cards", label: "Cartes & revendeurs" },
  { href: "/admin/cartes-etudiants", label: "Cartes étudiants" },
  { href: "/admin/cartes-bu-bees", label: "Générateur Bu Bees" },
  { href: "/admin/qr-studio", label: "Studio QR" },
]

const typeLabel = (t: PrintType) => PRINT_TYPES.find((x) => x.value === t)?.label || t
const MAX_MEMBRES = 12
const membresOf = (g: PrintGadget | null): PrintMembre[] => (g?.membres?.length ? g.membres.map((m) => ({ ...m })) : [{ nom: "", email: "" }, { nom: "", email: "" }])

const emptyDraft = (): Draft => ({
  type: "tableau-amour", avecQr: true, statut: "actif", clientNom: "", clientContact: "", noteAtelier: "", quantite: 1, impression: "a_faire",
  pour: "", de: "", titre: "", urlPhoto: "", couleurTheme: DEFAULT_PRINT_COLOR, reponsesOuvertes: true, emailAvis: "", mots: [{ titre: "", texte: "" }],
})

const toDraft = (g: PrintGadget): Draft => ({
  type: g.type, avecQr: g.avecQr, statut: g.statut, clientNom: g.clientNom, clientContact: g.clientContact, noteAtelier: g.noteAtelier,
  quantite: g.quantite, impression: g.impression, pour: g.pour, de: g.de, titre: g.titre, urlPhoto: g.urlPhoto,
  couleurTheme: printColor(g.couleurTheme), reponsesOuvertes: g.reponsesOuvertes, emailAvis: g.emailAvis,
  mots: g.mots?.length ? g.mots.map(({ titre, texte }) => ({ titre, texte })) : [{ titre: "", texte: "" }],
})

const SELECT = "mt-1 block h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
const LABEL = "block text-xs text-muted-foreground"
const MOTS_CLASSES = {
  input: "mt-1 block h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm font-normal",
  textarea: "mt-1 block w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm font-normal leading-relaxed",
  icon: "grid h-9 w-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:text-foreground disabled:opacity-30",
  add: "inline-flex h-9 items-center gap-2 rounded-md border border-input px-3 text-sm",
  item: "rounded-lg border border-border/60 p-3",
}

// MAHU Emotion+ : tout ce qui s'imprime avec une histoire (tableau, mug, jeux...).
// Avec QR code, l'objet ouvre /m/<code>, modifiable a tout moment ; un tableau
// peut en plus ouvrir une conversation privee Yes ABMCY entre ses personnes.
export default function AdminPrintPage() {
  const { token } = useAdminAuth()
  const [gadgets, setGadgets] = useState<PrintGadget[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<PrintGadget["impression"] | "tous">("tous")
  const [editing, setEditing] = useState<PrintGadget | "new" | null>(null)
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [secret, setSecret] = useState("")
  const [replies, setReplies] = useState<PrintReply[]>([])
  const [qrOk, setQrOk] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [copied, setCopied] = useState("")
  const [membres, setMembres] = useState<PrintMembre[]>(() => membresOf(null))
  const [avec, setAvec] = useState("")

  const current = editing && editing !== "new" ? editing : null
  const link = current ? printUrl(current.code) : ""
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))
  const fail = (err: unknown) => setMessage({ ok: false, text: err instanceof Error ? err.message : "Erreur" })

  const load = useCallback(async () => {
    if (!token) return
    try {
      const res = await adminApi.listPrintGadgets(token)
      setGadgets(res.gadgets || [])
    } catch (err) {
      fail(err)
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    load()
  }, [load])

  // QR noir sur blanc, coins carres : le plus facile a lire une fois imprime.
  const qrSvg = useMemo(() => (link && draft.avecQr ? buildQrSvg(link, { ...DEFAULT_STYLE, fg: "#000000" }) : ""), [link, draft.avecQr])
  useEffect(() => {
    if (!qrSvg) return
    let alive = true
    verifyQr(qrSvg, link).then((ok) => alive && setQrOk(ok))
    return () => {
      alive = false
    }
  }, [qrSvg, link])

  const open = async (g: PrintGadget | "new") => {
    setMessage(null)
    setSecret("")
    setReplies([])
    setQrOk(null)
    setEditing(g)
    setDraft(g === "new" ? emptyDraft() : toDraft(g))
    setMembres(membresOf(g === "new" ? null : g))
    setAvec(g === "new" ? "" : g.yesRelie)
    if (g === "new" || !token || !g.reponses) return
    try {
      const res = await adminApi.listPrintReplies(token, g.id)
      setReplies(res.reponses)
    } catch (err) {
      fail(err)
    }
  }

  const run = async (fn: (t: string) => Promise<void>) => {
    if (!token) return
    setBusy(true)
    setMessage(null)
    try {
      await fn(token)
    } catch (err) {
      fail(err)
    } finally {
      setBusy(false)
    }
  }

  const save = () =>
    run(async (t) => {
      if (current) {
        const res = await adminApi.updatePrintGadget(t, current.id, draft)
        setEditing({ ...res.gadget, reponses: current.reponses, nonLues: current.nonLues })
        setDraft(toDraft(res.gadget))
        setMessage({ ok: true, text: "Enregistré." })
      } else {
        const res = await adminApi.createPrintGadget(t, draft)
        setEditing(res.gadget)
        setDraft(toDraft(res.gadget))
        setSecret(res.gadget.avecQr ? res.secret : "")
        setMessage({ ok: true, text: "Gadget créé." })
      }
      await load()
    })

  const newSecret = () =>
    run(async (t) => {
      if (!current || !window.confirm("Donner un nouveau code secret ? L'ancien ne marchera plus.")) return
      const res = await adminApi.resetPrintSecret(t, current.id)
      setSecret(res.secret)
    })

  const remove = () =>
    run(async (t) => {
      if (!current || !window.confirm("Supprimer ce gadget et toutes ses réponses ? Le QR code déjà imprimé n'ouvrira plus rien.")) return
      await adminApi.deletePrintGadget(t, current.id)
      setEditing(null)
      await load()
    })

  // La conversation Yes ABMCY : MAHU donne les prenoms et e-mails, Yes cree le groupe.
  const keep = (g: PrintGadget) => {
    if (!current) return
    setEditing({ ...g, reponses: current.reponses, nonLues: current.nonLues })
    setMembres(membresOf(g))
    setAvec(g.yesRelie)
  }
  const linkYes = () =>
    run(async (t) => {
      if (!current) return
      const res = await adminApi.linkPrintYes(t, current.id, { membres: membres.filter((m) => m.nom.trim() || m.email.trim()), avec: avec.trim() })
      keep(res.gadget)
      setMessage({ ok: true, text: current.yesGroupId ? "Conversation mise à jour." : "Conversation créée dans Yes ABMCY." })
      await load()
    })
  const unlinkYes = () =>
    run(async (t) => {
      if (!current || !window.confirm("Délier le QR code de la conversation ? Les personnes gardent leurs messages dans Yes ABMCY, mais le QR ne l'ouvrira plus.")) return
      const res = await adminApi.unlinkPrintYes(t, current.id)
      keep(res.gadget)
      setMessage({ ok: true, text: "QR code délié de la conversation." })
      await load()
    })
  const setMembre = (i: number, patch: Partial<PrintMembre>) => setMembres((list) => list.map((m, j) => (j === i ? { ...m, ...patch } : m)))

  const upload = (file?: File) =>
    run(async () => {
      if (!file) return
      const res = await uploadToCloudinary(file)
      if (!res.success || !res.url) throw new Error(res.error || "Envoi de l'image impossible")
      set({ urlPhoto: res.url })
    })

  const changeReply = (r: PrintReply, action: "publier" | "supprimer") =>
    run(async (t) => {
      if (!current) return
      if (action === "supprimer") {
        if (!window.confirm("Supprimer cette réponse ?")) return
        await adminApi.deletePrintReply(t, current.id, r.id)
        setReplies((list) => list.filter((x) => x.id !== r.id))
      } else {
        await adminApi.updatePrintReply(t, current.id, r.id, { publiee: !r.publiee })
        setReplies((list) => list.map((x) => (x.id === r.id ? { ...x, publiee: !r.publiee } : x)))
      }
    })

  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text).catch(() => {})
    setCopied(text)
    setTimeout(() => setCopied(""), 1500)
  }

  const downloadQr = (kind: "svg" | "png") =>
    run(async () => {
      const name = `mahu-emotion-${draft.type}-${current?.code}`
      if (kind === "svg") downloadBlob(new Blob([qrSvg], { type: "image/svg+xml" }), `${name}.svg`)
      else downloadBlob(await svgToPng(qrSvg), `${name}.png`)
    })

  const clientMessage = `Bonjour${draft.clientNom ? ` ${draft.clientNom}` : ""}, votre ${typeLabel(draft.type).toLowerCase()} ${EMOTION_NAME} est prêt.\n\nLa page du QR code : ${link}\n\nPour changer le texte et lire les réponses : ${link}/modifier\nVotre code secret : ${secret}\nGardez-le pour vous.`

  const yesLink = current ? yesBoardUrl(current.code) : ""
  const invitation = current
    ? `Bonjour, votre tableau ${EMOTION_NAME} a sa conversation privée dans Yes ABMCY.\n\nScannez le QR code du tableau, puis touchez « Ouvrir la conversation » (ou ouvrez ${yesLink}).\nConnectez-vous avec votre adresse e-mail : vous recevez un code par e-mail. Seules les personnes du tableau peuvent entrer.`
    : ""

  const shown = gadgets.filter((g) => filter === "tous" || g.impression === filter)

  return (
    <div className="p-6 md:p-10">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground"><Gift className="h-6 w-6" /> {EMOTION_NAME}</h1>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              Tableaux, mugs, jeux et autres objets, avec ou sans QR code. Le QR code ouvre une lettre que le client modifie avec son code secret, et à
              laquelle on peut répondre. Un tableau peut aussi ouvrir une conversation privée Yes ABMCY entre ses personnes.
            </p>
          </div>
          <Button onClick={() => open("new")}><Plus className="mr-1 h-4 w-4" /> Nouveau gadget</Button>
        </div>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          Autres impressions :
          {AUTRES.map((a) => <Link key={a.href} href={a.href} className="underline underline-offset-4 hover:text-foreground">{a.label}</Link>)}
        </p>

        {message && !editing && <p role="status" className={`text-sm ${message.ok ? "text-emerald-500" : "text-destructive"}`}>{message.text}</p>}

        {editing && (
          <Card>
            <CardHeader><CardTitle>{current ? `${typeLabel(draft.type)}${draft.pour ? ` pour ${draft.pour}` : ""}` : "Nouveau gadget"}</CardTitle></CardHeader>
            <CardContent className="space-y-6">
              <section className="grid gap-3 sm:grid-cols-3">
                <label className={LABEL}>Objet
                  <select className={SELECT} value={draft.type} onChange={(e) => set({ type: e.target.value as PrintType })}>
                    {PRINT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </label>
                <label className={LABEL}>Quantité
                  <Input className="mt-1" type="number" min={1} value={draft.quantite} onChange={(e) => set({ quantite: Math.max(1, Number(e.target.value) || 1) })} />
                </label>
                <label className={LABEL}>Impression
                  <select className={SELECT} value={draft.impression} onChange={(e) => set({ impression: e.target.value as Draft["impression"] })}>
                    {IMPRESSIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </label>
                <label className={LABEL}>Client qui commande
                  <Input className="mt-1" value={draft.clientNom} maxLength={120} onChange={(e) => set({ clientNom: e.target.value })} />
                </label>
                <label className={LABEL}>WhatsApp du client
                  <Input className="mt-1" value={draft.clientContact} maxLength={120} placeholder="221 77 000 00 00" onChange={(e) => set({ clientContact: e.target.value })} />
                </label>
                <label className={LABEL}>E-mail prévenu à chaque réponse
                  <Input className="mt-1" type="email" value={draft.emailAvis} maxLength={200} onChange={(e) => set({ emailAvis: e.target.value })} />
                </label>
                <label className={`${LABEL} sm:col-span-3`}>Note pour l&apos;atelier
                  <Textarea className="mt-1" rows={2} value={draft.noteAtelier} maxLength={2000} onChange={(e) => set({ noteAtelier: e.target.value })} />
                </label>
              </section>

              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4" checked={draft.avecQr} onChange={(e) => set({ avecQr: e.target.checked })} />
                L&apos;objet porte un QR code
              </label>

              {draft.avecQr && (
                <section className="space-y-4 border-t border-border/60 pt-5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className={LABEL}>Pour (qui reçoit le cadeau)
                      <Input className="mt-1" value={draft.pour} maxLength={80} onChange={(e) => set({ pour: e.target.value })} />
                    </label>
                    <label className={LABEL}>De la part de
                      <Input className="mt-1" value={draft.de} maxLength={80} onChange={(e) => set({ de: e.target.value })} />
                    </label>
                    <label className={LABEL}>Titre de la lettre
                      <Input className="mt-1" value={draft.titre} maxLength={120} placeholder="Joyeux anniversaire" onChange={(e) => set({ titre: e.target.value })} />
                    </label>
                    <label className={LABEL}>Couleur
                      <input type="color" className="mt-1 block h-9 w-16 rounded border border-input bg-background" value={printColor(draft.couleurTheme)} onChange={(e) => set({ couleurTheme: e.target.value })} />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {draft.urlPhoto && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={draft.urlPhoto} alt="" className="h-16 w-14 rounded object-cover" />
                    )}
                    <Button type="button" size="sm" variant="outline" disabled={busy} asChild>
                      <label className="cursor-pointer">
                        <ImagePlus className="mr-1 h-4 w-4" /> {draft.urlPhoto ? "Changer la photo" : "Ajouter une photo"}
                        <input type="file" accept="image/*" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
                      </label>
                    </Button>
                    {draft.urlPhoto && <Button type="button" size="sm" variant="ghost" onClick={() => set({ urlPhoto: "" })}>Retirer</Button>}
                  </div>
                  <MotsEditor value={draft.mots} onChange={(mots) => set({ mots })} classes={MOTS_CLASSES} />
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" className="h-4 w-4" checked={draft.reponsesOuvertes} onChange={(e) => set({ reponsesOuvertes: e.target.checked })} />
                      On peut répondre
                    </label>
                    <label className="flex items-center gap-2">Page
                      <select className={`${SELECT} !mt-0 !w-auto`} value={draft.statut} onChange={(e) => set({ statut: e.target.value as Draft["statut"] })}>
                        {STATUTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                      </select>
                    </label>
                  </div>
                </section>
              )}

              <div className="flex flex-wrap gap-2">
                <Button onClick={save} disabled={busy}>
                  {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} {current ? "Enregistrer" : "Créer le gadget"}
                </Button>
                <Button variant="ghost" onClick={() => setEditing(null)}>Fermer</Button>
                {current && <Button variant="ghost" className="ml-auto text-destructive" disabled={busy} onClick={remove}><Trash2 className="mr-1 h-4 w-4" /> Supprimer</Button>}
              </div>

              {message && <p role="status" className={`text-sm ${message.ok ? "text-emerald-500" : "text-destructive"}`}>{message.text}</p>}

              {secret && (
                <div className="space-y-3 rounded-lg border border-amber-500/50 bg-amber-500/10 p-4 text-sm">
                  <p>Code secret du client : <strong className="font-mono text-base tracking-wider">{secret}</strong></p>
                  <p className="text-muted-foreground">Il ne s&apos;affiche qu&apos;une fois. Envoyez-le maintenant à la personne qui a commandé, pas à celle qui reçoit le cadeau.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => copy(clientMessage)}>
                      {copied === clientMessage ? <Check className="mr-1 h-4 w-4" /> : <Copy className="mr-1 h-4 w-4" />} Copier le message
                    </Button>
                    <Button size="sm" variant="outline" asChild>
                      <a href={`https://wa.me/${draft.clientContact.replace(/\D/g, "")}?text=${encodeURIComponent(clientMessage)}`} target="_blank" rel="noopener noreferrer">
                        <MessageCircle className="mr-1 h-4 w-4" /> Envoyer sur WhatsApp
                      </a>
                    </Button>
                  </div>
                </div>
              )}

              {current && qrSvg && (
                <section className="flex flex-col gap-5 border-t border-border/60 pt-5 sm:flex-row">
                  <div className="w-44 shrink-0 self-start overflow-hidden rounded-lg bg-white [&_svg]:block [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qrSvg }} />
                  <div className="min-w-0 space-y-3 text-sm">
                    <p className="break-all font-mono text-xs">{link}</p>
                    {qrOk !== null && <p className={qrOk ? "text-emerald-500" : "text-destructive"}>{qrOk ? "QR code relu sans erreur." : "QR code illisible : ne l'imprimez pas."}</p>}
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => downloadQr("svg")}><Download className="mr-1 h-4 w-4" /> SVG (imprimeur)</Button>
                      <Button size="sm" variant="outline" onClick={() => downloadQr("png")}><Download className="mr-1 h-4 w-4" /> PNG</Button>
                      <Button size="sm" variant="outline" onClick={() => copy(link)}>{copied === link ? <Check className="mr-1 h-4 w-4" /> : <Copy className="mr-1 h-4 w-4" />} Lien</Button>
                      <Button size="sm" variant="outline" asChild><a href={link} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-1 h-4 w-4" /> Voir</a></Button>
                      <Button size="sm" variant="outline" disabled={busy} onClick={newSecret}><KeyRound className="mr-1 h-4 w-4" /> Nouveau code secret</Button>
                    </div>
                  </div>
                </section>
              )}

              {current && current.avecQr && (
                <section className="space-y-3 border-t border-border/60 pt-5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-semibold">Conversation Yes ABMCY</h2>
                    <span className={current.yesGroupId ? "text-emerald-500" : "text-muted-foreground"}>
                      {current.yesGroupId ? `Reliée${current.yesRelie ? ` · même conversation que le tableau ${current.yesRelie}` : ""}` : "Pas encore de conversation"}
                    </span>
                  </div>
                  <p className="text-muted-foreground">
                    Le prénom et l&apos;e-mail de chaque personne qui s&apos;écrira (jusqu&apos;à {MAX_MEMBRES}). Seules ces adresses entrent dans la conversation ;
                    la page du QR ne montre que les prénoms. Aucun e-mail n&apos;est envoyé aux personnes : donnez-leur l&apos;invitation ci-dessous.
                  </p>
                  <div className="space-y-2">
                    {membres.map((m, i) => (
                      <div key={i} className="flex gap-2">
                        <Input aria-label={`Prénom ${i + 1}`} placeholder="Prénom" value={m.nom} maxLength={60} onChange={(e) => setMembre(i, { nom: e.target.value })} className="basis-2/5" />
                        <Input aria-label={`E-mail ${i + 1}`} placeholder="adresse@exemple.com" type="email" value={m.email} maxLength={200} onChange={(e) => setMembre(i, { email: e.target.value })} />
                        <Button type="button" size="icon" variant="ghost" aria-label={`Enlever la personne ${i + 1}`} disabled={membres.length < 2} onClick={() => setMembres((list) => list.filter((_, j) => j !== i))}><X className="h-4 w-4" /></Button>
                      </div>
                    ))}
                    {membres.length < MAX_MEMBRES && (
                      <Button type="button" size="sm" variant="outline" onClick={() => setMembres((list) => [...list, { nom: "", email: "" }])}><Plus className="mr-1 h-4 w-4" /> Ajouter une personne</Button>
                    )}
                  </div>
                  <label className={LABEL}>Un tableau pour chacun : le code (ou le lien) de l&apos;autre tableau, pour partager la même conversation
                    <Input className="mt-1" value={avec} maxLength={120} placeholder="Laisser vide pour un seul tableau" onChange={(e) => setAvec(e.target.value)} />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" disabled={busy} onClick={linkYes}><Link2 className="mr-1 h-4 w-4" /> {current.yesGroupId ? "Mettre à jour la conversation" : "Créer la conversation"}</Button>
                    {current.yesGroupId && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => copy(invitation)}>{copied === invitation ? <Check className="mr-1 h-4 w-4" /> : <Copy className="mr-1 h-4 w-4" />} Copier l&apos;invitation</Button>
                        <Button size="sm" variant="ghost" className="text-destructive" disabled={busy} onClick={unlinkYes}><Link2Off className="mr-1 h-4 w-4" /> Délier</Button>
                      </>
                    )}
                  </div>
                </section>
              )}

              {replies.length > 0 && (
                <section className="space-y-3 border-t border-border/60 pt-5">
                  <h2 className="text-sm font-semibold">Réponses ({replies.length})</h2>
                  {replies.map((r) => (
                    <article key={r.id} className="rounded-lg border border-border/60 p-3 text-sm">
                      <p className="whitespace-pre-line break-words">{r.texte}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>{[r.nom, printDate(r.createdAt)].filter(Boolean).join(", ")}</span>
                        <Button size="sm" variant="ghost" disabled={busy} onClick={() => changeReply(r, "publier")}>{r.publiee ? "Retirer de la page" : "Afficher sur la page"}</Button>
                        <Button size="sm" variant="ghost" disabled={busy} onClick={() => changeReply(r, "supprimer")}>Supprimer</Button>
                      </div>
                    </article>
                  ))}
                </section>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <CardTitle>Gadgets ({shown.length})</CardTitle>
            <div className="flex flex-wrap gap-1" role="group" aria-label="Filtrer par étape d'impression">
              {[{ value: "tous" as const, label: "Tous" }, ...IMPRESSIONS].map((s) => (
                <Button key={s.value} size="sm" variant={filter === s.value ? "default" : "ghost"} aria-pressed={filter === s.value} onClick={() => setFilter(s.value)}>{s.label}</Button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            ) : shown.length === 0 ? (
              <p className="text-sm text-muted-foreground">{gadgets.length ? "Aucun gadget à cette étape." : "Aucun gadget. Créez le premier avec « Nouveau gadget »."}</p>
            ) : (
              <ul className="divide-y divide-border/60">
                {shown.map((g) => (
                  <li key={g.id} className="flex flex-wrap items-center gap-3 py-3">
                    <span className="h-8 w-8 shrink-0 rounded" style={{ background: printColor(g.couleurTheme) }} />
                    <div className="min-w-0 flex-1 basis-52">
                      <div className="truncate font-medium">{typeLabel(g.type)}{g.quantite > 1 ? ` × ${g.quantite}` : ""}{g.pour ? ` pour ${g.pour}` : ""}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {[g.clientNom && `Client : ${g.clientNom}`, g.avecQr ? `${g.reponses} réponse${g.reponses > 1 ? "s" : ""}` : "sans QR code", g.avecQr && g.statut !== "actif" && STATUTS.find((s) => s.value === g.statut)?.label].filter(Boolean).join(" · ")}
                      </div>
                    </div>
                    <span className="text-xs text-muted-foreground">{IMPRESSIONS.find((s) => s.value === g.impression)?.label}</span>
                    <Button size="sm" variant="outline" onClick={() => open(g)}>Ouvrir</Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
