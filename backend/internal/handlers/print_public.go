package handlers

import (
	"context"
	"errors"
	"fmt"
	"html"
	"log"
	"net/http"
	"strings"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"

	"mahu-backend/internal/authutil"
	"mahu-backend/internal/db"
	"mahu-backend/internal/httpx"
	"mahu-backend/internal/legacyauth"
	"mahu-backend/internal/models"
)

// MAHU Emotion+ (ex-MAHU PRINT), cote public. Trois niveaux d'acces :
//   - l'adresse du QR (/m/<code>) : lire les mots et envoyer une reponse ;
//   - le code secret du proprietaire : modifier les mots, lire et publier les
//     reponses (jeton de 2 h, valable pour ce gadget seulement) ;
//   - l'admin : tout (print_gadgets.go).
//
// Un code inconnu, une page en pause ou un objet sans QR donnent le meme 404 :
// rien n'indique a un curieux qu'il a trouve un vrai code.

const (
	printNotFoundMsg = "Page introuvable"
	printBlockedMsg  = "Cette page est bloquée. Contactez MAHU."
)

func printGadgetByCode(ctx context.Context, code string) (*models.PrintGadget, error) {
	if !printCodeRe.MatchString(code) {
		return nil, mongo.ErrNoDocuments
	}
	var g models.PrintGadget
	if err := db.Collection(models.PrintGadgetsCollection).FindOne(ctx, bson.M{"code": code}).Decode(&g); err != nil {
		return nil, err
	}
	return &g, nil
}

// openPrintGadget rend le gadget si sa page est en ligne, sinon repond 404.
func openPrintGadget(w http.ResponseWriter, r *http.Request, code string) *models.PrintGadget {
	g, err := printGadgetByCode(r.Context(), code)
	if err != nil && !errors.Is(err, mongo.ErrNoDocuments) {
		log.Printf("[print] lecture: %v", err)
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return nil
	}
	if err != nil || !g.AvecQR || g.Statut != models.PrintStatutActif {
		httpx.WriteError(w, http.StatusNotFound, printNotFoundMsg)
		return nil
	}
	return g
}

func printReplies(ctx context.Context, filter bson.M) ([]models.PrintReply, error) {
	cursor, err := db.Collection(models.PrintRepliesCollection).Find(ctx, filter,
		options.Find().SetSort(bson.D{{Key: "createdAt", Value: -1}}).SetLimit(printMaxReplies))
	if err != nil {
		return nil, err
	}
	replies := []models.PrintReply{}
	err = cursor.All(ctx, &replies)
	return replies, err
}

// printPublicMap ne contient que ce qui s'affiche sur la page : jamais le
// client, son contact, les notes d'atelier, l'e-mail d'avis ni les reponses
// privees.
func printPublicMap(g *models.PrintGadget, replies []models.PrintReply) map[string]any {
	published := make([]map[string]any, 0, len(replies))
	for _, p := range replies {
		if p.Publiee {
			published = append(published, map[string]any{"nom": p.Nom, "texte": p.Texte, "createdAt": p.CreatedAt})
		}
	}
	// MAHU Emotion+ : la page montre le bouton de la conversation Yes et les
	// prenoms des personnes du tableau, jamais leurs adresses e-mail.
	conversation := g.YesGroupID != ""
	personnes := []string{}
	if conversation {
		personnes = printPersonnes(g)
	}
	return map[string]any{
		"code": g.Code, "type": g.Type, "pour": g.Pour, "de": g.De, "titre": g.Titre,
		"urlPhoto": g.URLPhoto, "couleurTheme": g.CouleurTheme, "mots": g.Mots,
		"reponsesOuvertes": g.ReponsesOuvertes, "reponses": published,
		"conversation": conversation, "personnes": personnes,
	}
}

func (d *Deps) GetPrintPage(w http.ResponseWriter, r *http.Request, code string) {
	g := openPrintGadget(w, r, code)
	if g == nil {
		return
	}
	published, err := printReplies(r.Context(), bson.M{"gadgetId": g.ID, "publiee": true})
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, printPublicMap(g, published))
}

// visitorIP est l'adresse transmise par le proxy Next.js (x-visitor-ip). Elle
// ne sert qu'aux limites anti-abus et n'est jamais enregistree avec un message.
func visitorIP(r *http.Request) string {
	ip := strings.TrimSpace(r.Header.Get("x-visitor-ip"))
	if len(ip) > 64 {
		ip = ip[:64]
	}
	return ip
}

