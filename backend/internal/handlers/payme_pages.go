package handlers

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"

	"mahu-backend/internal/db"
	"mahu-backend/internal/httpx"
	"mahu-backend/internal/middleware"
	"mahu-backend/internal/models"
)

// Pages MAHU PAYME d'organisation : creees par MAHU dans /admin pour une
// eglise, une association ou une entreprise qui n'a pas de compte. Elles
// passent avant les profils sur /pay/<adresse> ; une adresse prise par l'une
// ne peut pas etre prise par l'autre (voir profileSlugProblem).

func findPaymePage(ctx context.Context, slug string) (*models.PaymePage, error) {
	var p models.PaymePage
	err := db.Collection(models.PaymePagesCollection).FindOne(ctx, bson.M{"slug": normalizeProfileSlug(slug)}).Decode(&p)
	if err == mongo.ErrNoDocuments {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &p, nil
}

// paymePageToMap rend une page d'organisation avec les memes noms de champs
// qu'un profil, pour que la page /pay affiche les deux de la meme facon.
func paymePageToMap(p *models.PaymePage) map[string]any {
	return map[string]any{
		"Compagnie":      p.Nom,
		"Nom_Complet":    p.SousTitre,
		"URL_Photo":      p.URLPhoto,
		"Couleur_Theme":  p.CouleurTheme,
		"Paiements_JSON": p.PaiementsJSON,
		"URL_Profil":     p.Slug,
		"Organisation":   true,
	}
}

// legacyGetPaymeData est la lecture publique de /pay/<adresse> : la page
// d'organisation si elle existe, sinon le profil du client.
func (d *Deps) legacyGetPaymeData(ctx context.Context, slug string) (map[string]any, error) {
	slug = normalizeProfileSlug(slug)
	if slug == "" {
		return map[string]any{"error": "Adresse manquante."}, nil
	}
	page, err := findPaymePage(ctx, slug)
	if err != nil {
		return nil, err
	}
	if page != nil {
		return paymePageToMap(page), nil
	}
	return d.legacyGetProfileData(ctx, slug)
}

type paymePageInput struct {
	Slug          *string `json:"slug"`
	Nom           *string `json:"nom"`
	SousTitre     *string `json:"sousTitre"`
	URLPhoto      *string `json:"urlPhoto"`
	CouleurTheme  *string `json:"couleurTheme"`
	PaiementsJSON *string `json:"paiementsJson"`
}

// apply verifie les champs envoyes et les copie dans page. L'adresse n'est
// lue qu'a la creation.
func (in *paymePageInput) apply(page *models.PaymePage) error {
	text := func(v *string, max int, label string, target *string) error {
		if v == nil {
			return nil
		}
		s := strings.TrimSpace(*v)
		if utf8.RuneCountInString(s) > max {
			return fmt.Errorf("%s trop long (%d caracteres maximum)", label, max)
		}
		if unsafeLink(s) {
			return fmt.Errorf("valeur refusee pour %s", label)
		}
		*target = s
		return nil
	}
	if err := text(in.Nom, 120, "nom", &page.Nom); err != nil {
		return err
	}
	if err := text(in.SousTitre, 160, "sous-titre", &page.SousTitre); err != nil {
		return err
	}
	if in.URLPhoto != nil {
		v := strings.TrimSpace(*in.URLPhoto)
		if v != "" && !mahuImagePattern.MatchString(v) {
			return fmt.Errorf("l'image doit etre envoyee depuis la console (Cloudinary MAHU)")
		}
		page.URLPhoto = v
	}
	if in.CouleurTheme != nil {
		v := strings.TrimSpace(*in.CouleurTheme)
		if v != "" && !themeColorPattern.MatchString(v) {
			return fmt.Errorf("couleur invalide (format #RRGGBB)")
		}
		page.CouleurTheme = v
	}
	if in.PaiementsJSON != nil {
		clean, err := validatePayments(*in.PaiementsJSON)
		if err != nil {
			return err
		}
		page.PaiementsJSON = clean
	}
	if page.Nom == "" {
		return fmt.Errorf("le nom de l'organisation est obligatoire")
	}
	return nil
}

func (d *Deps) AdminListPaymePages(w http.ResponseWriter, r *http.Request) {
	cursor, err := db.Collection(models.PaymePagesCollection).Find(r.Context(), bson.M{},
		options.Find().SetSort(bson.D{{Key: "createdAt", Value: -1}}).SetLimit(500))
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	pages := []models.PaymePage{}
	if err := cursor.All(r.Context(), &pages); err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"pages": pages})
}

