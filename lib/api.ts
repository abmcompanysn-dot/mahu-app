// Configuration pour Google AppScript - v6 (production ready, no cache)
// Toutes les requetes passent par le proxy /api/appscript pour eviter CORS
// Ne jamais appeler APPSCRIPT_URL directement depuis le client
const API_PROXY_URL = "/api/appscript"

// Types supplementaires pour la compatibilite
export interface UserProfile {
  firstName?: string
  lastName?: string
  title?: string
  company?: string
  bio?: string
  location?: string
  username?: string
  profilePicture?: string
  socialLinks?: Array<{ type: string; label: string; url: string }>
}

export interface UserStats {
  totalViews?: number
  viewsChange?: string
  totalClicks?: number
  clicksChange?: string
  contactsGenerated?: number
  contactsChange?: string
  conversionRate?: string
  conversionChange?: string
  weeklyViews?: number
}

export interface Activity {
  id: string
  type: string
  text: string
  time: string
  timestamp: string
}

// Types pour l'API
export interface User {
  ID_Unique: string
  Email: string
  Role: string
  URL_Profil: string
  Onboarding_Status: string
}

export interface Profile {
  ID_Utilisateur: string
  Email: string
  Nom_Complet: string
  Telephone: string
  Profession: string
  Compagnie: string
  Location: string
  URL_Photo: string
  URL_Couverture: string
  Liens_Sociaux_JSON: string
  Lead_Capture_Actif: string
  Mode_Confidentiel?: string
  /** Email affiche sur la carte publique ; vide = email du compte. */
  Email_Public?: string
  /** Moyens de paiement de la page /pay (carte MAHU PAYME), voir lib/payments.ts. */
  Paiements_JSON?: string
  Services_JSON: string
  Mise_En_Page: string
  Couleur_Theme: string
  Cacher_Marque: string
  Langue: string
}

export interface SocialLink {
  type: string
  url: string
  label?: string
}

export interface Contact {
  id: string
  name: string
  email: string
  phone?: string
  message?: string
  date: string
}

export interface DashboardData {
  profile: Profile
  profileUrl: string
  stats: {
    views: number
    viewsTrend: string
    leads: number
    leadsTrend: string
    shares: number
  }
  recentActivity: Array<{
    date: string
    source: string
  }>
  leads: Contact[]
  documents: Array<{
    ID_Document: string
    Type: string
    Nom: string
    URL: string
  }>
  employees?: Array<{
    email: string
    name: string
    profileUrl: string
  }>
  enterpriseInfo?: {
    companyName: string
    logo: string
  }
}

export interface ApiResponse<T = unknown> {
  success: boolean
  message?: string
  error?: string
  token?: string
  newUser?: boolean
  role?: string
  // loginUser : mot de passe provisoire, a changer avant le tableau de bord
  mustChangePassword?: boolean
  // For getDashboardData response
  profile?: Profile
  profileUrl?: string
  stats?: DashboardData['stats']
  recentActivity?: DashboardData['recentActivity']
  leads?: Contact[]
  documents?: DashboardData['documents']
  employees?: DashboardData['employees']
  enterpriseInfo?: DashboardData['enterpriseInfo']
  data?: T
}

// Rendez-vous (voir backend/internal/handlers/rendezvous.go). Heures de Dakar.
export interface RdvPlage { weekday: number; start: string; end: string }
export interface RdvConfig {
  plages: RdvPlage[]
  pauseStart: string
  pauseEnd: string
  minutes: number
  prevenance: number
  joursAvance: number
  lieu: string
  note: string
}
export interface RdvJour { date: string; label: string; creneaux: string[] }
export interface RdvSlotsResponse {
  success: boolean
  error?: string
  jours?: RdvJour[]
  minutes?: number
  lieu?: string
  note?: string
}
export interface RdvItem {
  id: string
  date: string
  heure: string
  quand: string
  minutes: number
  nom: string
  telephone: string
  email?: string
  entreprise?: string
  motif?: string
  statut: "en_attente" | "confirme" | "annule"
  whatsapp?: string
  createdAt: string
}

// Fonction helper pour appeler l'API AppScript via le proxy Next.js
export async function callAppScript<T = unknown>(
  action: string,
  data: Record<string, unknown> = {},
  token?: string
): Promise<ApiResponse<T>> {
  try {
    const payload: Record<string, unknown> = {
      action,
      ...data,
    }
    
    if (token) {
      payload.token = token
    }

    const response = await fetch(API_PROXY_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    })

    const result = await response.json()
    return result as ApiResponse<T>
  } catch (error) {
    console.error("[v0] Erreur API:", error)
    return { success: false, error: "Erreur de connexion au serveur" }
  }
}

// Fonction pour les requetes GET (getProfileData) via le proxy
export async function callAppScriptGet<T = unknown>(
  action: string,
  params: Record<string, string> = {}
): Promise<T> {
  try {
    const url = new URL(API_PROXY_URL, window.location.origin)
    url.searchParams.append('action', action)
    Object.entries(params).forEach(([key, value]) => {
      url.searchParams.append(key, value)
    })

    const response = await fetch(url.toString(), {
      method: "GET",
    })

    const result = await response.json()
    return result as T
  } catch (error) {
    console.error("[v0] Erreur API GET:", error)
    throw error
  }
}

