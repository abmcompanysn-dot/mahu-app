package handlers

// MAHU Emotion+ : le QR d'un tableau (ou d'un mug, d'un jeu) ouvre une
// conversation privee dans Yes.abmcy, la messagerie d'ABMCY. Les personnes de
// l'objet (un couple, une famille, deux tableaux relies) s'y ecrivent.
//
// MAHU ne stocke aucun message : il dit seulement a Yes qui fait partie du
// tableau (prenom + e-mail), et Yes cree ou met a jour la conversation
// (backend/persistence, POST /internal/emotion/boards). Les deux services
// tournent dans le meme cluster ; l'appel passe par le port interne de Yes
// avec une cle partagee (YES_EMOTION_TOKEN).
//
//	POST   /api/admin/print-gadgets/{id}/yes  {membres:[{nom,email}], avec?: "<code de l'autre tableau>"}
//	DELETE /api/admin/print-gadgets/{id}/yes
//
// Sur la page publique (/m/<code>), seuls les prenoms apparaissent, jamais les
// e-mails : la conversation elle-meme exige de se connecter a Yes avec une des
// adresses donnees ici.

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/mail"
	"strings"
	"time"
	"unicode/utf8"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"

	"mahu-backend/internal/db"
	"mahu-backend/internal/httpx"
	"mahu-backend/internal/models"
)

const (
	yesMaxMembres  = 12
	yesMaxTitre    = 80
	yesNotReadyMsg = "La messagerie Yes ABMCY n'est pas encore branchée sur ce serveur."
)

var yesEmoji = map[string]string{
	"tableau-amour": "💞", "tableau-duo": "💞", "tableau-union": "💍", "tableau": "🖼️",
	"mug": "☕", "jeu-cartes": "🃏", "jeu-dames": "♟️", "jeu-ludo": "🎲",
}

// cleanPrintMembres verifie la liste donnee par l'admin : 1 a 12 personnes,
// un prenom et une adresse e-mail valide chacune, sans doublon d'adresse.
func cleanPrintMembres(in []models.PrintMembre) ([]models.PrintMembre, error) {
	out := make([]models.PrintMembre, 0, len(in))
	seen := map[string]bool{}
	for _, m := range in {
		email := strings.ToLower(strings.TrimSpace(m.Email))
		nom := ""
		if err := printField(&m.Nom, 60, "prénom", false, &nom); err != nil {
			return nil, err
		}
		if email == "" && nom == "" {
			continue // ligne laissee vide dans le formulaire
		}
		addr, err := mail.ParseAddress(email)
		if err != nil || addr.Address != email || len(email) > 200 {
			return nil, fmt.Errorf("adresse e-mail invalide : %s", email)
		}
		if nom == "" {
			return nil, fmt.Errorf("donnez le prénom de %s", email)
		}
		if seen[email] {
			return nil, fmt.Errorf("l'adresse %s est en double", email)
		}
		seen[email] = true
		out = append(out, models.PrintMembre{Nom: nom, Email: email})
	}
	if len(out) == 0 {
		return nil, fmt.Errorf("ajoutez au moins une personne (prénom et e-mail)")
	}
	if len(out) > yesMaxMembres {
		return nil, fmt.Errorf("%d personnes maximum par conversation", yesMaxMembres)
	}
	return out, nil
}

// yesTitle donne le nom de la conversation dans Yes : le titre de l'objet, ou
// les prenoms (« Fatou & Moussa »), precede d'un petit dessin selon l'objet.
func yesTitle(g *models.PrintGadget, membres []models.PrintMembre) string {
	base := g.Titre
	if base == "" {
		noms := make([]string, len(membres))
		for i, m := range membres {
			noms[i] = m.Nom
		}
		switch len(noms) {
		case 1:
			base = noms[0]
		default:
			base = strings.Join(noms[:len(noms)-1], ", ") + " & " + noms[len(noms)-1]
		}
	}
	emoji := yesEmoji[g.Type]
	if emoji == "" {
		emoji = "✨"
	}
	title := emoji + " " + base
	if utf8.RuneCountInString(title) > yesMaxTitre {
		title = string([]rune(title)[:yesMaxTitre-1]) + "…"
	}
	return title
}

