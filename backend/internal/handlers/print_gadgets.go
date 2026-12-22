package handlers

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"log"
	"net/http"
	"net/mail"
	"regexp"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"

	"mahu-backend/internal/db"
	"mahu-backend/internal/httpx"
	"mahu-backend/internal/legacyauth"
	"mahu-backend/internal/middleware"
	"mahu-backend/internal/models"
)

// MAHU PRINT, cote admin : tous les objets imprimes (mugs, tableaux, cartes...)
// avec leur suivi d'atelier et, s'ils ont un QR code, la page de petits mots
// /m/<code>. La lecture publique, les reponses et l'espace du proprietaire sont
// dans print_public.go.

const (
	printMaxMots      = 30
	printMaxTexte     = 3000
	printMaxMotTitre  = 120
	printMaxBody      = 512 << 10
	printMaxReplies   = 2000 // par gadget
	printCodeLength   = 12
	printSecretLength = 10
)

// Lettres et chiffres sans ceux qu'on confond (0/o, 1/i/l) : 31 signes. Le
// code de la page en a 12 (environ 59 bits), le code secret 10 (environ 49).
const printAlphabet = "abcdefghjkmnpqrstuvwxyz23456789"

var (
	printCodeRe = regexp.MustCompile(`^[a-hjkmnp-z2-9]{12}$`)
	printTypes  = map[string]string{
		"mug": "mug", "jeu-cartes": "jeu de cartes", "jeu-dames": "jeu de dames", "jeu-ludo": "jeu de ludo", "tableau": "tableau",
		"tableau-amour": "tableau d'amour", "tableau-duo": "tableau duo", "tableau-union": "tableau d'union", "carte": "carte",
		"tshirt": "t-shirt", "affiche": "affiche", "porte-cles": "porte-clés", "autre": "cadeau",
	}
	printImpressions = map[string]bool{"a_faire": true, "en_cours": true, "imprime": true, "livre": true}
)

// randomPrintCode tire n signes au hasard, sans biais (les octets au-dela du
// dernier multiple de 31 sont rejetes).
func randomPrintCode(n int) (string, error) {
	limit := byte(256 - 256%len(printAlphabet))
	out := make([]byte, 0, n)
	buf := make([]byte, 32)
	for len(out) < n {
		if _, err := rand.Read(buf); err != nil {
			return "", err
		}
		for _, b := range buf {
			if b < limit && len(out) < n {
				out = append(out, printAlphabet[int(b)%len(printAlphabet)])
			}
		}
	}
	return string(out), nil
}

// normalizePrintSecret accepte le code secret tape avec ou sans tiret, en
// majuscules ou non.
func normalizePrintSecret(s string) string {
	return strings.Map(func(r rune) rune {
		if r == '-' || unicode.IsSpace(r) {
			return -1
		}
		return unicode.ToLower(r)
	}, s)
}

// newPrintSecret renvoie le code a donner au client (ABCDE-FGHJK) et son
// empreinte. Seule l'empreinte est enregistree.
func newPrintSecret() (shown, hash string, err error) {
	raw, err := randomPrintCode(printSecretLength)
	if err != nil {
		return "", "", err
	}
	if hash, err = legacyauth.HashPassword(raw); err != nil {
		return "", "", err
	}
	up := strings.ToUpper(raw)
	return up[:5] + "-" + up[5:], hash, nil
}

// cleanPrintText garde un texte simple : retire les caracteres de controle et
// ceux qui inversent le sens de lecture (ils servent a deguiser un texte),
// garde les retours a la ligne et les emojis.
func cleanPrintText(s string, multiline bool) string {
	s = strings.ReplaceAll(strings.ToValidUTF8(s, ""), "\r\n", "\n")
	s = strings.Map(func(r rune) rune {
		switch {
		case r == '\n' || r == '\r':
			if multiline {
				return '\n'
			}
			return ' '
		case r == '\t':
			return ' '
		case unicode.IsControl(r), r >= 0x202A && r <= 0x202E, r >= 0x2066 && r <= 0x2069, r == 0xFEFF:
			return -1
		}
		return r
	}, s)
	return strings.TrimSpace(s)
}

func printField(v *string, max int, label string, multiline bool, target *string) error {
	if v == nil {
		return nil
	}
	s := cleanPrintText(*v, multiline)
	if utf8.RuneCountInString(s) > max {
		return fmt.Errorf("%s trop long (%d caractères maximum)", label, max)
	}
	*target = s
	return nil
}