// API Functions adaptees au code AppScript fourni
export const api = {
  // Auth
  login: (email: string, password: string) =>
    callAppScript("loginUser", { email, password }),
  
  register: (email: string, password: string, cardCode?: string, profileUrl?: string) =>
    callAppScript("registerUser", { email, password, cardCode, profileUrl }),

  // Carte vierge : creation du compte sur l'adresse imprimee de la carte.
  activateBlankCard: (data: {
    profileUrl: string
    nomComplet: string
    profession: string
    compagnie: string
    telephone: string
    email: string
    password: string
    leadCapture: "OUI" | "NON"
    liensSociaux: { type: string; url: string }[]
  }) => callAppScript("activateBlankCard", data),

  // Lien Confirmer / Refuser de l'e-mail envoye a Mahu pour chaque carte vierge activee.
  reviewBlankCard: (token: string, decision: "confirmer" | "refuser") =>
    callAppScript<never>("reviewBlankCard", { token, decision }) as Promise<{
      success: boolean
      decision?: string
      email?: string
      profileUrl?: string
      error?: string
    }>,

  // Adresse de profil libre ? (page d'un profil pas encore active, inscription)
  checkProfileAvailability: (profileUrl: string) =>
    callAppScript<never>("checkProfileAvailability", { profileUrl }) as Promise<{
      success: boolean
      available?: boolean
      blankCard?: boolean
      reason?: string
      profileUrl?: string
      error?: string
    }>,
  
  forgotPassword: (email: string) =>
    callAppScript("forgotPassword", { email }),
  
  resetPassword: (token: string, newPassword: string) =>
    callAppScript("resetPassword", { token, newPassword }),

  changePassword: (token: string, currentPassword: string, newPassword: string) =>
    callAppScript("changePassword", { currentPassword, newPassword }, token),
  
  logout: (token: string) =>
    callAppScript("logout", {}, token),
  
  // Dashboard
  getDashboardData: (token: string) =>
    callAppScript<DashboardData>("getDashboardData", {}, token),
  
  // Profile
  saveProfile: (token: string, data: Partial<Profile>) =>
    callAppScript("saveProfile", data, token),
  
  // Multi-profils : un compte, plusieurs profils publics (un code de carte par profil en plus).
  listMyProfiles: (token: string) =>
    callAppScript<never>("listMyProfiles", {}, token) as Promise<{
      success: boolean
      profiles?: Array<{ profileUrl: string; name: string; primary: boolean; views: number }>
      error?: string
    }>,

  addExtraProfile: (token: string, profileUrl: string, cardCode: string) =>
    callAppScript<never>("addExtraProfile", { profileUrl, cardCode }, token) as Promise<{
      success: boolean
      profileUrl?: string
      error?: string
    }>,

  getExtraProfile: (token: string, profileUrl: string) =>
    callAppScript<never>("getExtraProfile", { profileUrl }, token) as Promise<{
      success: boolean
      profile?: Profile
      error?: string
    }>,

  saveExtraProfile: (token: string, profileUrl: string, data: Partial<Profile>) =>
    callAppScript("saveExtraProfile", { ...data, profileUrl }, token),

  saveProfileImage: (token: string, data: { imageBase64: string; type: 'photo' | 'cover' }) =>
    callAppScript("saveProfileImage", { 
      imageType: data.type === 'photo' ? 'picture' : 'cover',
      imageUrl: data.imageBase64
    }, token),
  
  // Page MAHU PAYME : organisation creee par MAHU, sinon profil du client
  getPaymeData: (profileUrl: string) =>
    callAppScriptGet<Record<string, unknown> & { error?: string }>("getPaymeData", { user: profileUrl }),

  getPublicProfile: (profileUrl: string) =>
    callAppScriptGet<Profile & { error?: string }>("getProfileData", { user: profileUrl }),
  
  // Contacts / Leads
  handleLeadCapture: (data: { profileUrl: string; name: string; contact: string; message?: string; rating?: number; source?: "Portfolio" }) =>
    callAppScript("handleLeadCapture", data),
  
  // Reponse en texte CSV brut (pas le format JSON des autres actions).
  exportLeadsAsCSV: async (token: string): Promise<string> => {
    const response = await fetch(API_PROXY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "exportLeadsAsCSV", token }),
    })
    const text = await response.text()
    if (!response.ok || text.trimStart().startsWith("{")) throw new Error("Export impossible")
    return text
  },

  deleteProspects: (token: string, prospectIds: string[]) =>
    callAppScript("deleteProspects", { prospectIds }, token),
  
  // Documents
  saveDocument: (token: string, data: { type: string; name: string; url: string }) =>
    callAppScript("saveDocument", data, token),
  
  deleteDocument: (token: string, docId: string) =>
    callAppScript("deleteDocument", { docId }, token),
  
  // Analytics
  trackView: (profileUrl: string, source: string = 'Lien') =>
    callAppScript("trackView", { profileUrl, source }),
  
  // Module state
  setModuleState: (token: string, moduleName: string, isEnabled: boolean) =>
    callAppScript("setModuleState", { moduleName, isEnabled }, token),
  
  // Onboarding
  updateOnboardingData: (token: string, data: Record<string, unknown>) =>
    callAppScript("updateOnboardingData", data, token),
  
  // NFC
  linkNfcCard: (token: string, nfcId: string) =>
    callAppScript("linkNfcCard", { nfcId }, token),
  
  // Enterprise
  createEmployee: (token: string, data: { email: string; password: string; name: string }) =>
    callAppScript("createEmployee", data, token),
  
  deleteEmployee: (token: string, email: string) =>
    callAppScript("deleteEmployee", { email }, token),
  
  saveEnterpriseInfo: (token: string, data: { name: string; phone: string; address: string }) =>
    callAppScript("saveEnterpriseInfo", data, token),

  getTeamCards: (token: string) =>
    callAppScript("getTeamCards", {}, token),

  // Rendez-vous (option ouverte par l'admin, compte par compte)
  getRdvSlots: (profileUrl: string) =>
    callAppScript("getRdvSlots", { profileUrl }) as Promise<RdvSlotsResponse>,
  bookRdv: (data: { profileUrl: string; date: string; heure: string; nom: string; telephone: string; entreprise?: string; email?: string; motif?: string }) =>
    callAppScript("bookRdv", data) as Promise<{ success: boolean; error?: string; quand?: string }>,
  getRdvConfig: (token: string) =>
    callAppScript("getRdvConfig", {}, token) as Promise<{ success: boolean; error?: string; configure?: boolean; config?: RdvConfig; profileUrl?: string }>,
  saveRdvConfig: (token: string, config: RdvConfig) =>
    callAppScript("saveRdvConfig", { ...config }, token),
  listRdv: (token: string, scope: "avenir" | "passes") =>
    callAppScript("listRdv", { scope }, token) as Promise<{ success: boolean; error?: string; rendezVous?: RdvItem[] }>,
  updateRdvStatus: (token: string, id: string, statut: "confirme" | "annule") =>
    callAppScript("updateRdvStatus", { id, statut }, token),

  updateProspectStatus: (token: string, prospectId: string, statut: "nouveau" | "a_rappeler" | "ignore") =>
    callAppScript("updateProspectStatus", { prospectId, statut }, token),

  getTeamProspects: (token: string) =>
    callAppScript("getTeamProspects", {}, token),
  
  // Support
  // Champs attendus par legacyContactSupport : email, phone, subject, message.
  contactSupport: (token: string | null, data: { email: string; subject: string; message: string; phone?: string }) =>
    token ? callAppScript("contactSupport", data, token) : callAppScript("contactSupport", data),
}

