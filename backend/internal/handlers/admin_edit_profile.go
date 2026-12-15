package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"regexp"
	"strings"
	"unicode/utf8"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"

	"mahu-backend/internal/db"
	"mahu-backend/internal/httpx"
	"mahu-backend/internal/middleware"
	"mahu-backend/internal/models"
)

// Champs du profil public qu'un admin peut corriger pour un client, avec leur
// longueur maximale. L'adresse du profil (URL_Profil), le mot de passe, le role
// et les modules ne sont volontairement pas modifiables par cette voie.
var adminEditableProfileFields = map[string]int{
	"Nom_Complet":        120,
	"Profession":         160,
	"Compagnie":          160,
	"Location":           200,
	"Telephone":          40,
	"Email_Public":       120,
	"Liens_Sociaux_JSON": 20000,
	"URL_Photo":          500,
	"URL_Couverture":     500,
	"Couleur_Theme":      7,
	"Paiements_JSON":     20000,
}

const adminProfileMaxLinks = 30

var (
	linkTypePattern = regexp.MustCompile(`^[a-z0-9_-]{1,24}$`)
	// Les images doivent venir du compte Cloudinary de MAHU (meme origine que
	// l'editeur de profil) : pas d'image hebergee n'importe ou.
	// Couleur du profil (boutons, liens) : uniquement #RRGGBB.
	themeColorPattern = regexp.MustCompile(`^#[0-9A-Fa-f]{6}$`)
	mahuImagePattern  = regexp.MustCompile(`^https://res\.cloudinary\.com/dl3cdiz6k/image/upload/[A-Za-z0-9_./,:-]+$`)
)

type adminProfileLink struct {
	Type  string `json:"type"`
	URL   string `json:"url"`
	Label string `json:"label"`
}

// validateAdminLinks verifie la liste des reseaux envoyee par l'admin et la
// renvoie normalisee (JSON propre, sans champ inconnu).
func validateAdminLinks(raw string) (string, error) {
	var links []adminProfileLink
	if err := json.Unmarshal([]byte(raw), &links); err != nil {
		return "", fmt.Errorf("liste de reseaux illisible")
	}
	if len(links) > adminProfileMaxLinks {
		return "", fmt.Errorf("%d reseaux maximum", adminProfileMaxLinks)
	}
	for i := range links {
		l := &links[i]
		l.Type = strings.ToLower(strings.TrimSpace(l.Type))
		l.URL = strings.TrimSpace(l.URL)
		l.Label = strings.TrimSpace(l.Label)
		if !linkTypePattern.MatchString(l.Type) {
			return "", fmt.Errorf("type de reseau invalide : %q", l.Type)
		}
		lower := strings.ToLower(l.URL)
		if !(strings.HasPrefix(lower, "https://") || strings.HasPrefix(lower, "http://") ||
			strings.HasPrefix(lower, "mailto:") || strings.HasPrefix(lower, "tel:")) || unsafeLink(l.URL) || len(l.URL) > 600 {
			return "", fmt.Errorf("lien %d invalide : il doit commencer par https://", i+1)
		}
		if utf8.RuneCountInString(l.Label) > 80 {
			return "", fmt.Errorf("nom du lien %d trop long (80 caracteres maximum)", i+1)
		}
	}
	out, _ := json.Marshal(links)
	return string(out), nil
}

// cleanAdminProfileFields checks the profile fields sent by an admin (allow
// list, length, links, images, colour...) and returns them ready for
// legacySaveProfile, with the list of keys. Shared by the profile editor and
// the creation of a carte sans compte.
func cleanAdminProfileFields(body map[string]any) (map[string]any, []string, error) {
	payload := map[string]any{}
	changed := []string{}
	for key, raw := range body {
		maxLen, allowed := adminEditableProfileFields[key]
		if !allowed {
			return nil, nil, fmt.Errorf("Champ non modifiable : %s", key)
		}
		v, isString := raw.(string)
		if !isString {
			return nil, nil, fmt.Errorf("Valeur invalide pour %s", key)
		}
		v = strings.TrimSpace(v)
		if utf8.RuneCountInString(v) > maxLen {
			return nil, nil, fmt.Errorf("%s est trop long", key)
		}
		switch key {
		case "Liens_Sociaux_JSON":
			clean, err := validateAdminLinks(v)
			if err != nil {
				return nil, nil, err
			}
			v = clean
		case "URL_Photo", "URL_Couverture":
			if v != "" && !mahuImagePattern.MatchString(v) {
				return nil, nil, fmt.Errorf("L'image doit etre envoyee depuis la console (Cloudinary MAHU)")
			}
		case "Paiements_JSON":
			clean, err := validatePayments(v)
			if err != nil {
				return nil, nil, err
			}
			v = clean
		case "Couleur_Theme":
			if v != "" && !themeColorPattern.MatchString(v) {
				return nil, nil, fmt.Errorf("Couleur invalide (format #RRGGBB)")
			}
		case "Email_Public":
			if v != "" && !publicEmailPattern.MatchString(v) {
				return nil, nil, fmt.Errorf("Email affiche invalide")
			}
		default:
			if unsafeLink(v) {
				return nil, nil, fmt.Errorf("Valeur refusee pour %s", key)
			}
		}
		payload[key] = v
		changed = append(changed, key)
	}
	return payload, changed, nil
}