// cleanPrintMots verifie la liste des mots envoyee par l'admin ou le proprietaire.
func cleanPrintMots(in []models.PrintMot) ([]models.PrintMot, error) {
	if len(in) > printMaxMots {
		return nil, fmt.Errorf("%d mots maximum", printMaxMots)
	}
	out := make([]models.PrintMot, 0, len(in))
	for _, m := range in {
		titre, texte := "", ""
		if err := printField(&m.Titre, printMaxMotTitre, "titre", false, &titre); err != nil {
			return nil, err
		}
		if err := printField(&m.Texte, printMaxTexte, "texte", true, &texte); err != nil {
			return nil, err
		}
		if titre == "" && texte == "" {
			continue // ligne laissee vide dans le formulaire
		}
		if texte == "" {
			return nil, fmt.Errorf("le texte de « %s » est vide", titre)
		}
		out = append(out, models.PrintMot{ID: fmt.Sprintf("m%d", len(out)+1), Titre: titre, Texte: texte})
	}
	return out, nil
}

// printContentInput : ce que le proprietaire a le droit de changer. Les champs
// de l'atelier sont dans printGadgetInput, jamais lus depuis son espace.
type printContentInput struct {
	Pour             *string            `json:"pour"`
	De               *string            `json:"de"`
	Titre            *string            `json:"titre"`
	Mots             *[]models.PrintMot `json:"mots"`
	ReponsesOuvertes *bool              `json:"reponsesOuvertes"`
}

func (in *printContentInput) apply(g *models.PrintGadget) error {
	if err := printField(in.Pour, 80, "prénom", false, &g.Pour); err != nil {
		return err
	}
	if err := printField(in.De, 80, "signature", false, &g.De); err != nil {
		return err
	}
	if err := printField(in.Titre, 120, "titre", false, &g.Titre); err != nil {
		return err
	}
	if in.Mots != nil {
		mots, err := cleanPrintMots(*in.Mots)
		if err != nil {
			return err
		}
		g.Mots = mots
	}
	if in.ReponsesOuvertes != nil {
		g.ReponsesOuvertes = *in.ReponsesOuvertes
	}
	return nil
}

type printGadgetInput struct {
	printContentInput
	Type          *string `json:"type"`
	AvecQR        *bool   `json:"avecQr"`
	Statut        *string `json:"statut"`
	ClientNom     *string `json:"clientNom"`
	ClientContact *string `json:"clientContact"`
	NoteAtelier   *string `json:"noteAtelier"`
	Quantite      *int    `json:"quantite"`
	Impression    *string `json:"impression"`
	URLPhoto      *string `json:"urlPhoto"`
	CouleurTheme  *string `json:"couleurTheme"`
	EmailAvis     *string `json:"emailAvis"`
}

func (in *printGadgetInput) apply(g *models.PrintGadget) error {
	if err := in.printContentInput.apply(g); err != nil {
		return err
	}
	if in.Type != nil {
		if printTypes[*in.Type] == "" {
			return fmt.Errorf("type d'objet inconnu")
		}
		g.Type = *in.Type
	}
	if in.AvecQR != nil {
		g.AvecQR = *in.AvecQR
	}
	if in.Statut != nil {
		switch *in.Statut {
		case models.PrintStatutActif, models.PrintStatutPause, models.PrintStatutBloque:
			g.Statut = *in.Statut
		default:
			return fmt.Errorf("statut inconnu")
		}
	}
	if err := printField(in.ClientNom, 120, "nom du client", false, &g.ClientNom); err != nil {
		return err
	}
	if err := printField(in.ClientContact, 120, "contact du client", false, &g.ClientContact); err != nil {
		return err
	}
	if err := printField(in.NoteAtelier, 2000, "note", true, &g.NoteAtelier); err != nil {
		return err
	}
	if in.Quantite != nil {
		if *in.Quantite < 1 || *in.Quantite > 10000 {
			return fmt.Errorf("quantité invalide (1 à 10 000)")
		}
		g.Quantite = *in.Quantite
	}
	if in.Impression != nil {
		if !printImpressions[*in.Impression] {
			return fmt.Errorf("étape d'impression inconnue")
		}
		g.Impression = *in.Impression
	}
	if in.URLPhoto != nil {
		v := strings.TrimSpace(*in.URLPhoto)
		if v != "" && !mahuImagePattern.MatchString(v) {
			return fmt.Errorf("l'image doit être envoyée depuis la console (Cloudinary MAHU)")
		}
		g.URLPhoto = v
	}
	if in.CouleurTheme != nil {
		v := strings.TrimSpace(*in.CouleurTheme)
		if v != "" && !themeColorPattern.MatchString(v) {
			return fmt.Errorf("couleur invalide (format #RRGGBB)")
		}
		g.CouleurTheme = v
	}
	if in.EmailAvis != nil {
		v := strings.ToLower(strings.TrimSpace(*in.EmailAvis))
		if v != "" {
			addr, err := mail.ParseAddress(v)
			if err != nil || addr.Address != v || len(v) > 200 {
				return fmt.Errorf("adresse e-mail invalide")
			}
		}
		g.EmailAvis = v
	}
	if g.Type == "" {
		return fmt.Errorf("choisissez le type d'objet")
	}
	return nil
}

