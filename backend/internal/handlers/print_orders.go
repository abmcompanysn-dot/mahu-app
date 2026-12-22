package handlers

import (
	"errors"
	"fmt"
	"html"
	"log"
	"net/http"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo/options"

	"mahu-backend/internal/db"
	"mahu-backend/internal/httpx"
	"mahu-backend/internal/models"
	"mahu-backend/internal/notify"
)

// Commandes MAHU Emotion+ passees depuis /emotion. Le visiteur choisit ses
// articles et laisse son nom et son numero ; les photos arrivent ensuite sur
// WhatsApp avec le numero de commande. Les prix viennent d'ici, jamais du
// navigateur : un prix nil se fait sur devis.

type printArticle struct {
	nom  string
	prix *int
}

func prixFCFA(n int) *int { return &n }

// printCatalogue suit PRINT_ITEMS de lib/print.ts.
var printCatalogue = map[string]printArticle{
	"amour":    {"Tableau d'amour", nil},
	"duo":      {"Deux tableaux, un pour chacun", nil},
	"union":    {"Tableau d'union", nil},
	"mug":      {"Mug simple", prixFCFA(3500)},
	"mugqr":    {"Mug avec QR code", prixFCFA(5000)},
	"cartes":   {"Jeu de cartes", prixFCFA(6500)},
	"cartesqr": {"Jeu de cartes avec QR code", nil},
	"dames":    {"Jeu de dames", prixFCFA(10000)},
	"ludo":     {"Jeu de ludo", nil},
}

const (
	printOrderMaxLignes   = 10
	printOrderMaxQuantite = 50
)

var printOrderStatuts = map[string]bool{
	models.PrintOrderNouvelle: true, models.PrintOrderConfirmee: true,
	models.PrintOrderLivree: true, models.PrintOrderAnnulee: true,
}

type printOrderInput struct {
	Lignes []struct {
		Article  string `json:"article"`
		Quantite int    `json:"quantite"`
	} `json:"lignes"`
	Nom       string `json:"nom"`
	Telephone string `json:"telephone"`
	Ville     string `json:"ville"`
	Date      string `json:"date"`
	Message   string `json:"message"`
	// Site est un champ invisible : seuls les robots le remplissent.
	Site string `json:"site"`
}

// cleanPhone garde les chiffres, un + au debut et les espaces ; 8 a 15 chiffres.
func cleanPhone(s string) (string, bool) {
	s = strings.TrimSpace(s)
	digits := 0
	for i, r := range s {
		switch {
		case unicode.IsDigit(r) && r < utf8.RuneSelf:
			digits++
		case r == '+' && i == 0, r == ' ', r == '.', r == '-':
		default:
			return "", false
		}
	}
	return s, digits >= 8 && digits <= 15
}

// buildPrintOrder verifie la commande et calcule le total.
func buildPrintOrder(in *printOrderInput) (*models.PrintOrder, error) {
	o := &models.PrintOrder{}
	if len(in.Lignes) == 0 {
		return nil, errors.New("Choisissez au moins un article.")
	}
	if len(in.Lignes) > printOrderMaxLignes {
		return nil, fmt.Errorf("%d articles différents au maximum.", printOrderMaxLignes)
	}
	seen := map[string]int{}
	for _, l := range in.Lignes {
		a, ok := printCatalogue[l.Article]
		if !ok {
			return nil, errors.New("Article inconnu.")
		}
		q := l.Quantite
		if q == 0 {
			q = 1
		}
		if q < 1 || q > printOrderMaxQuantite {
			return nil, fmt.Errorf("Quantité entre 1 et %d.", printOrderMaxQuantite)
		}
		if i, dup := seen[l.Article]; dup {
			o.Lignes[i].Quantite += q
			if o.Lignes[i].Quantite > printOrderMaxQuantite {
				return nil, fmt.Errorf("Quantité entre 1 et %d.", printOrderMaxQuantite)
			}
			continue
		}
		seen[l.Article] = len(o.Lignes)
		o.Lignes = append(o.Lignes, models.PrintOrderLine{Article: l.Article, Nom: a.nom, Quantite: q, PrixUnitaire: a.prix})
	}
	for _, l := range o.Lignes {
		if l.PrixUnitaire == nil {
			o.Devis = true
		} else {
			o.Total += *l.PrixUnitaire * l.Quantite
		}
	}
	for _, f := range []struct {
		in        *string
		max       int
		label     string
		multiline bool
		out       *string
	}{
		{&in.Nom, 80, "nom", false, &o.Nom},
		{&in.Ville, 80, "quartier", false, &o.Ville},
		{&in.Date, 60, "date", false, &o.Date},
		{&in.Message, 1500, "message", true, &o.Message},
	} {
		if err := printField(f.in, f.max, f.label, f.multiline, f.out); err != nil {
			return nil, err
		}
	}
	if o.Nom == "" {
		return nil, errors.New("Écrivez votre nom.")
	}
	phone, ok := cleanPhone(in.Telephone)
	if !ok {
		return nil, errors.New("Écrivez un numéro de téléphone valide.")
	}
	o.Telephone = phone
	return o, nil
}

