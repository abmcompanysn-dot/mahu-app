package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

const UsersCollection = "users"

type Provider struct {
	Provider    string `bson:"provider" json:"provider"`
	ProviderUID string `bson:"providerUid" json:"providerUid"`
}

type User struct {
	ID        primitive.ObjectID `bson:"_id,omitempty" json:"_id"`
	Email     string             `bson:"email" json:"email"`
	Name      string             `bson:"name" json:"name"`
	PhotoURL  string             `bson:"photoURL" json:"photoURL"`
	Role      string             `bson:"role" json:"role"`
	Providers []Provider         `bson:"providers" json:"providers"`

	// Legacy (email/password) account fields, migrated from the AppScript
	// "Utilisateurs" sheet. PasswordHash is empty for social-auth-only users.
	PasswordHash         string     `bson:"passwordHash,omitempty" json:"-"`
	EnterpriseID         string     `bson:"enterpriseId,omitempty" json:"enterpriseId,omitempty"`
	ProfileURL           string     `bson:"profileUrl,omitempty" json:"profileUrl,omitempty"`
	ProfileURL2          string     `bson:"profileUrl2,omitempty" json:"profileUrl2,omitempty"`
	ProfileURL3          string     `bson:"profileUrl3,omitempty" json:"profileUrl3,omitempty"`
	NfcCardIDs           []string   `bson:"nfcCardIds,omitempty" json:"nfcCardIds,omitempty"`
	OnboardingStatus     string     `bson:"onboardingStatus,omitempty" json:"onboardingStatus,omitempty"`
	ResetToken           string     `bson:"resetToken,omitempty" json:"-"`
	ResetTokenExpiration *time.Time `bson:"resetTokenExpiration,omitempty" json:"-"`
	// Compte cree par l'equipe avec un mot de passe provisoire : le client doit
	// le changer a sa premiere connexion (voir legacyChangePassword).
	MustChangePassword bool `bson:"mustChangePassword,omitempty" json:"-"`

	// Disabled accounts are rejected at login (all paths - password, social,
	// biometric) but keep their data, unlike a delete.
	Disabled bool `bson:"disabled,omitempty" json:"disabled,omitempty"`

	// Les jetons emis avant cette date sont refuses : mis a jour quand le mot
	// de passe change (client, oubli, admin) ou quand le compte est desactive,
	// pour couper les sessions deja ouvertes (jetons valables 30 jours).
	SessionsValidAfter *time.Time `bson:"sessionsValidAfter,omitempty" json:"-"`

	// Blank card activation (handlers/profile_claim.go): the admin confirms
	// each one by email; unconfirmed after the deadline, the account is
	// disabled and its public profile hidden.
	BlankCardApproval string     `bson:"blankCardApproval,omitempty" json:"blankCardApproval,omitempty"`
	BlankCardDeadline *time.Time `bson:"blankCardDeadline,omitempty" json:"blankCardDeadline,omitempty"`
	BlankCardToken    string     `bson:"blankCardToken,omitempty" json:"-"`

	// Mode IA (/ai) is hidden from the dashboard and its API endpoints
	// rejected until an admin explicitly enables it per user - controlled
	// rollout rather than open to everyone by default.
	AiEnabled bool `bson:"aiEnabled,omitempty" json:"aiEnabled,omitempty"`

	// Prise de rendez-vous sur le profil public : fermee tant qu'un admin ne
	// l'a pas activee pour ce compte (handlers/rendezvous.go).
	RdvEnabled bool `bson:"rdvEnabled,omitempty" json:"rdvEnabled,omitempty"`

	// Carte sans compte (artisan, commercant qui ne se sert pas d'internet) :
	// MAHU cree le profil dans /admin et seul l'admin le modifie. Pas de mot de
	// passe, aucune connexion possible (mot de passe, Google, carte biometrique),
	// et l'email est une adresse technique ManagedEmail qui ne recoit rien.
	Managed bool `bson:"managed,omitempty" json:"managed,omitempty"`

	CreatedAt time.Time `bson:"createdAt" json:"createdAt"`
	UpdatedAt time.Time `bson:"updatedAt" json:"updatedAt"`
}

const (
	RoleEntreprise = "Entreprise"
	RoleEmploye    = "Employe"
	RoleRevendeur  = "Revendeur"
	RoleAdmin      = "Admin"
)

const (
	OnboardingStarted   = "ONBOARDING_STARTED"
	OnboardingCompleted = "COMPLETED"
)

func (u *User) IDHex() string {
	return u.ID.Hex()
}

// SessionValid dit si un jeton emis a issuedAt est encore accepte pour ce compte.
func (u *User) SessionValid(issuedAt time.Time) bool {
	if u.Disabled || u.Managed {
		return false
	}
	if u.SessionsValidAfter != nil && issuedAt.Before(u.SessionsValidAfter.Truncate(time.Second)) {
		return false
	}
	return true
}

// ManagedEmailDomain : domaine des emails techniques des cartes sans compte.
// Le domaine de premier niveau .invalid est reserve (RFC 2606) : aucune boite
// ne peut exister derriere, et emailutil n'y envoie jamais rien.
const ManagedEmailDomain = "carte-sans-compte.invalid"

// ManagedEmail est l'email technique (unique) d'une carte sans compte.
func ManagedEmail(slug string) string { return slug + "@" + ManagedEmailDomain }

// RevokeSessionsNow : valeur a enregistrer dans sessionsValidAfter (a la seconde,
// comme le champ iat des jetons).
func RevokeSessionsNow() time.Time { return time.Now().Truncate(time.Second) }