// yesCall appelle le port interne de Yes. Une reponse 4xx de Yes est renvoyee
// telle quelle (message lisible), une panne devient une erreur generique.
func (d *Deps) yesCall(ctx context.Context, method, path string, body any) (int, string, []byte, error) {
	var reader *bytes.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			return 0, "", nil, err
		}
		reader = bytes.NewReader(raw)
	} else {
		reader = bytes.NewReader(nil)
	}
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, method, d.Env.YesInternalURL+path, reader)
	if err != nil {
		return 0, "", nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Emotion-Token", d.Env.YesEmotionToken)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return 0, "", nil, err
	}
	defer resp.Body.Close()
	var raw bytes.Buffer
	_, _ = raw.ReadFrom(io.LimitReader(resp.Body, 64<<10))
	var e struct {
		Error string `json:"error"`
	}
	_ = json.Unmarshal(raw.Bytes(), &e)
	return resp.StatusCode, e.Error, raw.Bytes(), nil
}

func (d *Deps) yesReady(w http.ResponseWriter) bool {
	if d.Env.YesInternalURL == "" || len(d.Env.YesEmotionToken) < 32 {
		httpx.WriteError(w, http.StatusServiceUnavailable, yesNotReadyMsg)
		return false
	}
	return true
}

// AdminLinkPrintYes cree (ou met a jour) la conversation Yes d'un objet. Avec
// « avec », deux tableaux (un pour chacun) partagent la meme conversation.
func (d *Deps) AdminLinkPrintYes(w http.ResponseWriter, r *http.Request, idHex string) {
	if !d.yesReady(w) {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 32<<10)
	var in struct {
		Membres []models.PrintMembre `json:"membres"`
		Avec    string               `json:"avec"`
	}
	if err := httpx.DecodeJSON(r, &in); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Donnees invalides")
		return
	}
	g := adminPrintGadget(w, r, idHex)
	if g == nil {
		return
	}
	if !g.AvecQR {
		httpx.WriteError(w, http.StatusBadRequest, "Cet objet n'a pas de QR code : il ne peut pas ouvrir de conversation.")
		return
	}
	membres, err := cleanPrintMembres(in.Membres)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, err.Error())
		return
	}
	ctx := r.Context()
	var other *models.PrintGadget
	if avec := strings.ToLower(strings.TrimSpace(in.Avec)); avec != "" {
		if strings.Contains(avec, "/m/") {
			avec = avec[strings.LastIndex(avec, "/m/")+3:]
		}
		other, err = printGadgetByCode(ctx, strings.Trim(avec, "/ "))
		switch {
		case errors.Is(err, mongo.ErrNoDocuments):
			httpx.WriteError(w, http.StatusNotFound, "Aucun objet MAHU avec ce code pour le deuxième tableau.")
			return
		case err != nil:
			httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
			return
		case other.ID == g.ID:
			httpx.WriteError(w, http.StatusBadRequest, "Le deuxième tableau doit être un autre objet.")
			return
		case !other.AvecQR:
			httpx.WriteError(w, http.StatusBadRequest, "Le deuxième tableau n'a pas de QR code.")
			return
		}
	}
	codes := []string{g.Code}
	if other != nil {
		codes = append(codes, other.Code)
	}
	photo := ""
	if strings.HasPrefix(g.URLPhoto, "https://res.cloudinary.com/") {
		photo = g.URLPhoto
	}
	status, msg, raw, err := d.yesCall(ctx, http.MethodPost, "/internal/emotion/boards", map[string]any{
		"codes": codes, "titre": yesTitle(g, membres), "photo": photo, "membres": membres,
	})
	if err != nil || status >= 500 {
		log.Printf("[emotion] yes boards: status %d: %v %s", status, err, msg)
		httpx.WriteError(w, http.StatusBadGateway, "Yes ABMCY ne répond pas. Réessayez dans un instant.")
		return
	}
	if status != http.StatusOK {
		log.Printf("[emotion] yes boards refuse: %d %s", status, msg)
		httpx.WriteError(w, http.StatusBadRequest, "Yes ABMCY refuse : "+msg)
		return
	}
	var out struct {
		GroupID string `json:"groupId"`
	}
	if json.Unmarshal(raw, &out) != nil || out.GroupID == "" {
		httpx.WriteError(w, http.StatusBadGateway, "Réponse illisible de Yes ABMCY.")
		return
	}

	now := time.Now()
	set := func(target *models.PrintGadget, relie string) error {
		target.Membres, target.YesGroupID, target.YesRelie, target.UpdatedAt = membres, out.GroupID, relie, now
		_, err := db.Collection(models.PrintGadgetsCollection).UpdateOne(ctx, bson.M{"_id": target.ID}, bson.M{"$set": bson.M{
			"membres": membres, "yesGroupId": out.GroupID, "yesRelie": relie, "updatedAt": now,
		}})
		return err
	}
	relie := ""
	if other != nil {
		relie = other.Code
	}
	if err := set(g, relie); err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	if other != nil {
		if err := set(other, g.Code); err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
			return
		}
	}
	d.logPrint(r, "adminLinkPrintYes", fmt.Sprintf("relie a Yes (%d personnes)", len(membres)), g)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true, "gadget": printGadgetRow{PrintGadget: *g}})
}

