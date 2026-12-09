package handlers

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"

	"mahu-backend/internal/db"
	"mahu-backend/internal/httpx"
	"mahu-backend/internal/middleware"
	"mahu-backend/internal/models"
)

// Cartes sans compte : pour un artisan ou un commercant qui ne se sert pas
// d'internet, MAHU cree le profil public depuis /admin (numeros WhatsApp et
// d'appel, ce qu'il vend, adresse, logo, couverture, reseaux). Le client n'a
// ni email ni mot de passe : personne ne peut se connecter a ce compte, seul
// l'admin le modifie (meme editeur que pour les autres clients).

type managedProfileInput struct {
	ProfileURL string         `json:"profileUrl"`
	CardCode   string         `json:"cardCode"`
	Fields     map[string]any `json:"fields"`
}

// removeManagedAccount retire un compte a peine cree quand la suite echoue,
// pour ne pas laisser une adresse prise par un profil vide.
func removeManagedAccount(ctx context.Context, userID primitive.ObjectID) {
	_, _ = db.Collection(models.ProfilesCollection).DeleteMany(ctx, bson.M{"userId": userID})
	_, _ = db.Collection(models.UsersCollection).DeleteOne(ctx, bson.M{"_id": userID, "managed": true})
}

// AdminCreateManagedProfile cree une carte sans compte a l'adresse voulue,
// remplit son profil et, si un code de carte NFC est donne, attribue la carte.
// Les codes payants sont acceptes : MAHU a ete paye directement.
func (d *Deps) AdminCreateManagedProfile(w http.ResponseWriter, r *http.Request) {
	admin, ok := middleware.Admin(r)
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "Non autorise")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
	var in managedProfileInput
	if err := httpx.DecodeJSON(r, &in); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Donnees invalides")
		return
	}
	payload, _, err := cleanAdminProfileFields(in.Fields)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	name, _ := payload["Nom_Complet"].(string)
	if name == "" {
		httpx.WriteError(w, http.StatusBadRequest, "Le nom affiche sur la carte est obligatoire.")
		return
	}

	ctx := r.Context()
	slug := normalizeProfileSlug(in.ProfileURL)
	if problem, err := profileSlugProblem(ctx, slug); err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	} else if problem != "" {
		httpx.WriteError(w, http.StatusBadRequest, problem)
		return
	}

	code := strings.ToUpper(strings.TrimSpace(in.CardCode))
	if code != "" {
		card, err := findActivatableCard(ctx, code)
		if err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
			return
		}
		if card == nil {
			httpx.WriteError(w, http.StatusBadRequest, "Code de carte inconnu, deja utilise ou desactive.")
			return
		}
	}

	now := time.Now()
	email := models.ManagedEmail(slug)
	user := models.User{
		ID:               primitive.NewObjectID(),
		Email:            email,
		Name:             name,
		Role:             models.RoleEntreprise,
		ProfileURL:       slug,
		NfcCardIDs:       []string{},
		OnboardingStatus: models.OnboardingCompleted,
		Managed:          true,
		CreatedAt:        now,
		UpdatedAt:        now,
	}
	if _, err := db.Collection(models.UsersCollection).InsertOne(ctx, user); err != nil {
		if mongo.IsDuplicateKeyError(err) {
			httpx.WriteError(w, http.StatusBadRequest, "Cette adresse est deja utilisee.")
			return
		}
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	// Formulaire de contact masque : personne ne lirait les messages par email.
	profile := models.Profile{
		ID:               primitive.NewObjectID(),
		UserID:           user.ID,
		Email:            email,
		LiensSociauxJSON: "[]",
		LeadCaptureActif: "NON",
		ServicesJSON:     "[]",
		CreatedAt:        now,
		UpdatedAt:        now,
	}
	if _, err := db.Collection(models.ProfilesCollection).InsertOne(ctx, profile); err != nil {
		removeManagedAccount(ctx, user.ID)
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	// Champs du profil : meme chemin que l'editeur admin (cache compris).
	res, err := d.legacySaveProfile(ctx, payload, &user)
	if err != nil || res["success"] != true {
		removeManagedAccount(ctx, user.ID)
		msg, _ := res["error"].(string)
		if msg == "" {
			httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
			return
		}
		httpx.WriteError(w, http.StatusBadRequest, msg)
		return
	}

	if code != "" {
		// Garde sur le proprietaire vide : si la carte vient d'etre prise
		// ailleurs, on annule tout.
		upd, err := db.Collection(models.PhysicalCardsCollection).UpdateOne(ctx,
			bson.M{"codeCarte": code, "emailProprietaire": bson.M{"$in": []any{"", nil}}},
			bson.M{"$set": bson.M{"emailProprietaire": email, "dateActivation": now, "statut": models.CardStatusActive}})
		if err != nil || upd.ModifiedCount == 0 {
			removeManagedAccount(ctx, user.ID)
			_ = db.InvalidateCache(ctx, profileCacheKey(slug))
			httpx.WriteError(w, http.StatusBadRequest, "Ce code de carte vient d'etre utilise : rien n'a ete cree.")
			return
		}
	}

	detail := fmt.Sprintf("Admin %s a cree la carte sans compte /p/%s (%s)", admin.Email, slug, name)
	if code != "" {
		detail += ", carte " + code
	}
	d.logAction(ctx, "adminCreateManagedProfile", models.LogStatusInfo, detail, admin.Email)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true, "userId": user.ID.Hex(), "profileUrl": slug})
}
