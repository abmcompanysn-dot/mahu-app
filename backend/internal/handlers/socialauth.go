package handlers

import (
	"net/http"
	"strings"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"

	"mahu-backend/internal/authutil"
	"mahu-backend/internal/db"
	"mahu-backend/internal/httpx"
	"mahu-backend/internal/models"
)

var allowedProviders = map[string]bool{
	"google.com":   true,
	"facebook.com": true,
}

type socialLoginRequest struct {
	IDToken string `json:"idToken"`
}

func (d *Deps) SocialLogin(w http.ResponseWriter, r *http.Request) {
	var req socialLoginRequest
	if err := httpx.DecodeJSON(r, &req); err != nil || strings.TrimSpace(req.IDToken) == "" {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid payload"})
		return
	}

	ctx := r.Context()
	decoded, err := d.FirebaseAuth.VerifyIDToken(ctx, req.IDToken)
	if err != nil {
		httpx.WriteJSON(w, http.StatusUnauthorized, map[string]any{"success": false, "error": "Jeton Firebase invalide ou expire"})
		return
	}

	provider := decoded.Firebase.SignInProvider
	if provider == "" || !allowedProviders[provider] {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Fournisseur de connexion non supporte"})
		return
	}

	email, _ := decoded.Claims["email"].(string)
	if email == "" {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Aucun email associe a ce compte"})
		return
	}
	email = strings.ToLower(email)
	// Google confirme toujours l'email : on refuse un email non verifie, sinon
	// n'importe qui pourrait se faire passer pour le proprietaire d'un compte.
	if verified, _ := decoded.Claims["email_verified"].(bool); provider == "google.com" && !verified {
		httpx.WriteJSON(w, http.StatusForbidden, map[string]any{"success": false, "error": "Email Google non verifie"})
		return
	}

	col := db.Collection(models.UsersCollection)

	var user models.User
	err = col.FindOne(ctx, bson.M{"email": email}).Decode(&user)

	if err == mongo.ErrNoDocuments {
		// Google only signs in existing accounts: creating one here would
		// skip the card code / deposit required by every signup (see
		// legacyRegisterUser and CreateDepositCheckout).
		httpx.WriteJSON(w, http.StatusForbidden, map[string]any{
			"success": false,
			"error":   "Aucun compte Mahu avec cet email. Creez d'abord votre compte (code de carte ou commande), puis connectez-vous avec Google.",
		})
		return
	} else if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": "Erreur serveur"})
		return
	} else {
		hasProvider := false
		for _, p := range user.Providers {
			if p.Provider == provider && p.ProviderUID == decoded.UID {
				hasProvider = true
				break
			}
		}
		if !hasProvider && d.Env.IsSuperAdmin(email) {
			// Compte avec droits staff : pas de rattachement automatique d'un
			// nouveau compte Google/Facebook, connexion par mot de passe.
			httpx.WriteJSON(w, http.StatusForbidden, map[string]any{"success": false, "error": "Connectez-vous avec votre mot de passe."})
			return
		}
		if !hasProvider {
			user.Providers = append(user.Providers, models.Provider{Provider: provider, ProviderUID: decoded.UID})
			_, err := col.UpdateOne(ctx, bson.M{"_id": user.ID}, bson.M{"$set": bson.M{
				"providers": user.Providers,
				"updatedAt": time.Now(),
			}})
			if err != nil {
				httpx.WriteJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": "Erreur serveur"})
				return
			}
		}
	}

	if user.Disabled {
		httpx.WriteJSON(w, http.StatusForbidden, map[string]any{"success": false, "error": "Ce compte a ete desactive"})
		return
	}
	if user.Managed {
		httpx.WriteJSON(w, http.StatusForbidden, map[string]any{"success": false, "error": "Ce profil est gere par MAHU : il n'a pas d'acces en ligne"})
		return
	}

	token, err := authutil.SignUserToken(d.Env.JWTSecret, user.ID.Hex(), user.Email, user.Role)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": "Erreur serveur"})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"token":   token,
		"role":    user.Role,
		"newUser": false,
	})
}
