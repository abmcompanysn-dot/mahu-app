// Client pour l'espace admin, via le meme proxy /api/backend que le reste
// (voir app/api/backend/[...path]/route.ts). Le token admin est distinct du
// token utilisateur normal (type "admin" cote backend, cle localStorage separee).
import { callAppScript, type ApiResponse } from "@/lib/api"
import type { Product } from "@/lib/shop-api"
import type { PrintMot, PrintReply, PrintType } from "@/lib/print"

const AUTH_BASE_URL = "/api/backend/api/auth"
const ADMIN_BASE_URL = "/api/backend/api/admin"

export interface AdminInfo {
  id: string
  email: string
  name: string
  role: "admin" | "superadmin"
}

export interface DatabaseExport {
  filename: string
  zipBase64: string
  collections: { name: string; rows: number }[]
}

export interface AdminStats {
  adminCount: number
  announcementCount: number
  activeAnnouncementCount: number
  userCount: number
  plans: { gratuit: number; premium: number; pro: number }
  cached: boolean
}

export interface ConsumptionByBucket {
  _id: string
  messageCount: number
  tokensIn: number
  tokensOut: number
}

export interface ConsumptionStats {
  since: string
  totals: { messageCount: number; tokensIn: number; tokensOut: number }
  byModel: ConsumptionByBucket[]
  byDay: ConsumptionByBucket[]
  activeConversationCount: number
}

export interface LitellmUnhealthyEndpoint {
  model: string
  error: string
  usedByApp: boolean
}

export interface LitellmHealth {
  healthyCount: number
  unhealthyCount: number
  unhealthy: LitellmUnhealthyEndpoint[]
  checkedAt: string
}

export interface Payment {
  _id: string
  userId: { _id: string; email: string; name: string } | string
  plan: "premium" | "pro"
  provider?: "paydunya" | "pawapay"
  amountXof: number
  confirmedAt: string
}

export interface PaymentsResponse {
  payments: Payment[]
  revenueByPlan: Array<{ _id: string; count: number; totalXof: number }>
  totalRevenueXof: number
}

export interface BetaSignup {
  _id: string
  name: string
  email: string
  phone: string
  address: string
  country: string
  createdAt: string
}

export interface Announcement {
  _id: string
  title: string
  body: string
  active: boolean
  createdAt: string
}

export interface AdminUserRow {
  _id: string
  email: string
  name: string
  role: string
  disabled?: boolean
  aiEnabled?: boolean
  // Prise de rendez-vous sur le profil (Mes rendez-vous dans le tableau de bord)
  rdvEnabled?: boolean
  // Carte sans compte : profil gere seulement par l'admin, aucune connexion
  managed?: boolean
  profileUrl?: string
  plan: "gratuit" | "premium" | "pro"
  createdAt: string
}

// Champs tels que renvoyes par adminGetCardsData (contrat legacy AppScript,
// voir backend/internal/handlers/legacy_admin.go:126) - garde les memes cles.
export interface PhysicalCard {
  Code_Carte: string
  Email_Proprietaire?: string
  Date_Activation?: string
  Statut: string
  Date_Vente?: string
  Vendeur?: string
  Commentaire?: string
  Tag_URL: string
}

export interface CardOrder {
  _id: string
  reference: string
  kind?: "acompte" | "activation_code"
  cardCode?: string
  productName: string
  productPriceXof: number
  depositXof: number
  clientName: string
  email: string
  phone: string
  deliveryAddress: string
  paymentStatus: "en_attente" | "acompte_paye" | "solde"
  deliveryStatus: "a_preparer" | "expediee" | "livree" | "annulee"
  adminNote?: string
  paidAt?: string
  createdAt: string
}

export interface CardOrdersResponse {
  orders: CardOrder[]
  totals: { paidCount: number; depositsXof: number; remainingXof: number }
}

export type ProductInput = Omit<Product, "_id" | "slug">