func (d *Deps) SubmitPrintReply(w http.ResponseWriter, r *http.Request, code string) {
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	var in struct {
		Nom   string `json:"nom"`
		Texte string `json:"texte"`
		// Site est un champ invisible sur la page : seuls les robots le remplissent.
		Site string `json:"site"`
	}
	if err := httpx.DecodeJSON(r, &in); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Donnees invalides")
		return
	}
	g := openPrintGadget(w, r, code)
	if g == nil {
		return
	}
	if !g.ReponsesOuvertes {
		httpx.WriteError(w, http.StatusForbidden, "Les réponses sont fermées sur cette page.")
		return
	}
	if in.Site != "" {
		httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true})
		return
	}
	reply := models.PrintReply{ID: primitive.NewObjectID(), GadgetID: g.ID, CreatedAt: time.Now()}
	if err := printField(&in.Nom, 60, "prénom", false, &reply.Nom); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := printField(&in.Texte, 1500, "message", true, &reply.Texte); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	if reply.Texte == "" {
		httpx.WriteError(w, http.StatusBadRequest, "Écrivez un petit mot avant d'envoyer.")
		return
	}
	ctx := r.Context()
	if !limitPrintReplyIP.take(ctx, g.ID.Hex()+":"+visitorIP(r)) || !limitPrintReply.take(ctx, g.ID.Hex()) {
		httpx.WriteError(w, http.StatusTooManyRequests, "Beaucoup de messages viennent d'être envoyés. Réessayez dans quelques minutes.")
		return
	}
	col := db.Collection(models.PrintRepliesCollection)
	if n, err := col.CountDocuments(ctx, bson.M{"gadgetId": g.ID}); err == nil && n >= printMaxReplies {
		httpx.WriteError(w, http.StatusTooManyRequests, "Cette page a reçu son maximum de réponses.")
		return
	}
	if _, err := col.InsertOne(ctx, reply); err != nil {
		log.Printf("[print] reponse: %v", err)
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	d.notifyPrintReply(ctx, g)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true})
}

// notifyPrintReply previent le proprietaire par e-mail, au plus une fois par
// demi-heure, sans recopier le message (il reste derriere le code secret).
func (d *Deps) notifyPrintReply(ctx context.Context, g *models.PrintGadget) {
	if g.EmailAvis == "" || !limitPrintNotice.take(ctx, g.ID.Hex()) {
		return
	}
	link := d.Env.PublicSiteURL + "/m/" + g.Code + "/modifier"
	pour := ""
	if g.Pour != "" {
		pour = " pour <b>" + html.EscapeString(g.Pour) + "</b>"
	}
	body := fmt.Sprintf(`<p>Bonjour,</p><p>Vous avez reçu une réponse sur votre %s MAHU Émotion+%s.</p><p><a href="%s">Lire la réponse</a> (votre code secret vous sera demandé).</p>`,
		html.EscapeString(printTypes[g.Type]), pour, html.EscapeString(link))
	go func(to string) {
		if err := d.Email.Send(to, "Une réponse vous attend sur MAHU Émotion+", body, "Vous avez reçu une réponse : "+link); err != nil {
			log.Printf("[print] avis de reponse: %v", err)
		}
	}(g.EmailAvis)
}

// ---- espace du proprietaire ----

func (d *Deps) OpenPrintOwnerSession(w http.ResponseWriter, r *http.Request, code string) {
	r.Body = http.MaxBytesReader(w, r.Body, 4<<10)
	var in struct {
		Secret string `json:"secret"`
	}
	if err := httpx.DecodeJSON(r, &in); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Donnees invalides")
		return
	}
	// Meme reponse pour une page inconnue et pour un mauvais code secret.
	const wrong = "Code secret incorrect."
	if !printCodeRe.MatchString(code) {
		httpx.WriteError(w, http.StatusUnauthorized, wrong)
		return
	}
	ctx := r.Context()
	limitKey := code + ":" + visitorIP(r)
	if !limitPrintSecret.take(ctx, limitKey) {
		httpx.WriteError(w, http.StatusTooManyRequests, "Trop d'essais. Réessayez dans 15 minutes.")
		return
	}
	g, err := printGadgetByCode(ctx, code)
	if err != nil && !errors.Is(err, mongo.ErrNoDocuments) {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	// VerifyPassword accepte aussi un ancien mot de passe en clair : on exige
	// donc une empreinte (avec « $ ») avant de comparer.
	valid := false
	if err == nil && strings.Contains(g.SecretHash, "$") {
		valid, _, _ = legacyauth.VerifyPassword(g.SecretHash, normalizePrintSecret(in.Secret))
	}
	if !valid {
		httpx.WriteError(w, http.StatusUnauthorized, wrong)
		return
	}
	if g.Statut == models.PrintStatutBloque {
		httpx.WriteError(w, http.StatusForbidden, printBlockedMsg)
		return
	}
	limitPrintSecret.reset(ctx, limitKey)
	token, err := authutil.SignPrintToken(d.Env.JWTSecret, g.ID.Hex(), g.SecretVersion)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"token": token})
}

