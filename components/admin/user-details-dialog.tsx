"use client"

import { useEffect, useState } from "react"
import { ExternalLink, KeyRound, Loader2, Pencil, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useAdminAuth } from "@/contexts/admin-auth-context"
import { adminApi, type UserDetails } from "@/lib/admin-api"
import { formatXof } from "@/lib/shop-api"
import { PUBLIC_PROFILE_URL } from "@/lib/site"
import { UserProfileEditor } from "@/components/admin/user-profile-editor"

function formatDate(value?: string) {
  return value ? new Date(value).toLocaleDateString("fr-FR") : "-"
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 border-b border-border/40 last:border-0 text-sm">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className="text-right text-foreground break-all">{children || "-"}</span>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      {children}
    </section>
  )
}

function parseSocialLinks(json?: string): Array<{ type?: string; url?: string; label?: string }> {
  try {
    const parsed = JSON.parse(json || "[]")
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

// Fiche complete d'un utilisateur pour l'admin : compte, profil public,
// cartes, commandes, messages recus. Donnees de GET /api/admin/users/{id}/details.
export function UserDetailsDialog({ userId, onClose }: { userId: string | null; onClose: () => void }) {
  const { token } = useAdminAuth()
  const [details, setDetails] = useState<UserDetails | null>(null)
  const [error, setError] = useState("")
  const [pwdState, setPwdState] = useState<"idle" | "busy" | "done" | "error">("idle")
  const [editing, setEditing] = useState(false)
  // Multi-profils
  const [editingSlug, setEditingSlug] = useState<string | null>(null)
  const [newSlug, setNewSlug] = useState("")
  const [newCode, setNewCode] = useState("")
  const [adding, setAdding] = useState(false)
  const [addMsg, setAddMsg] = useState("")

  const reload = () => {
    if (!token || !userId) return
    adminApi.getUserDetails(token, userId).then(setDetails).catch(() => {})
  }

  const addProfile = async () => {
    if (!token || !userId) return
    setAdding(true)
    setAddMsg("")
    try {
      const r = await adminApi.addUserExtraProfile(token, userId, newSlug.trim(), newCode.trim())
      setAddMsg(`Profil /p/${r.profileUrl || newSlug} cree.`)
      setNewSlug("")
      setNewCode("")
      reload()
    } catch (err) {
      setAddMsg(err instanceof Error ? err.message : "Creation impossible.")
    }
    setAdding(false)
  }

  const resetPassword = async () => {
    if (!token || !userId) return
    if (!window.confirm("Remettre le mot de passe par defaut du guide client ? Le client devra en choisir un nouveau a sa prochaine connexion.")) return
    setPwdState("busy")
    try {
      await adminApi.resetUserPassword(token, userId)
      setPwdState("done")
    } catch {
      setPwdState("error")
    }
  }

  useEffect(() => {
    if (!token || !userId) return
    setDetails(null)
    setError("")
    setPwdState("idle")
    setEditing(false)
    setEditingSlug(null)
    setAddMsg("")
    adminApi
      .getUserDetails(token, userId)
      .then((d) => {
        setDetails(d)
        // Carte sans compte : seul l'admin la modifie, l'editeur s'ouvre directement
        if (d.user.managed) setEditing(true)
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Erreur de chargement"))
  }, [token, userId])

  const u = details?.user
  const p = details?.profile
  const links = parseSocialLinks(p?.liensSociauxJson)

  return (
    <Dialog open={!!userId} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{p?.nomComplet || u?.name || u?.email || "Utilisateur"}</DialogTitle>
        </DialogHeader>

        {error && <p className="text-sm text-destructive">{error}</p>}
        {!details && !error && (
          <div className="flex justify-center py-10">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        )}

        {details && u && (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              {p?.urlPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.urlPhoto} alt="" className="w-16 h-16 rounded-full object-cover bg-muted" />
              ) : (
                <div className="w-16 h-16 rounded-full bg-muted" />
              )}
              <div className="space-y-1">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">{u.role}</Badge>
                  <Badge variant="outline">Plan {details.plan}</Badge>
                  {u.disabled && <Badge variant="destructive">Desactive</Badge>}
                  {u.managed && <Badge>Carte sans compte</Badge>}
                </div>
                {u.profileUrl && (
                  <a
                    href={`${PUBLIC_PROFILE_URL}/p/${u.profileUrl}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                  >
                    /p/{u.profileUrl}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3 text-center">
              <div className="rounded-lg bg-muted/30 p-3">
                <div className="text-xl font-bold tabular-nums">{details.viewCount}</div>
                <div className="text-xs text-muted-foreground">vues du profil</div>
              </div>
              <div className="rounded-lg bg-muted/30 p-3">
                <div className="text-xl font-bold tabular-nums">{details.prospectCount}</div>
                <div className="text-xs text-muted-foreground">messages recus</div>
              </div>
              <div className="rounded-lg bg-muted/30 p-3">
                <div className="text-xl font-bold tabular-nums">{details.cards.length}</div>
                <div className="text-xs text-muted-foreground">carte(s)</div>
              </div>
            </div>

            <Section title="Compte">
              {u.managed ? (
                <Row label="Type">Carte sans compte : pas d&apos;email ni de mot de passe, seul l&apos;admin modifie le profil</Row>
              ) : (
                <Row label="Email">{u.email}</Row>
              )}
              <Row label="Inscrit le">{formatDate(u.createdAt)}</Row>
              <Row label="Connexion">
                {u.managed ? "aucune" : [u.hasPassword && "mot de passe", ...u.providers].filter(Boolean).join(", ")}
              </Row>
              <Row label="Profil configure">{u.onboardingStatus === "COMPLETED" ? "Oui" : "Non"}</Row>
              <Row label="Acces IA">{u.aiEnabled ? "Oui" : "Non"}</Row>
              <div className={`flex flex-wrap items-center gap-3 pt-2 ${u.managed ? "hidden" : ""}`}>
                <Button size="sm" variant="outline" disabled={pwdState === "busy"} onClick={resetPassword}>
                  {pwdState === "busy" ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <KeyRound className="w-4 h-4 mr-2" />}
                  Remettre le mot de passe par defaut
                </Button>
                {pwdState === "done" && (
                  <span className="text-xs text-emerald-500">Fait : le client se connecte avec le mot de passe du guide, puis en choisit un nouveau.</span>
                )}
                {pwdState === "error" && <span className="text-xs text-destructive">Echec, reessayez.</span>}
              </div>
            </Section>

            <Section title="Profil public">
              {p && token && userId && (
                <div>
                  <Button size="sm" variant="outline" onClick={() => setEditing((v) => !v)}>
                    <Pencil className="w-4 h-4 mr-2" />
                    {editing ? "Fermer l'editeur" : "Modifier le profil"}
                  </Button>
                </div>
              )}
              {p && editing && token && userId && (
                <UserProfileEditor
                  token={token}
                  userId={userId}
                  profile={p}
                  managed={u.managed}
                  onSaved={(np) => setDetails((d) => (d ? { ...d, profile: np } : d))}
                />
              )}
              {p ? (
                <>
                  <Row label="Nom">{p.nomComplet}</Row>
                  <Row label="Telephone">{p.telephone}</Row>
                  <Row label="Profession">{p.profession}</Row>
                  <Row label="Entreprise">{p.compagnie}</Row>
                  <Row label="Ville">{p.location}</Row>
                  <Row label="Formulaire de contact">{p.leadCaptureActif === "OUI" ? "Visible" : "Masque"}</Row>
                  {links.length > 0 && (
                    <Row label="Reseaux">
                      {links.map((l, i) => (
                        <a key={i} href={l.url} target="_blank" rel="noreferrer" className="block text-primary hover:underline">
                          {l.label || l.type || l.url}
                        </a>
                      ))}
                    </Row>
                  )}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Aucun profil.</p>
              )}
            </Section>

            <Section title="Profils en plus (multi-profils)">
              {(details.extraProfiles || []).length === 0 && (
                <p className="text-sm text-muted-foreground">Aucun profil en plus.</p>
              )}
              {(details.extraProfiles || []).map((ep) => (
                <div key={ep.slug} className="py-2 border-b border-border/40 last:border-0 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <a
                      href={`${PUBLIC_PROFILE_URL}/p/${ep.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                    >
                      /p/{ep.slug}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <span className="text-xs text-muted-foreground">
                      {ep.compagnie || ep.nomComplet} - {ep.viewCount} vues
                    </span>
                    {token && userId && (
                      <Button size="sm" variant="outline" onClick={() => setEditingSlug(editingSlug === ep.slug ? null : ep.slug)}>
                        <Pencil className="w-4 h-4 mr-2" />
                        {editingSlug === ep.slug ? "Fermer" : "Modifier"}
                      </Button>
                    )}
                  </div>
                  {editingSlug === ep.slug && token && userId && (
                    <UserProfileEditor
                      key={ep.slug}
                      token={token}
                      userId={userId}
                      profile={ep}
                      slug={ep.slug}
                      onSaved={() => reload()}
                    />
                  )}
                </div>
              ))}
              <div className="pt-2 space-y-2">
                <p className="text-xs text-muted-foreground">
                  Ajouter un profil a ce compte : une adresse /p/... et le code d&apos;une carte libre (une carte par profil).
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    value={newSlug}
                    onChange={(e) => setNewSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                    placeholder="adresse (ex. apsxyz-sarl)"
                    className="flex-1 min-w-0 rounded-md border border-border bg-background px-3 py-2 text-sm"
                  />
                  <input
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                    placeholder="Code de la carte"
                    className="sm:w-40 rounded-md border border-border bg-background px-3 py-2 text-sm"
                  />
                  <Button size="sm" disabled={adding || !newSlug || !newCode} onClick={addProfile}>
                    {adding ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
                    Ajouter un profil
                  </Button>
                </div>
                {addMsg && <p className="text-xs text-muted-foreground">{addMsg}</p>}
              </div>
            </Section>

            <Section title="Cartes">
              {details.cards.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucune carte liee.</p>
              ) : (
                details.cards.map((c) => (
                  <Row key={c.codeCarte} label={c.codeCarte}>
                    {c.statut} - active le {formatDate(c.dateActivation)}
                    {c.vendeur ? ` - ${c.vendeur}` : ""}
                  </Row>
                ))
              )}
            </Section>

            <Section title="Commandes & paiements">
              {details.orders.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucune commande.</p>
              ) : (
                details.orders.map((o) => (
                  <Row key={o._id} label={formatDate(o.paidAt || o.createdAt)}>
                    {o.productName} - {formatXof(o.depositXof)} ({o.paymentStatus.replace("_", " ")})
                  </Row>
                ))
              )}
            </Section>

            <Section title="Derniers messages recus">
              {details.prospects.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucun message.</p>
              ) : (
                details.prospects.map((m, i) => (
                  <div key={i} className="text-sm py-1.5 border-b border-border/40 last:border-0">
                    <div className="flex justify-between gap-2">
                      <span className="font-medium">{m.nom}</span>
                      <span className="text-xs text-muted-foreground">{formatDate(m.dateCapture)}</span>
                    </div>
                    <div className="text-xs text-muted-foreground">{m.contact}</div>
                    {m.message && <p className="mt-1 whitespace-pre-wrap">{m.message}</p>}
                  </div>
                ))
              )}
            </Section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