func fcfa(n int) string {
	s := fmt.Sprint(n)
	var b strings.Builder
	for i, r := range s {
		if i > 0 && (len(s)-i)%3 == 0 {
			b.WriteRune(' ')
		}
		b.WriteRune(r)
	}
	return b.String() + " FCFA"
}

func printOrderSummary(o *models.PrintOrder) string {
	var b strings.Builder
	fmt.Fprintf(&b, "Nouvelle commande MAHU Émotion+ %s\n\n", o.Numero)
	for _, l := range o.Lignes {
		prix := "sur devis"
		if l.PrixUnitaire != nil {
			prix = fcfa(*l.PrixUnitaire * l.Quantite)
		}
		fmt.Fprintf(&b, "- %d x %s : %s\n", l.Quantite, l.Nom, prix)
	}
	total := fcfa(o.Total)
	if o.Devis {
		total += " + devis"
	}
	fmt.Fprintf(&b, "Total : %s\n\n%s - %s\n", total, o.Nom, o.Telephone)
	if o.Ville != "" {
		fmt.Fprintf(&b, "Quartier : %s\n", o.Ville)
	}
	if o.Date != "" {
		fmt.Fprintf(&b, "Pour le : %s\n", o.Date)
	}
	if o.Message != "" {
		fmt.Fprintf(&b, "\n%s\n", o.Message)
	}
	return b.String()
}

// SubmitPrintOrder enregistre une commande et previent les super-admins.
func (d *Deps) SubmitPrintOrder(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	var in printOrderInput
	if err := httpx.DecodeJSON(r, &in); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Donnees invalides")
		return
	}
	o, err := buildPrintOrder(&in)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	code, err := randomPrintCode(6)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	o.Numero = "EM-" + strings.ToUpper(code)
	if in.Site != "" {
		// Un robot : meme reponse qu'une vraie commande, rien n'est garde.
		httpx.WriteJSON(w, http.StatusCreated, map[string]any{"numero": o.Numero, "total": o.Total, "devis": o.Devis})
		return
	}
	ctx := r.Context()
	if !limitPrintOrderIP.take(ctx, visitorIP(r)) || !limitPrintOrder.take(ctx, "toutes") {
		httpx.WriteError(w, http.StatusTooManyRequests, "Beaucoup de commandes viennent d'être envoyées. Réessayez dans quelques minutes ou écrivez-nous sur WhatsApp.")
		return
	}
	now := time.Now()
	o.ID = primitive.NewObjectID()
	o.Statut = models.PrintOrderNouvelle
	o.CreatedAt, o.UpdatedAt = now, now
	if _, err := db.Collection(models.PrintOrdersCollection).InsertOne(ctx, o); err != nil {
		log.Printf("[print] commande: %v", err)
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	summary := printOrderSummary(o)
	go func() {
		if d.Email != nil {
			body := strings.ReplaceAll(html.EscapeString(summary), "\n", "<br>")
			for _, admin := range d.Env.SuperAdminEmails {
				if err := d.Email.Send(admin, "Commande MAHU Émotion+ "+o.Numero, body, summary); err != nil {
					log.Printf("[print] avis de commande: %v", err)
				}
			}
		}
		notify.SendWhatsApp(d.Env, summary)
	}()
	httpx.WriteJSON(w, http.StatusCreated, map[string]any{"numero": o.Numero, "total": o.Total, "devis": o.Devis})
}

func (d *Deps) AdminListPrintOrders(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	cursor, err := db.Collection(models.PrintOrdersCollection).Find(ctx, bson.M{},
		options.Find().SetSort(bson.D{{Key: "createdAt", Value: -1}}).SetLimit(500))
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	orders := []models.PrintOrder{}
	if err := cursor.All(ctx, &orders); err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"orders": orders})
}

// AdminUpdatePrintOrder change le statut et/ou la note interne.
func (d *Deps) AdminUpdatePrintOrder(w http.ResponseWriter, r *http.Request, id string) {
	objID, err := primitive.ObjectIDFromHex(id)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "ID invalide")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 8<<10)
	var in struct {
		Statut *string `json:"statut"`
		Note   *string `json:"note"`
	}
	if err := httpx.DecodeJSON(r, &in); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Donnees invalides")
		return
	}
	set := bson.M{"updatedAt": time.Now()}
	if in.Statut != nil {
		if !printOrderStatuts[*in.Statut] {
			httpx.WriteError(w, http.StatusBadRequest, "Statut invalide")
			return
		}
		set["statut"] = *in.Statut
	}
	if in.Note != nil {
		var note string
		if err := printField(in.Note, 1000, "note", true, &note); err != nil {
			httpx.WriteError(w, http.StatusBadRequest, err.Error())
			return
		}
		set["note"] = note
	}
	res, err := db.Collection(models.PrintOrdersCollection).UpdateOne(r.Context(), bson.M{"_id": objID}, bson.M{"$set": set})
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	if res.MatchedCount == 0 {
		httpx.WriteError(w, http.StatusNotFound, "Commande introuvable")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true})
}