func (d *Deps) AdminCreatePaymePage(w http.ResponseWriter, r *http.Request) {
	admin, ok := middleware.Admin(r)
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "Non autorise")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
	var in paymePageInput
	if err := httpx.DecodeJSON(r, &in); err != nil || in.Slug == nil {
		httpx.WriteError(w, http.StatusBadRequest, "Donnees invalides")
		return
	}
	ctx := r.Context()
	slug := normalizeProfileSlug(*in.Slug)
	if problem, err := profileSlugProblem(ctx, slug); err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	} else if problem != "" {
		httpx.WriteError(w, http.StatusBadRequest, problem)
		return
	}
	now := time.Now()
	page := models.PaymePage{ID: primitive.NewObjectID(), Slug: slug, PaiementsJSON: "[]", CreatedBy: admin.Email, CreatedAt: now, UpdatedAt: now}
	if err := in.apply(&page); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	if _, err := db.Collection(models.PaymePagesCollection).InsertOne(ctx, page); err != nil {
		if mongo.IsDuplicateKeyError(err) {
			httpx.WriteError(w, http.StatusBadRequest, "Cette adresse est deja utilisee.")
			return
		}
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	d.logAction(ctx, "adminCreatePaymePage", models.LogStatusInfo,
		fmt.Sprintf("Admin %s a cree la page PAYME /pay/%s (%s)", admin.Email, slug, page.Nom), admin.Email)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true, "page": page})
}

func (d *Deps) AdminUpdatePaymePage(w http.ResponseWriter, r *http.Request, idHex string) {
	admin, ok := middleware.Admin(r)
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "Non autorise")
		return
	}
	id, err := primitive.ObjectIDFromHex(idHex)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "ID invalide")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
	var in paymePageInput
	if err := httpx.DecodeJSON(r, &in); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Donnees invalides")
		return
	}
	in.Slug = nil // l'adresse ne change pas (elle est programmee dans les cartes)
	ctx := r.Context()
	var page models.PaymePage
	if err := db.Collection(models.PaymePagesCollection).FindOne(ctx, bson.M{"_id": id}).Decode(&page); err != nil {
		httpx.WriteError(w, http.StatusNotFound, "Page introuvable")
		return
	}
	if err := in.apply(&page); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	page.UpdatedAt = time.Now()
	if _, err := db.Collection(models.PaymePagesCollection).UpdateOne(ctx, bson.M{"_id": id}, bson.M{"$set": bson.M{
		"nom": page.Nom, "sousTitre": page.SousTitre, "urlPhoto": page.URLPhoto, "couleurTheme": page.CouleurTheme,
		"paiementsJson": page.PaiementsJSON, "updatedAt": page.UpdatedAt,
	}}); err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	d.logAction(ctx, "adminUpdatePaymePage", models.LogStatusInfo,
		fmt.Sprintf("Admin %s a modifie la page PAYME /pay/%s", admin.Email, page.Slug), admin.Email)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true, "page": page})
}

func (d *Deps) AdminDeletePaymePage(w http.ResponseWriter, r *http.Request, idHex string) {
	admin, ok := middleware.Admin(r)
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "Non autorise")
		return
	}
	id, err := primitive.ObjectIDFromHex(idHex)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "ID invalide")
		return
	}
	ctx := r.Context()
	var page models.PaymePage
	if err := db.Collection(models.PaymePagesCollection).FindOneAndDelete(ctx, bson.M{"_id": id}).Decode(&page); err != nil {
		httpx.WriteError(w, http.StatusNotFound, "Page introuvable")
		return
	}
	d.logAction(ctx, "adminDeletePaymePage", models.LogStatusInfo,
		fmt.Sprintf("Admin %s a supprime la page PAYME /pay/%s (%s)", admin.Email, page.Slug, page.Nom), admin.Email)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true})
}