// unlinkYes retire le lien entre le QR et la conversation dans Yes. Les
// messages restent dans Yes : les personnes gardent leur conversation.
func (d *Deps) unlinkYes(ctx context.Context, code string) error {
	status, msg, _, err := d.yesCall(ctx, http.MethodDelete, "/internal/emotion/boards/"+code, nil)
	if err != nil {
		return err
	}
	if status != http.StatusNoContent && status != http.StatusOK {
		return fmt.Errorf("yes: status %d %s", status, msg)
	}
	return nil
}

func (d *Deps) AdminUnlinkPrintYes(w http.ResponseWriter, r *http.Request, idHex string) {
	if !d.yesReady(w) {
		return
	}
	g := adminPrintGadget(w, r, idHex)
	if g == nil {
		return
	}
	ctx := r.Context()
	if err := d.unlinkYes(ctx, g.Code); err != nil {
		log.Printf("[emotion] yes unlink: %v", err)
		httpx.WriteError(w, http.StatusBadGateway, "Yes ABMCY ne répond pas. Réessayez dans un instant.")
		return
	}
	col := db.Collection(models.PrintGadgetsCollection)
	if _, err := col.UpdateOne(ctx, bson.M{"_id": g.ID}, bson.M{"$set": bson.M{"yesGroupId": "", "yesRelie": "", "updatedAt": time.Now()}}); err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	// L'autre tableau du duo garde sa conversation, il n'est simplement plus relie a celui-ci.
	if g.YesRelie != "" {
		if _, err := col.UpdateOne(ctx, bson.M{"code": g.YesRelie, "yesRelie": g.Code}, bson.M{"$set": bson.M{"yesRelie": ""}}); err != nil {
			log.Printf("[emotion] duo: %v", err)
		}
	}
	g.YesGroupID, g.YesRelie = "", ""
	d.logPrint(r, "adminUnlinkPrintYes", "delie de Yes", g)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true, "gadget": printGadgetRow{PrintGadget: *g}})
}

// printPersonnes : les prenoms seuls, pour la page publique.
func printPersonnes(g *models.PrintGadget) []string {
	out := make([]string, 0, len(g.Membres))
	for _, m := range g.Membres {
		if m.Nom != "" {
			out = append(out, m.Nom)
		}
	}
	return out
}