// AdminUpdateUserProfile lets an admin correct a client's public profile
// (name, job, phone, displayed email, social links, photo, cover) without the
// client's password - e.g. a client asking MAHU to fix a link label. Only the
// allow-listed fields above are accepted and validated; the change goes
// through the same save path as the client's own editor (cache refresh
// included) and is written to action_logs with the admin's email.
func (d *Deps) AdminUpdateUserProfile(w http.ResponseWriter, r *http.Request, userIDHex string) {
	userID, err := primitive.ObjectIDFromHex(userIDHex)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "ID invalide")
		return
	}
	admin, ok := middleware.Admin(r)
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "Non autorise")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
	var body map[string]any
	if err := httpx.DecodeJSON(r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Donnees invalides")
		return
	}

	payload, changed, err := cleanAdminProfileFields(body)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	if len(payload) == 0 {
		httpx.WriteError(w, http.StatusBadRequest, "Rien a modifier")
		return
	}

	ctx := r.Context()
	var user models.User
	if err := db.Collection(models.UsersCollection).FindOne(ctx, bson.M{"_id": userID}).Decode(&user); err != nil {
		httpx.WriteError(w, http.StatusNotFound, "Utilisateur introuvable")
		return
	}

	target := user.ProfileURL
	if slug := r.URL.Query().Get("slug"); slug != "" && normalizeProfileSlug(slug) != normalizeProfileSlug(user.ProfileURL) {
		// Profil supplementaire du client (multi-profils).
		ep, err := ownedExtraProfile(ctx, &user, slug)
		if err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
			return
		}
		if ep == nil {
			httpx.WriteError(w, http.StatusNotFound, "Ce profil n'appartient pas a ce client")
			return
		}
		if err := saveExtraProfileFields(ctx, &user, ep, payload); err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
			return
		}
		target = ep.Slug
	} else {
		res, err := d.legacySaveProfile(ctx, payload, &user)
		if err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
			return
		}
		if res["success"] != true {
			msg, _ := res["error"].(string)
			httpx.WriteError(w, http.StatusBadRequest, msg)
			return
		}
		// Carte sans compte : le nom du compte suit le nom affiche (liste admin).
		if name, _ := payload["Nom_Complet"].(string); user.Managed && name != "" {
			_, _ = db.Collection(models.UsersCollection).UpdateOne(ctx, bson.M{"_id": user.ID},
				bson.M{"$set": bson.M{"name": name}})
		}
	}

	d.logAction(ctx, "adminUpdateUserProfile", models.LogStatusInfo,
		fmt.Sprintf("Admin %s a modifie le profil de %s (/p/%s) : %s", admin.Email, user.Email, target, strings.Join(changed, ", ")),
		admin.Email)

	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true, "changed": changed})
}

// AdminAddExtraProfile adds another public profile (multi-profils) to a
// client account, at the given address, consuming one card code - e.g. one
// account with a card per company. Paid codes are accepted here: MAHU was
// paid directly.
func (d *Deps) AdminAddExtraProfile(w http.ResponseWriter, r *http.Request, userIDHex string) {
	userID, err := primitive.ObjectIDFromHex(userIDHex)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "ID invalide")
		return
	}
	admin, ok := middleware.Admin(r)
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "Non autorise")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4<<10)
	var body struct {
		ProfileURL string `json:"profileUrl"`
		CardCode   string `json:"cardCode"`
	}
	if err := httpx.DecodeJSON(r, &body); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Donnees invalides")
		return
	}
	ctx := r.Context()
	var user models.User
	if err := db.Collection(models.UsersCollection).FindOne(ctx, bson.M{"_id": userID}).Decode(&user); err != nil {
		httpx.WriteError(w, http.StatusNotFound, "Utilisateur introuvable")
		return
	}
	res, err := d.addExtraProfile(ctx, &user, body.ProfileURL, body.CardCode, true)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	if res["success"] != true {
		msg, _ := res["error"].(string)
		httpx.WriteError(w, http.StatusBadRequest, msg)
		return
	}
	d.logAction(ctx, "adminAddExtraProfile", models.LogStatusInfo,
		fmt.Sprintf("Admin %s a ajoute le profil /p/%v au compte %s", admin.Email, res["profileUrl"], user.Email), admin.Email)
	httpx.WriteJSON(w, http.StatusOK, res)
}