export interface ProspectRow {
  _id: string
  dateCapture: string
  nom: string
  contact: string
  message: string
  noteEtoiles?: number
  canal: string
  ownerEmail: string
  ownerSlug: string
}

export interface EnterpriseRequest {
  _id: string
  company: string
  contactName: string
  email: string
  phone: string
  employeeCount: string
  message: string
  status: "nouveau" | "traite"
  createdAt: string
}

export interface PricingSettings {
  defaultDepositXof: number
  codeActivationPriceXof: number
}

export interface ResellerPriceRow {
  email: string
  nomEntreprise: string
  contactTel: string
  totalCartes: number
  activationPriceXof: number | null
}

export interface UserDetails {
  user: {
    _id: string
    email: string
    name: string
    role: string
    profileUrl?: string
    disabled?: boolean
    aiEnabled?: boolean
    managed?: boolean
    onboardingStatus?: string
    hasPassword: boolean
    providers: string[]
    enterpriseId?: string
    createdAt: string
  }
  profile: {
    nomComplet: string
    telephone: string
    profession: string
    compagnie: string
    location: string
    urlPhoto: string
    urlCouverture?: string
    emailPublic?: string
    couleurTheme?: string
    paiementsJson?: string
    leadCaptureActif: string
    liensSociauxJson: string
  } | null
  plan: string
  cards: Array<{ codeCarte: string; statut: string; vendeur?: string; dateActivation?: string }>
  orders: CardOrder[]
  prospectCount: number
  prospects: Array<{ dateCapture: string; nom: string; contact: string; message: string }>
  viewCount: number
  // Multi-profils : profils publics en plus du compte (une carte chacun)
  extraProfiles?: Array<NonNullable<UserDetails["profile"]> & { slug: string; viewCount: number }>
}

export interface OutreachSender {
  email: string
  name: string
}

export interface OutreachCampaign {
  _id: string
  senderEmail: string
  senderName: string
  subject: string
  body: string
  askFeedback: boolean
  status: "brouillon" | "envoi" | "termine"
  createdBy: string
  total: number
  createdAt: string
  startedAt?: string
  finishedAt?: string
}

export interface OutreachStats {
  pending: number
  sent: number
  failed: number
  unsubscribed: number
  feedbacks: number
  avgRating: number
}

export interface OutreachRecipient {
  _id: string
  email: string
  firstName: string
  lastName: string
  status: "en_attente" | "envoye" | "echec" | "desinscrit"
  error?: string
  sentAt?: string
  rating?: number
  comment?: string
  feedbackAt?: string
}

export interface OutreachDraft {
  senderEmail: string
  subject: string
  body: string
  askFeedback: boolean
}

// Service du serveur allumable/eteignable depuis /admin/services.
export interface ServerService {
  id: string
  label: string
  description: string
  state: "on" | "off" | "starting" | "error"
}

export interface CloudPC {
  _id: string
  cardCode: string
  ownerName: string
  ownerEmail: string
  os: string
  status: "actif" | "suspendu"
  running: boolean
  failedAttempts: number
  lockedUntil?: string
  expiresAt: string
  lastLoginAt?: string
  createdAt: string
}

type ApiCardsResponse = ApiResponse & { cards: PhysicalCard[]; isSuper: boolean }
type ApiBatchResponse = ApiResponse & { batchId: string }

async function request<T>(url: string, token: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "Erreur inconnue" }))
    if (typeof window !== "undefined") {
      // 2FA obligatoire : tant qu'elle n'est pas activee, seule la page Securite est ouverte.
      if (response.status === 403 && error.code === "2FA_SETUP_REQUIRED" && window.location.pathname !== "/admin/security") {
        window.location.href = "/admin/security"
      }
      // Session expiree ou coupee : retour a la connexion.
      if (response.status === 401 && window.location.pathname !== "/admin/login") {
        localStorage.removeItem("mahu_admin_token")
        localStorage.removeItem("mahu_admin_info")
        window.location.href = "/admin/login"
      }
    }
    throw new Error(error.error || `Erreur ${response.status}`)
  }

  return response.json() as Promise<T>
}