// Alias pour compatibilite avec les composants existants
export const mahuApi = {
  login: api.login,
  register: api.register,
  resetPassword: (email: string) => api.forgotPassword(email),
  
  getProfile: async (userId: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('mahu_token') : null
    if (!token) return { success: false, data: null }
    const result = await api.getDashboardData(token)
    if (result.success && result.profile) {
      const profile = result.profile
      return {
        success: true,
        data: {
          firstName: profile.Nom_Complet?.split(' ')[0] || '',
          lastName: profile.Nom_Complet?.split(' ').slice(1).join(' ') || '',
          title: profile.Profession,
          company: profile.Compagnie,
          bio: '',
          location: profile.Location,
          username: result.profileUrl,
          profilePicture: profile.URL_Photo,
          socialLinks: JSON.parse(profile.Liens_Sociaux_JSON || '[]'),
        } as UserProfile
      }
    }
    return { success: false, data: null }
  },
  
  getStats: async (userId: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('mahu_token') : null
    if (!token) return { success: false, data: null }
    const result = await api.getDashboardData(token)
    if (result.success && result.stats) {
      return {
        success: true,
        data: {
          totalViews: result.stats.views || 0,
          viewsChange: result.stats.viewsTrend || '+0%',
          totalClicks: 0,
          clicksChange: '+0%',
          contactsGenerated: result.stats.leads || 0,
          contactsChange: result.stats.leadsTrend || '+0%',
          conversionRate: '0%',
          conversionChange: '+0%',
          weeklyViews: result.stats.views || 0,
        } as UserStats
      }
    }
    return { success: false, data: null }
  },
  
  getActivities: async (userId: string, limit: number = 5) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('mahu_token') : null
    if (!token) return { success: false, data: [] }
    const result = await api.getDashboardData(token)
    if (result.success && result.recentActivity) {
      const activities: Activity[] = result.recentActivity.slice(0, limit).map((act, idx) => ({
        id: String(idx),
        type: 'view',
        text: `Vue depuis ${act.source}`,
        time: act.date,
        timestamp: act.date,
      }))
      return { success: true, data: activities }
    }
    return { success: false, data: [] }
  },
}