// printOwner verifie le jeton du proprietaire et rend SON gadget. Le code de
// l'adresse doit etre celui du jeton : un jeton n'ouvre jamais un autre gadget.
func (d *Deps) printOwner(w http.ResponseWriter, r *http.Request, code string) *models.PrintGadget {
	token, _ := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	claims, err := authutil.VerifyPrintToken(d.Env.JWTSecret, token)
	if err == nil {
		var g *models.PrintGadget
		g, err = printGadgetByCode(r.Context(), code)
		if err == nil && printTokenMatches(claims, g) {
			return g
		}
	}
	httpx.WriteError(w, http.StatusUnauthorized, "Session terminée, entrez à nouveau votre code secret.")
	return nil
}

func printTokenMatches(claims *authutil.PrintClaims, g *models.PrintGadget) bool {
	return claims.Subject == g.ID.Hex() && claims.Version == g.SecretVersion && g.Statut != models.PrintStatutBloque
}

// GetPrintOwner : la page et toutes ses reponses, sans les champs de l'atelier.
func (d *Deps) GetPrintOwner(w http.ResponseWriter, r *http.Request, code string) {
	g := d.printOwner(w, r, code)
	if g == nil {
		return
	}
	replies, err := printReplies(r.Context(), bson.M{"gadgetId": g.ID})
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	page := printPublicMap(g, nil)
	page["statut"] = g.Statut
	page["reponses"] = replies
	httpx.WriteJSON(w, http.StatusOK, page)
}

func (d *Deps) UpdatePrintOwner(w http.ResponseWriter, r *http.Request, code string) {
	g := d.printOwner(w, r, code)
	if g == nil {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, printMaxBody)
	var in struct {
		printContentInput
		EnPause      *bool `json:"enPause"`
		RetirerPhoto bool  `json:"retirerPhoto"`
	}
	if err := httpx.DecodeJSON(r, &in); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Donnees invalides")
		return
	}
	if err := in.printContentInput.apply(g); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	set := bson.M{
		"pour": g.Pour, "de": g.De, "titre": g.Titre, "mots": g.Mots,
		"reponsesOuvertes": g.ReponsesOuvertes, "updatedAt": time.Now(),
	}
	if in.RetirerPhoto {
		set["urlPhoto"] = ""
	}
	if in.EnPause != nil {
		set["statut"] = models.PrintStatutActif
		if *in.EnPause {
			set["statut"] = models.PrintStatutPause
		}
	}
	// Le filtre sur le statut evite de rouvrir une page que MAHU vient de bloquer.
	res, err := db.Collection(models.PrintGadgetsCollection).UpdateOne(r.Context(),
		bson.M{"_id": g.ID, "statut": bson.M{"$ne": models.PrintStatutBloque}}, bson.M{"$set": set})
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	if res.MatchedCount == 0 {
		httpx.WriteError(w, http.StatusForbidden, printBlockedMsg)
		return
	}
	d.GetPrintOwner(w, r, code)
}

func (d *Deps) UpdatePrintOwnerReply(w http.ResponseWriter, r *http.Request, code, replyHex string) {
	if g := d.printOwner(w, r, code); g != nil {
		updatePrintReply(w, r, g, replyHex)
	}
}

func (d *Deps) DeletePrintOwnerReply(w http.ResponseWriter, r *http.Request, code, replyHex string) {
	if g := d.printOwner(w, r, code); g != nil {
		deletePrintReply(w, r, g, replyHex)
	}
}

// updatePrintReply et deletePrintReply filtrent toujours sur le gadget : on ne
// peut pas toucher la reponse d'un autre gadget avec son identifiant.
func updatePrintReply(w http.ResponseWriter, r *http.Request, g *models.PrintGadget, replyHex string) {
	r.Body = http.MaxBytesReader(w, r.Body, 4<<10)
	var in struct {
		Publiee *bool `json:"publiee"`
		Lue     *bool `json:"lue"`
	}
	id, err := primitive.ObjectIDFromHex(replyHex)
	if err != nil || httpx.DecodeJSON(r, &in) != nil || (in.Publiee == nil && in.Lue == nil) {
		httpx.WriteError(w, http.StatusBadRequest, "Donnees invalides")
		return
	}
	set := bson.M{}
	if in.Publiee != nil {
		set["publiee"] = *in.Publiee
	}
	if in.Lue != nil {
		set["lue"] = *in.Lue
	}
	res, err := db.Collection(models.PrintRepliesCollection).UpdateOne(r.Context(),
		bson.M{"_id": id, "gadgetId": g.ID}, bson.M{"$set": set})
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	if res.MatchedCount == 0 {
		httpx.WriteError(w, http.StatusNotFound, "Réponse introuvable")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true})
}

func deletePrintReply(w http.ResponseWriter, r *http.Request, g *models.PrintGadget, replyHex string) {
	id, err := primitive.ObjectIDFromHex(replyHex)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Donnees invalides")
		return
	}
	res, err := db.Collection(models.PrintRepliesCollection).DeleteOne(r.Context(), bson.M{"_id": id, "gadgetId": g.ID})
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	if res.DeletedCount == 0 {
		httpx.WriteError(w, http.StatusNotFound, "Réponse introuvable")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true})
}