// Page MAHU PAYME d'organisation (sans compte client), servie sur /pay/<slug>
export interface PaymePage {
  id: string
  slug: string
  nom: string
  sousTitre: string
  urlPhoto: string
  couleurTheme: string
  paiementsJson: string
  userId?: string
  createdBy: string
  createdAt: string
  updatedAt: string
}

export type PaymePageInput = Partial<Pick<PaymePage, "slug" | "nom" | "sousTitre" | "urlPhoto" | "couleurTheme" | "paiementsJson">>

/** Une personne de la conversation Yes ABMCY d'un tableau MAHU Emotion+. */
export type PrintOrderStatut = "nouvelle" | "confirmee" | "livree" | "annulee"
export interface PrintOrder {
  _id: string
  numero: string
  lignes: { article: string; nom: string; quantite: number; prixUnitaire?: number }[]
  total: number
  devis: boolean
  nom: string
  telephone: string
  ville: string
  date: string
  message: string
  statut: PrintOrderStatut
  note: string
  createdAt: string
}

export interface PrintMembre {
  nom: string
  email: string
}

// Objet MAHU Emotion+ (tableau, mug, jeu...), avec ou sans QR code vers /m/<code>
export interface PrintGadget {
  id: string
  code: string
  type: PrintType
  avecQr: boolean
  statut: "actif" | "pause" | "bloque"
  clientNom: string
  clientContact: string
  noteAtelier: string
  quantite: number
  impression: "a_faire" | "en_cours" | "imprime" | "livre"
  pour: string
  de: string
  titre: string
  urlPhoto: string
  couleurTheme: string
  mots: PrintMot[] | null
  reponsesOuvertes: boolean
  emailAvis: string
  /** Conversation Yes ABMCY : qui y entre, son groupe, et l'autre tableau d'un duo. */
  membres: PrintMembre[] | null
  yesGroupId: string
  yesRelie: string
  createdAt: string
  reponses: number
  nonLues: number
}

export type PrintGadgetInput = Partial<Omit<PrintGadget, "id" | "code" | "createdAt" | "reponses" | "nonLues" | "membres" | "yesGroupId" | "yesRelie">>