// printGadgetSet liste les champs modifiables enregistres (le code, le secret
// et la date de creation n'en font pas partie).
func printGadgetSet(g *models.PrintGadget) bson.M {
	return bson.M{
		"type": g.Type, "avecQr": g.AvecQR, "statut": g.Statut,
		"clientNom": g.ClientNom, "clientContact": g.ClientContact, "noteAtelier": g.NoteAtelier,
		"quantite": g.Quantite, "impression": g.Impression,
		"pour": g.Pour, "de": g.De, "titre": g.Titre, "urlPhoto": g.URLPhoto, "couleurTheme": g.CouleurTheme,
		"mots": g.Mots, "reponsesOuvertes": g.ReponsesOuvertes, "emailAvis": g.EmailAvis,
		"updatedAt": g.UpdatedAt,
	}
}

func printGadgetByID(ctx context.Context, idHex string) (*models.PrintGadget, error) {
	id, err := primitive.ObjectIDFromHex(idHex)
	if err != nil {
		return nil, mongo.ErrNoDocuments
	}
	var g models.PrintGadget
	if err := db.Collection(models.PrintGadgetsCollection).FindOne(ctx, bson.M{"_id": id}).Decode(&g); err != nil {
		return nil, err
	}
	return &g, nil
}

// adminPrintGadget lit le gadget demande par l'admin ; en cas d'erreur la
// reponse est deja ecrite et le resultat est nil.
func adminPrintGadget(w http.ResponseWriter, r *http.Request, idHex string) *models.PrintGadget {
	g, err := printGadgetByID(r.Context(), idHex)
	if errors.Is(err, mongo.ErrNoDocuments) {
		httpx.WriteError(w, http.StatusNotFound, "Gadget introuvable")
		return nil
	}
	if err != nil {
		log.Printf("[print] lecture: %v", err)
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return nil
	}
	return g
}

// logPrint note qui a fait quoi. Jamais le code de la page : il suffit pour la lire.
func (d *Deps) logPrint(r *http.Request, action, done string, g *models.PrintGadget) {
	email := ""
	if admin, ok := middleware.Admin(r); ok {
		email = admin.Email
	}
	d.logAction(r.Context(), action, models.LogStatusInfo,
		fmt.Sprintf("Admin %s a %s le gadget MAHU PRINT %s (%s)", email, done, g.ID.Hex(), g.Type), email)
}

type printGadgetRow struct {
	models.PrintGadget
	Reponses int `json:"reponses"`
	NonLues  int `json:"nonLues"`
}

func (d *Deps) AdminListPrintGadgets(w http.ResponseWriter, r *http.Request) {
	rows, err := listPrintGadgets(r.Context())
	if err != nil {
		log.Printf("[print] liste: %v", err)
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"gadgets": rows})
}

func listPrintGadgets(ctx context.Context) ([]printGadgetRow, error) {
	cursor, err := db.Collection(models.PrintGadgetsCollection).Find(ctx, bson.M{},
		options.Find().SetSort(bson.D{{Key: "createdAt", Value: -1}}).SetLimit(1000))
	if err != nil {
		return nil, err
	}
	var gadgets []models.PrintGadget
	if err := cursor.All(ctx, &gadgets); err != nil {
		return nil, err
	}
	counts, err := db.Collection(models.PrintRepliesCollection).Aggregate(ctx, mongo.Pipeline{
		{{Key: "$group", Value: bson.M{
			"_id":     "$gadgetId",
			"total":   bson.M{"$sum": 1},
			"nonLues": bson.M{"$sum": bson.M{"$cond": bson.A{"$lue", 0, 1}}},
		}}},
	})
	if err != nil {
		return nil, err
	}
	var grouped []struct {
		ID      primitive.ObjectID `bson:"_id"`
		Total   int                `bson:"total"`
		NonLues int                `bson:"nonLues"`
	}
	if err := counts.All(ctx, &grouped); err != nil {
		return nil, err
	}
	byID := make(map[primitive.ObjectID][2]int, len(grouped))
	for _, c := range grouped {
		byID[c.ID] = [2]int{c.Total, c.NonLues}
	}
	rows := make([]printGadgetRow, len(gadgets))
	for i, g := range gadgets {
		c := byID[g.ID]
		rows[i] = printGadgetRow{PrintGadget: g, Reponses: c[0], NonLues: c[1]}
	}
	return rows, nil
}