export const adminApi = {
  login: async (email: string, password: string) => {
    const response = await fetch(`${AUTH_BASE_URL}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    })
    const data = await response.json()
    if (!response.ok) {
      return { success: false as const, error: data.error || "Identifiants incorrects" }
    }
    if (data.twoFactorRequired) {
      return { success: true as const, twoFactorRequired: true as const, pendingToken: data.pendingToken as string }
    }
    return {
      success: true as const,
      twoFactorRequired: false as const,
      twoFactorSetupRequired: !!data.twoFactorSetupRequired,
      token: data.token as string,
      admin: data.admin as AdminInfo,
    }
  },

  verify2fa: async (pendingToken: string, code: string) => {
    const response = await fetch(`${AUTH_BASE_URL}/login/verify-2fa`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pendingToken, code }),
    })
    const data = await response.json()
    if (!response.ok) {
      return { success: false as const, error: data.error || "Code invalide" }
    }
    return { success: true as const, token: data.token as string, admin: data.admin as AdminInfo }
  },

  setup2fa: (token: string) => request<{ secret: string; otpauthUrl: string }>(`${ADMIN_BASE_URL}/2fa/setup`, token, { method: "POST" }),

  confirm2fa: (token: string, code: string) =>
    request<{ success: boolean; token?: string }>(`${ADMIN_BASE_URL}/2fa/confirm`, token, {
      method: "POST",
      body: JSON.stringify({ code }),
    }),

  disable2fa: (token: string) => request<{ success: boolean }>(`${ADMIN_BASE_URL}/2fa/disable`, token, { method: "POST" }),

  listUsers: (token: string, search = "", managedOnly = false) =>
    request<{ users: AdminUserRow[] }>(
      `${ADMIN_BASE_URL}/users?search=${encodeURIComponent(search)}${managedOnly ? "&managed=1" : ""}`,
      token
    ),

  // Carte sans compte (artisan) : adresse du profil, champs du profil (memes noms que updateUserProfile)
  // et code de carte NFC facultatif. Personne ne pourra se connecter : seul l'admin modifie le profil.
  createManagedProfile: (token: string, data: { profileUrl: string; cardCode?: string; fields: Record<string, string> }) =>
    request<{ success: boolean; userId: string; profileUrl: string }>(`${ADMIN_BASE_URL}/managed-profiles`, token, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateUserPlan: (token: string, userId: string, plan: string) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/users/${userId}/plan`, token, {
      method: "PATCH",
      body: JSON.stringify({ plan }),
    }),

  // Remet le mot de passe par defaut du guide client ; le client devra en choisir un autre a la connexion.
  resetUserPassword: (token: string, userId: string) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/users/${userId}/reset-password`, token, { method: "POST" }),

  setUserDisabled: (token: string, userId: string, disabled: boolean) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/users/${userId}/disable`, token, {
      method: "PATCH",
      body: JSON.stringify({ disabled }),
    }),

  setUserAiEnabled: (token: string, userId: string, aiEnabled: boolean) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/users/${userId}/ai-access`, token, {
      method: "PATCH",
      body: JSON.stringify({ aiEnabled }),
    }),

  setUserRdvEnabled: (token: string, userId: string, rdvEnabled: boolean) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/users/${userId}/rdv`, token, {
      method: "PATCH",
      body: JSON.stringify({ rdvEnabled }),
    }),

  // Cartes/revendeurs : actions legacy existantes (backend/internal/handlers/legacy_admin.go),
  // pontees pour accepter le token admin - voir checkStaffAccess cote backend. callAppScript
  // ne type pas les champs additionnels du contrat legacy - caste au retour.
  getCardsData: async (token: string) => {
    const res = await callAppScript("adminGetCardsData", {}, token)
    return res as ApiCardsResponse
  },

  generateCardCodes: async (token: string, quantity: number, prefix?: string) => {
    const res = await callAppScript("adminGenerateCardCodes", { quantity, prefix }, token)
    return res as ApiBatchResponse
  },

  // Un code neuf par nom (generateur de cartes nominatives, ex. Bu Bees) ;
  // le nom est garde dans le commentaire de la carte (« label : nom »).
  generateNamedCards: async (token: string, names: string[], label: string, prefix: string) => {
    const res = await callAppScript("adminGenerateCardCodes", { names, label, prefix }, token)
    return res as ApiBatchResponse & { codes?: string[] }
  },

  // Lot de cartes sans nom : codes neufs tires au hasard, marques « label : ».
  generateCardLot: async (token: string, quantity: number, label: string, prefix: string) => {
    const res = await callAppScript("adminGenerateCardCodes", { quantity, label, prefix }, token)
    return res as ApiBatchResponse & { codes?: string[] }
  },

  assignCardLot: (token: string, codes: string, resellerEmail: string) =>
    callAppScript("adminAssignCardLot", { codes, resellerEmail }, token),

  createReseller: (token: string, data: { email: string; password: string; name: string; phone?: string }) =>
    callAppScript("adminCreateReseller", data, token),

  deactivateCard: (token: string, code: string) => callAppScript("adminDeactivateCard", { code }, token),

  activatePortfolio: (token: string, email: string) => callAppScript("adminActivatePortfolio", { email }, token),

  listPortfolioCards: (token: string) => callAppScript("adminListPortfolioCards", {}, token),

  markPortfolioCardsPrinted: (token: string, ids: string[]) => callAppScript("adminMarkPortfolioCardsPrinted", { ids }, token),

  broadcastMessage: (token: string, subject: string, title: string, message: string) =>
    callAppScript("adminBroadcastMessage", { subject, title, message }, token),

  getStats: (token: string) => request<AdminStats>(`${ADMIN_BASE_URL}/stats`, token),

  // Toute la base en CSV (1 fichier par table, dans un ZIP). Codes d'activation inclus, mots de passe exclus.
  exportDatabase: (token: string) => request<DatabaseExport>(`${ADMIN_BASE_URL}/export`, token),

  getConsumption: (token: string) => request<ConsumptionStats>(`${ADMIN_BASE_URL}/consumption`, token),

  getLitellmHealth: (token: string, refresh = false) =>
    request<LitellmHealth>(`${ADMIN_BASE_URL}/litellm/health${refresh ? "?refresh=true" : ""}`, token),

  getPayments: (token: string) => request<PaymentsResponse>(`${ADMIN_BASE_URL}/payments`, token),

  listAnnouncements: (token: string) =>
    request<{ announcements: Announcement[] }>(`${ADMIN_BASE_URL}/announcements`, token),

  createAnnouncement: (token: string, data: { title: string; body: string; active?: boolean }) =>
    request<{ announcement: Announcement }>(`${ADMIN_BASE_URL}/announcements`, token, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  getBetaSignups: (token: string) => request<{ signups: BetaSignup[] }>(`${ADMIN_BASE_URL}/beta-signups`, token),

  listCardOrders: (token: string) => request<CardOrdersResponse>(`${ADMIN_BASE_URL}/card-orders`, token),

  updateCardOrder: (
    token: string,
    id: string,
    data: { deliveryStatus?: CardOrder["deliveryStatus"]; paymentStatus?: "acompte_paye" | "solde"; adminNote?: string }
  ) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/card-orders/${id}`, token, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  listProducts: (token: string) => request<{ products: Product[] }>(`${ADMIN_BASE_URL}/products`, token),

  createProduct: (token: string, data: ProductInput) =>
    request<{ success: boolean; _id: string }>(`${ADMIN_BASE_URL}/products`, token, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateProduct: (token: string, id: string, data: ProductInput) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/products/${id}`, token, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  deleteProduct: (token: string, id: string) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/products/${id}`, token, { method: "DELETE" }),

  listEnterpriseRequests: (token: string) =>
    request<{ requests: EnterpriseRequest[] }>(`${ADMIN_BASE_URL}/enterprise-requests`, token),

  updateEnterpriseRequest: (token: string, id: string, status: EnterpriseRequest["status"]) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/enterprise-requests/${id}`, token, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),

  getPricing: (token: string) =>
    request<{ pricing: PricingSettings; resellers: ResellerPriceRow[] }>(`${ADMIN_BASE_URL}/pricing`, token),

  updatePricing: (token: string, data: PricingSettings) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/pricing`, token, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  updateResellerPrice: (token: string, email: string, activationPriceXof: number | null) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/resellers/${encodeURIComponent(email)}/price`, token, {
      method: "PATCH",
      body: JSON.stringify({ activationPriceXof }),
    }),

  getUserDetails: (token: string, userId: string) =>
    request<UserDetails>(`${ADMIN_BASE_URL}/users/${userId}/details`, token),

  // Corrige le profil public d'un client sans son mot de passe (champs autorises cote serveur :
  // Nom_Complet, Profession, Compagnie, Location, Telephone, Email_Public, Liens_Sociaux_JSON, URL_Photo, URL_Couverture).
  // Multi-profils : ajoute un profil public au compte (adresse + code de la carte).
  addUserExtraProfile: (token: string, userId: string, profileUrl: string, cardCode: string) =>
    request<{ success: boolean; profileUrl?: string }>(`${ADMIN_BASE_URL}/users/${userId}/profiles`, token, {
      method: "POST",
      body: JSON.stringify({ profileUrl, cardCode }),
    }),

  // slug : un profil en plus du client (sinon le profil principal).
  listPaymePages: (token: string) => request<{ pages: PaymePage[] }>(`${ADMIN_BASE_URL}/payme-pages`, token),

  createPaymePage: (token: string, data: PaymePageInput) =>
    request<{ success: boolean; page: PaymePage }>(`${ADMIN_BASE_URL}/payme-pages`, token, { method: "POST", body: JSON.stringify(data) }),

  updatePaymePage: (token: string, id: string, data: PaymePageInput) =>
    request<{ success: boolean; page: PaymePage }>(`${ADMIN_BASE_URL}/payme-pages/${id}`, token, { method: "PATCH", body: JSON.stringify(data) }),

  listPrintGadgets: (token: string) => request<{ gadgets: PrintGadget[] }>(`${ADMIN_BASE_URL}/print-gadgets`, token),

  // Le code secret n'est renvoye qu'ici et par resetPrintSecret : le serveur n'en garde qu'une empreinte.
  createPrintGadget: (token: string, data: PrintGadgetInput) =>
    request<{ gadget: PrintGadget; secret: string }>(`${ADMIN_BASE_URL}/print-gadgets`, token, { method: "POST", body: JSON.stringify(data) }),

  updatePrintGadget: (token: string, id: string, data: PrintGadgetInput) =>
    request<{ gadget: PrintGadget }>(`${ADMIN_BASE_URL}/print-gadgets/${id}`, token, { method: "PATCH", body: JSON.stringify(data) }),

  deletePrintGadget: (token: string, id: string) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/print-gadgets/${id}`, token, { method: "DELETE" }),

  resetPrintSecret: (token: string, id: string) =>
    request<{ secret: string }>(`${ADMIN_BASE_URL}/print-gadgets/${id}/secret`, token, { method: "POST" }),

  // Cree ou met a jour la conversation Yes ABMCY de l'objet ; « avec » = code ou lien du deuxieme tableau.
  linkPrintYes: (token: string, id: string, data: { membres: PrintMembre[]; avec?: string }) =>
    request<{ gadget: PrintGadget }>(`${ADMIN_BASE_URL}/print-gadgets/${id}/yes`, token, { method: "POST", body: JSON.stringify(data) }),

  listPrintOrders: (token: string) =>
    request<{ orders: PrintOrder[] }>(`${ADMIN_BASE_URL}/print-orders`, token),

  updatePrintOrder: (token: string, id: string, data: { statut?: PrintOrderStatut; note?: string }) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/print-orders/${id}`, token, { method: "PATCH", body: JSON.stringify(data) }),

  unlinkPrintYes: (token: string, id: string) =>
    request<{ gadget: PrintGadget }>(`${ADMIN_BASE_URL}/print-gadgets/${id}/yes`, token, { method: "DELETE" }),

  listPrintReplies: (token: string, id: string) =>
    request<{ reponses: PrintReply[] }>(`${ADMIN_BASE_URL}/print-gadgets/${id}/replies`, token),

  updatePrintReply: (token: string, id: string, replyId: string, data: { publiee?: boolean; lue?: boolean }) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/print-gadgets/${id}/replies/${replyId}`, token, { method: "PATCH", body: JSON.stringify(data) }),

  deletePrintReply: (token: string, id: string, replyId: string) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/print-gadgets/${id}/replies/${replyId}`, token, { method: "DELETE" }),

  deletePaymePage: (token: string, id: string) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/payme-pages/${id}`, token, { method: "DELETE" }),

  updateUserProfile: (token: string, userId: string, fields: Record<string, string>, slug?: string) =>
    request<{ success: boolean; changed: string[] }>(`${ADMIN_BASE_URL}/users/${userId}/profile${slug ? `?slug=${encodeURIComponent(slug)}` : ""}`, token, {
      method: "PATCH",
      body: JSON.stringify(fields),
    }),

  listProspects: (token: string) => request<{ prospects: ProspectRow[] }>(`${ADMIN_BASE_URL}/prospects`, token),
  outreachSenders: (token: string) =>
    request<{ senders: OutreachSender[] }>(`${ADMIN_BASE_URL}/outreach/senders`, token),

  // Tous les comptes Mahu avec un email (comptes desactives exclus).
  outreachAllUsers: (token: string) =>
    request<{ recipients: Array<{ email: string; firstName: string; lastName: string }> }>(
      `${ADMIN_BASE_URL}/outreach/all-users`,
      token
    ),

  outreachTest: (token: string, draft: OutreachDraft, testTo: string) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/outreach/test`, token, {
      method: "POST",
      body: JSON.stringify({ ...draft, testTo }),
    }),

  outreachPreview: (token: string, draft: OutreachDraft) =>
    request<{ subject: string; html: string }>(`${ADMIN_BASE_URL}/outreach/preview`, token, {
      method: "POST",
      body: JSON.stringify(draft),
    }),

  listOutreachCampaigns: (token: string) =>
    request<{ campaigns: Array<{ campaign: OutreachCampaign; stats: OutreachStats }> }>(
      `${ADMIN_BASE_URL}/outreach/campaigns`,
      token
    ),

  createOutreachCampaign: (
    token: string,
    draft: OutreachDraft,
    recipients: Array<{ email: string; firstName: string; lastName: string }>
  ) =>
    request<{ _id: string; total: number; invalid: number; duplicates: number; unsubscribed: number }>(
      `${ADMIN_BASE_URL}/outreach/campaigns`,
      token,
      { method: "POST", body: JSON.stringify({ ...draft, recipients }) }
    ),

  getOutreachCampaign: (token: string, id: string) =>
    request<{ campaign: OutreachCampaign; recipients: OutreachRecipient[]; stats: OutreachStats; running: boolean }>(
      `${ADMIN_BASE_URL}/outreach/campaigns/${id}`,
      token
    ),

  sendOutreachCampaign: (token: string, id: string) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/outreach/campaigns/${id}/send`, token, { method: "POST" }),

  retryOutreachFailed: (token: string, id: string) =>
    request<{ success: boolean; requeued: number }>(`${ADMIN_BASE_URL}/outreach/campaigns/${id}/retry`, token, {
      method: "POST",
    }),

  deleteOutreachCampaign: (token: string, id: string) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/outreach/campaigns/${id}`, token, { method: "DELETE" }),
  listServices: (token: string) => request<{ services: ServerService[] }>(`${ADMIN_BASE_URL}/services`, token),

  setService: (token: string, id: string, on: boolean) =>
    request<{ success: boolean; state: ServerService["state"] }>(`${ADMIN_BASE_URL}/services/${id}`, token, {
      method: "POST",
      body: JSON.stringify({ on }),
    }),

  listCloudPCs: (token: string) => request<{ pcs: CloudPC[]; maxRunning: number }>(`${ADMIN_BASE_URL}/cloudpc`, token),

  createCloudPC: (token: string, data: { cardCode: string; ownerName: string; ownerEmail: string; pin: string; months: number }) =>
    request<{ pc: CloudPC }>(`${ADMIN_BASE_URL}/cloudpc`, token, { method: "POST", body: JSON.stringify(data) }),

  updateCloudPC: (token: string, id: string, data: { pin?: string; status?: CloudPC["status"]; extendMonths?: number }) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/cloudpc/${id}`, token, { method: "PATCH", body: JSON.stringify(data) }),

  stopCloudPC: (token: string, id: string) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/cloudpc/${id}/stop`, token, { method: "POST" }),

  deleteCloudPC: (token: string, id: string) =>
    request<{ success: boolean }>(`${ADMIN_BASE_URL}/cloudpc/${id}`, token, { method: "DELETE" }),
}