func (d *Deps) AdminCreatePrintGadget(w http.ResponseWriter, r *http.Request) {
	admin, ok := middleware.Admin(r)
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "Non autorise")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, printMaxBody)
	var in printGadgetInput
	if err := httpx.DecodeJSON(r, &in); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Donnees invalides")
		return
	}
	now := time.Now()
	g := models.PrintGadget{
		AvecQR: true, Statut: models.PrintStatutActif, Quantite: 1, Impression: "a_faire",
		Mots: []models.PrintMot{}, ReponsesOuvertes: true, SecretVersion: 1,
		CreatedBy: admin.Email, CreatedAt: now, UpdatedAt: now,
	}
	if err := in.apply(&g); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	secret, hash, err := newPrintSecret()
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	g.SecretHash = hash
	for try := 0; ; try++ {
		g.ID = primitive.NewObjectID()
		if g.Code, err = randomPrintCode(printCodeLength); err == nil {
			_, err = db.Collection(models.PrintGadgetsCollection).InsertOne(r.Context(), g)
		}
		if err == nil {
			break
		}
		if try >= 2 || !mongo.IsDuplicateKeyError(err) {
			log.Printf("[print] creation: %v", err)
			httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
			return
		}
	}
	d.logPrint(r, "adminCreatePrintGadget", "cree", &g)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true, "gadget": printGadgetRow{PrintGadget: g}, "secret": secret})
}

func (d *Deps) AdminUpdatePrintGadget(w http.ResponseWriter, r *http.Request, idHex string) {
	r.Body = http.MaxBytesReader(w, r.Body, printMaxBody)
	var in printGadgetInput
	if err := httpx.DecodeJSON(r, &in); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Donnees invalides")
		return
	}
	g := adminPrintGadget(w, r, idHex)
	if g == nil {
		return
	}
	if err := in.apply(g); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	g.UpdatedAt = time.Now()
	if _, err := db.Collection(models.PrintGadgetsCollection).UpdateOne(r.Context(), bson.M{"_id": g.ID}, bson.M{"$set": printGadgetSet(g)}); err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	d.logPrint(r, "adminUpdatePrintGadget", "modifie", g)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true, "gadget": printGadgetRow{PrintGadget: *g}})
}

// AdminResetPrintSecret donne un nouveau code secret ; l'ancien et les sessions
// ouvertes avec lui ne marchent plus.
func (d *Deps) AdminResetPrintSecret(w http.ResponseWriter, r *http.Request, idHex string) {
	g := adminPrintGadget(w, r, idHex)
	if g == nil {
		return
	}
	secret, hash, err := newPrintSecret()
	if err == nil {
		_, err = db.Collection(models.PrintGadgetsCollection).UpdateOne(r.Context(), bson.M{"_id": g.ID},
			bson.M{"$set": bson.M{"secretHash": hash, "updatedAt": time.Now()}, "$inc": bson.M{"secretVersion": 1}})
	}
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	d.logPrint(r, "adminResetPrintSecret", "change le code secret pour", g)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true, "secret": secret})
}

func (d *Deps) AdminDeletePrintGadget(w http.ResponseWriter, r *http.Request, idHex string) {
	g := adminPrintGadget(w, r, idHex)
	if g == nil {
		return
	}
	// Le QR n'ouvre plus la conversation Yes (les messages restent aux personnes).
	if g.YesGroupID != "" && d.Env.YesInternalURL != "" {
		if err := d.unlinkYes(r.Context(), g.Code); err != nil {
			log.Printf("[print] suppression %s: lien Yes: %v", g.ID.Hex(), err)
		}
	}
	// La page d'abord (plus aucune reponse ne peut arriver), puis les reponses.
	_, err := db.Collection(models.PrintGadgetsCollection).DeleteOne(r.Context(), bson.M{"_id": g.ID})
	if err == nil {
		_, err = db.Collection(models.PrintRepliesCollection).DeleteMany(r.Context(), bson.M{"gadgetId": g.ID})
	}
	if err != nil {
		log.Printf("[print] suppression %s: %v", g.ID.Hex(), err)
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	d.logPrint(r, "adminDeletePrintGadget", "supprime", g)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true})
}

func (d *Deps) AdminListPrintReplies(w http.ResponseWriter, r *http.Request, idHex string) {
	g := adminPrintGadget(w, r, idHex)
	if g == nil {
		return
	}
	replies, err := printReplies(r.Context(), bson.M{"gadgetId": g.ID})
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"reponses": replies})
}

func (d *Deps) AdminUpdatePrintReply(w http.ResponseWriter, r *http.Request, idHex, replyHex string) {
	if g := adminPrintGadget(w, r, idHex); g != nil {
		updatePrintReply(w, r, g, replyHex)
	}
}

func (d *Deps) AdminDeletePrintReply(w http.ResponseWriter, r *http.Request, idHex, replyHex string) {
	if g := adminPrintGadget(w, r, idHex); g != nil {
		deletePrintReply(w, r, g, replyHex)
	}
}
