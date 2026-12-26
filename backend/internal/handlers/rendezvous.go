package handlers

// Prise de rendez-vous sur le profil public MAHU.
//
//   - l'admin ouvre l'option compte par compte (User.RdvEnabled,
//     PATCH /api/admin/users/{id}/rdv) ;
//   - le titulaire choisit ses horaires dans /dashboard/rendez-vous
//     (getRdvConfig / saveRdvConfig) et gere ses demandes (listRdv /
//     updateRdvStatus) ;
//   - le visiteur voit les creneaux libres (getRdvSlots) et en demande un
//     (bookRdv) : nom, WhatsApp, entreprise, motif. La demande arrive par
//     e-mail au titulaire et s'ajoute a ses contacts (canal « Rendez-vous »).
//
// Heures de Dakar (UTC+0, sans heure d'ete). Le creneau demande est recalcule
// cote serveur au moment de la reservation ; l'index unique partiel
// (ownerId, start, active) empeche deux reservations du meme creneau.

import (
	"context"
	"errors"
	"fmt"
	"html"
	"net/http"
	"net/mail"
	"sort"
	"strings"
	"time"
	"unicode/utf8"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"

	"mahu-backend/internal/db"
	"mahu-backend/internal/httpx"
	"mahu-backend/internal/models"
)

var (
	rdvFuseau = time.FixedZone("Africa/Dakar", 0)

	rdvDureesPermises = map[int]bool{15: true, 20: true, 30: true, 45: true, 60: true, 90: true, 120: true}
	rdvJours          = []string{"dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"}
	rdvMois           = []string{"janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"}

	// anti-abus : par titulaire, et par titulaire + numero du visiteur
	limitRdvProfil = attemptLimit{"rdv-profil", 40, time.Hour}
	limitRdvNumero = attemptLimit{"rdv-numero", 3, 24 * time.Hour}
)

const (
	rdvMaxCreneaux   = 600 // borne la reponse publique
	rdvIndisponible  = "La prise de rendez-vous n'est pas disponible sur ce profil."
	rdvCreneauPris   = "Ce créneau vient d'être pris. Choisissez-en un autre."
	rdvTropDeDemande = "Trop de demandes pour le moment. Réessayez plus tard."
)

func rdvConfigParDefaut(userID primitive.ObjectID) models.RdvConfig {
	plages := []models.RdvPlage{}
	for wd := 1; wd <= 5; wd++ {
		plages = append(plages, models.RdvPlage{Weekday: wd, Start: "09:00", End: "17:00"})
	}
	return models.RdvConfig{UserID: userID, Plages: plages, PauseStart: "13:00", PauseEnd: "14:00",
		Minutes: 60, Prevenance: 2, JoursAvance: 30}
}

// hhmm lit "09:30" en minutes depuis minuit (-1 si invalide).
func hhmm(s string) int {
	var h, m int
	if len(s) != 5 || s[2] != ':' {
		return -1
	}
	if _, err := fmt.Sscanf(s, "%02d:%02d", &h, &m); err != nil || h < 0 || h > 23 || m < 0 || m > 59 {
		return -1
	}
	return h*60 + m
}

func rdvDateLongue(t time.Time) string {
	t = t.In(rdvFuseau)
	return fmt.Sprintf("%s %d %s à %s", rdvJours[t.Weekday()], t.Day(), rdvMois[t.Month()-1], t.Format("15:04"))
}

func loadRdvConfig(ctx context.Context, userID primitive.ObjectID) (*models.RdvConfig, error) {
	var cfg models.RdvConfig
	err := db.Collection(models.RdvConfigsCollection).FindOne(ctx, bson.M{"_id": userID}).Decode(&cfg)
	if errors.Is(err, mongo.ErrNoDocuments) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &cfg, nil
}

// rdvOuvert : l'admin a ouvert l'option ET le titulaire a des horaires.
func rdvOuvert(user *models.User, cfg *models.RdvConfig) bool {
	return user != nil && user.RdvEnabled && !user.Disabled && !user.Managed && cfg != nil && len(cfg.Plages) > 0
}

type rdvJour struct {
	Date     string   `json:"date"`  // 2026-12-22
	Label    string   `json:"label"` // mardi 22 decembre
	Creneaux []string `json:"creneaux"`
}

// rdvCreneauxLibres calcule les creneaux encore libres, jour par jour.
func rdvCreneauxLibres(ctx context.Context, cfg *models.RdvConfig, now time.Time) ([]rdvJour, error) {
	now = now.In(rdvFuseau)
	debut := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, rdvFuseau)
	fin := debut.AddDate(0, 0, cfg.JoursAvance+1)

	// rendez-vous deja pris sur la periode (une marge avant pour les longs rendez-vous)
	cur, err := db.Collection(models.RdvCollection).Find(ctx, bson.M{
		"ownerId": cfg.UserID, "active": true,
		"start": bson.M{"$gte": debut.Add(-4 * time.Hour), "$lt": fin},
	}, options.Find().SetProjection(bson.M{"start": 1, "minutes": 1}))
	if err != nil {
		return nil, err
	}
	var pris []models.Rdv
	if err := cur.All(ctx, &pris); err != nil {
		return nil, err
	}
	return rdvCalculer(cfg, pris, now), nil
}

// rdvCalculer : creneaux des plages horaires, hors pause, hors delai de
// prevenance et hors rendez-vous deja pris (pris).
func rdvCalculer(cfg *models.RdvConfig, pris []models.Rdv, now time.Time) []rdvJour {
	now = now.In(rdvFuseau)
	debut := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, rdvFuseau)
	pauseA, pauseB := hhmm(cfg.PauseStart), hhmm(cfg.PauseEnd)
	duree := time.Duration(cfg.Minutes) * time.Minute
	limite := now.Add(time.Duration(cfg.Prevenance) * time.Hour)
	jours := []rdvJour{}
	total := 0
	for i := 0; i <= cfg.JoursAvance && total < rdvMaxCreneaux; i++ {
		jour := debut.AddDate(0, 0, i)
		heures := []string{}
		vus := map[int]bool{}
		for _, p := range cfg.Plages {
			if p.Weekday != int(jour.Weekday()) {
				continue
			}
			a, b := hhmm(p.Start), hhmm(p.End)
			for m := a; m >= 0 && m+cfg.Minutes <= b; m += cfg.Minutes {
				if vus[m] {
					continue
				}
				// la pause coupe les creneaux qui la chevauchent
				if pauseA >= 0 && pauseB > pauseA && m < pauseB && pauseA < m+cfg.Minutes {
					continue
				}
				t := jour.Add(time.Duration(m) * time.Minute)
				if t.Before(limite) {
					continue
				}
				libre := true
				for _, r := range pris {
					rFin := r.Start.Add(time.Duration(r.Minutes) * time.Minute)
					if t.Before(rFin) && r.Start.Before(t.Add(duree)) {
						libre = false
						break
					}
				}
				if libre {
					vus[m] = true
					heures = append(heures, t.Format("15:04"))
				}
			}
		}
		if len(heures) > 0 {
			sort.Strings(heures)
			total += len(heures)
			jours = append(jours, rdvJour{Date: jour.Format("2006-01-02"),
				Label: fmt.Sprintf("%s %d %s", rdvJours[jour.Weekday()], jour.Day(), rdvMois[jour.Month()-1]), Creneaux: heures})
		}
	}
	return jours
}

// rdvTitulaire retrouve le compte qui porte une adresse de profil.
func rdvTitulaire(ctx context.Context, profileURL string) (*models.User, error) {
	if strings.TrimSpace(profileURL) == "" {
		return nil, nil
	}
	ref, err := findProfileOwnerByURL(ctx, profileURL)
	if err != nil || ref == nil {
		return nil, err
	}
	var u models.User
	if err := db.Collection(models.UsersCollection).FindOne(ctx, bson.M{"_id": ref.ID}).Decode(&u); err != nil {
		return nil, err
	}
	return &u, nil
}

// ---------- public ----------

func (d *Deps) legacyGetRdvSlots(ctx context.Context, payload map[string]any) (map[string]any, error) {
	owner, err := rdvTitulaire(ctx, str(payload, "profileUrl"))
	if err != nil {
		return nil, err
	}
	var cfg *models.RdvConfig
	if owner != nil {
		if cfg, err = loadRdvConfig(ctx, owner.ID); err != nil {
			return nil, err
		}
	}
	if !rdvOuvert(owner, cfg) {
		return map[string]any{"success": false, "error": rdvIndisponible}, nil
	}
	jours, err := rdvCreneauxLibres(ctx, cfg, time.Now())
	if err != nil {
		return nil, err
	}
	return map[string]any{"success": true, "jours": jours, "minutes": cfg.Minutes, "lieu": cfg.Lieu, "note": cfg.Note}, nil
}

// rdvTexte : saisie du visiteur, bornee. Les champs d'une ligne perdent leurs
// retours a la ligne (le nom finit dans l'objet d'un e-mail).
func rdvTexte(payload map[string]any, key string, max int) string {
	v := strings.ReplaceAll(str(payload, key), "\r", "")
	if key != "motif" && key != "note" {
		v = strings.Join(strings.Fields(v), " ")
	}
	v = strings.TrimSpace(v)
	if utf8.RuneCountInString(v) > max {
		v = string([]rune(v)[:max])
	}
	return v
}

func (d *Deps) legacyBookRdv(ctx context.Context, payload map[string]any) (map[string]any, error) {
	profileURL := strings.ToLower(strings.TrimSpace(str(payload, "profileUrl")))
	nom := rdvTexte(payload, "nom", 80)
	tel := rdvTexte(payload, "telephone", 30)
	email := strings.ToLower(rdvTexte(payload, "email", 120))
	entreprise := rdvTexte(payload, "entreprise", 100)
	motif := rdvTexte(payload, "motif", 500)
	date, heure := str(payload, "date"), str(payload, "heure")

	chiffres := nonDigitRegexp.ReplaceAllString(tel, "")
	if nom == "" || len(chiffres) < 8 || len(chiffres) > 15 {
		return map[string]any{"success": false, "error": "Indiquez votre nom et un numéro WhatsApp ou de téléphone valide."}, nil
	}
	if email != "" {
		if a, err := mail.ParseAddress(email); err != nil || a.Address != email {
			return map[string]any{"success": false, "error": "L'adresse e-mail n'est pas valide."}, nil
		}
	}
	jour, err := time.ParseInLocation("2006-01-02 15:04", date+" "+heure, rdvFuseau)
	if err != nil {
		return map[string]any{"success": false, "error": "Choisissez un créneau."}, nil
	}

	owner, err := rdvTitulaire(ctx, profileURL)
	if err != nil {
		return nil, err
	}
	var cfg *models.RdvConfig
	if owner != nil {
		if cfg, err = loadRdvConfig(ctx, owner.ID); err != nil {
			return nil, err
		}
	}
	if !rdvOuvert(owner, cfg) {
		return map[string]any{"success": false, "error": rdvIndisponible}, nil
	}
	if !limitRdvProfil.take(ctx, owner.ID.Hex()) || !limitRdvNumero.take(ctx, owner.ID.Hex()+":"+chiffres) {
		return map[string]any{"success": false, "error": rdvTropDeDemande}, nil
	}

	// le creneau doit faire partie des creneaux libres a cet instant
	jours, err := rdvCreneauxLibres(ctx, cfg, time.Now())
	if err != nil {
		return nil, err
	}
	offert := false
	for _, j := range jours {
		if j.Date == date {
			for _, h := range j.Creneaux {
				if h == heure {
					offert = true
				}
			}
		}
	}
	if !offert {
		return map[string]any{"success": false, "error": rdvCreneauPris}, nil
	}

	now := time.Now()
	rdv := models.Rdv{OwnerID: owner.ID, ProfileURL: profileURL, Start: jour.UTC(), Minutes: cfg.Minutes,
		Nom: nom, Telephone: tel, Email: email, Entreprise: entreprise, Motif: motif,
		Statut: models.RdvEnAttente, Active: true, CreatedAt: now, UpdatedAt: now}
	if _, err := db.Collection(models.RdvCollection).InsertOne(ctx, rdv); err != nil {
		if mongo.IsDuplicateKeyError(err) {
			return map[string]any{"success": false, "error": rdvCreneauPris}, nil
		}
		return nil, err
	}

	quand := rdvDateLongue(jour)
	// la demande rejoint aussi ses contacts (Mes Contacts, export, Google Sheet)
	message := "Rendez-vous demandé pour le " + quand
	if entreprise != "" {
		message += " - Entreprise : " + entreprise
	}
	if motif != "" {
		message += " - Motif : " + motif
	}
	if email != "" {
		message += " - E-mail : " + email
	}
	_, _ = db.Collection(models.ProspectsCollection).InsertOne(ctx, models.Prospect{
		ProfileOwnerID: owner.ID, DateCapture: now, Nom: nom, Contact: "WhatsApp : " + tel,
		Message: message, Canal: "Rendez-vous"})

	if owner.Email != "" && !strings.HasSuffix(owner.Email, ".invalid") {
		dest := owner.Email
		go func() {
			lien := d.Env.AppURL + "/dashboard/rendez-vous"
			sujet := sansAccents(fmt.Sprintf("Nouveau rendez-vous - %s, %s", nom, quand))
			if err := d.Email.Send(dest, sujet, rdvNotificationHTML(nom, tel, email, entreprise, motif, quand, lien)); err != nil {
				d.logAction(context.Background(), "bookRdv", models.LogStatusError, "Erreur envoi email rendez-vous: "+err.Error(), dest)
			}
		}()
	}
	return map[string]any{"success": true, "quand": quand}, nil
}

func rdvNotificationHTML(nom, tel, email, entreprise, motif, quand, lien string) string {
	wa := leadWhatsAppURL("whatsapp " + tel)
	ligne := func(k, v string) string {
		if v == "" {
			return ""
		}
		return fmt.Sprintf(`<p style="margin: 5px 0; font-size: 15px;"><strong>%s :</strong> %s</p>`, k, html.EscapeString(v))
	}
	bouton := ""
	if wa != "" {
		bouton = fmt.Sprintf(`<p style="margin: 20px 0 0 0;"><a href="%s" style="background-color: #25D366; color: #ffffff; padding: 12px 22px; text-decoration: none; font-weight: 600; font-size: 14px; display: inline-block; border-radius: 6px;">Répondre sur WhatsApp</a></p>`, wa)
	}
	return fmt.Sprintf(`
    <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #eeeeee;">
      <div style="background-color: #000000; padding: 30px 20px; text-align: center;">
        <img src="https://mahu.cards/r/logo.png" alt="Mahu Logo" style="height: 50px;">
      </div>
      <div style="padding: 40px 30px; color: #1a1a1a; line-height: 1.8; font-size: 16px;">
        <h2 style="color: #000000; margin-top: 0; font-weight: 300; letter-spacing: 1px; text-transform: uppercase; font-size: 22px; text-align: center; margin-bottom: 10px;">Nouveau rendez-vous</h2>
        <p style="text-align: center; font-size: 24px; font-weight: 700; color: #000; margin: 0 0 30px 0;">%s</p>
        <p>Bonjour,</p>
        <p><strong>%s</strong> demande un rendez-vous depuis votre carte Mahu. Confirmez-le ou annulez-le dans votre espace.</p>
        <div style="background-color: #f9f9f9; padding: 25px; border-left: 4px solid #000000; margin: 30px 0; border-radius: 0 8px 8px 0;">
          %s%s%s%s%s
          %s
        </div>
        <div style="text-align: center; margin: 40px 0;">
          <a href="%s" style="background-color: #000000; color: #ffffff; padding: 16px 32px; text-decoration: none; font-weight: 500; font-size: 14px; display: inline-block; letter-spacing: 1px; text-transform: uppercase;">Voir mes rendez-vous</a>
        </div>
      </div>
    </div>`, html.EscapeString(quand), html.EscapeString(nom),
		ligne("NOM", nom), ligne("WHATSAPP", tel), ligne("ENTREPRISE", entreprise), ligne("E-MAIL", email), ligne("MOTIF", motif),
		bouton, lien)
}

// ---------- titulaire (connecte) ----------

func rdvTitulaireConnecte(user *models.User) (map[string]any, bool) {
	if user == nil || user.ID.IsZero() {
		return map[string]any{"success": false, "error": "Connexion requise."}, false
	}
	if !user.RdvEnabled {
		return map[string]any{"success": false, "error": "La prise de rendez-vous n'est pas encore activée pour votre compte. Contactez MAHU."}, false
	}
	return nil, true
}

func (d *Deps) legacyGetRdvConfig(ctx context.Context, user *models.User) (map[string]any, error) {
	if res, ok := rdvTitulaireConnecte(user); !ok {
		return res, nil
	}
	cfg, err := loadRdvConfig(ctx, user.ID)
	if err != nil {
		return nil, err
	}
	configure := cfg != nil
	if cfg == nil {
		def := rdvConfigParDefaut(user.ID)
		cfg = &def
	}
	return map[string]any{"success": true, "configure": configure, "config": cfg, "profileUrl": user.ProfileURL}, nil
}

func (d *Deps) legacySaveRdvConfig(ctx context.Context, payload map[string]any, user *models.User) (map[string]any, error) {
	if res, ok := rdvTitulaireConnecte(user); !ok {
		return res, nil
	}
	cfg := models.RdvConfig{UserID: user.ID, UpdatedAt: time.Now(),
		Minutes: intField(payload, "minutes", 60), Prevenance: intField(payload, "prevenance", 2),
		JoursAvance: intField(payload, "joursAvance", 30),
		PauseStart:  str(payload, "pauseStart"), PauseEnd: str(payload, "pauseEnd"),
		Lieu: rdvTexte(payload, "lieu", 120), Note: rdvTexte(payload, "note", 300)}
	if !rdvDureesPermises[cfg.Minutes] {
		return map[string]any{"success": false, "error": "Durée de rendez-vous non prise en charge."}, nil
	}
	if cfg.Prevenance < 0 || cfg.Prevenance > 72 || cfg.JoursAvance < 1 || cfg.JoursAvance > 90 {
		return map[string]any{"success": false, "error": "Délais non valides."}, nil
	}
	if cfg.PauseStart == "" && cfg.PauseEnd == "" {
		// pas de pause
	} else if a, b := hhmm(cfg.PauseStart), hhmm(cfg.PauseEnd); a < 0 || b <= a {
		return map[string]any{"success": false, "error": "La pause doit avoir une heure de début et une heure de fin."}, nil
	}

	plages, _ := payload["plages"].([]any)
	if len(plages) > 21 {
		return map[string]any{"success": false, "error": "Trop de plages horaires."}, nil
	}
	for _, raw := range plages {
		m, _ := raw.(map[string]any)
		p := models.RdvPlage{Weekday: intField(m, "weekday", -1), Start: str(m, "start"), End: str(m, "end")}
		a, b := hhmm(p.Start), hhmm(p.End)
		if p.Weekday < 0 || p.Weekday > 6 || a < 0 || b < 0 || b-a < cfg.Minutes {
			return map[string]any{"success": false, "error": fmt.Sprintf("Horaires du %s : la fin doit être au moins %d min après le début.", rdvJours[max(0, min(6, p.Weekday))], cfg.Minutes)}, nil
		}
		cfg.Plages = append(cfg.Plages, p)
	}
	if _, err := db.Collection(models.RdvConfigsCollection).ReplaceOne(ctx, bson.M{"_id": user.ID}, cfg, options.Replace().SetUpsert(true)); err != nil {
		return nil, err
	}
	invalidateUserProfiles(ctx, user)
	return map[string]any{"success": true}, nil
}

func (d *Deps) legacyListRdv(ctx context.Context, payload map[string]any, user *models.User) (map[string]any, error) {
	if res, ok := rdvTitulaireConnecte(user); !ok {
		return res, nil
	}
	now := time.Now()
	filtre := bson.M{"ownerId": user.ID}
	tri := 1
	if str(payload, "scope") == "passes" {
		filtre["start"] = bson.M{"$lt": now.Add(-time.Hour)}
		tri = -1
	} else {
		filtre["start"] = bson.M{"$gte": now.Add(-time.Hour)}
	}
	cur, err := db.Collection(models.RdvCollection).Find(ctx, filtre,
		options.Find().SetSort(bson.D{{Key: "start", Value: tri}}).SetLimit(300))
	if err != nil {
		return nil, err
	}
	var liste []models.Rdv
	if err := cur.All(ctx, &liste); err != nil {
		return nil, err
	}
	out := make([]map[string]any, 0, len(liste))
	for _, r := range liste {
		t := r.Start.In(rdvFuseau)
		out = append(out, map[string]any{
			"id": r.ID.Hex(), "start": r.Start, "date": t.Format("2006-01-02"), "heure": t.Format("15:04"),
			"quand": rdvDateLongue(r.Start), "minutes": r.Minutes, "nom": r.Nom, "telephone": r.Telephone,
			"email": r.Email, "entreprise": r.Entreprise, "motif": r.Motif, "statut": r.Statut,
			"whatsapp": leadWhatsAppURL("whatsapp " + r.Telephone), "createdAt": r.CreatedAt,
		})
	}
	return map[string]any{"success": true, "rendezVous": out}, nil
}

func (d *Deps) legacyUpdateRdvStatus(ctx context.Context, payload map[string]any, user *models.User) (map[string]any, error) {
	if res, ok := rdvTitulaireConnecte(user); !ok {
		return res, nil
	}
	id, err := primitive.ObjectIDFromHex(str(payload, "id"))
	statut := str(payload, "statut")
	if err != nil || (statut != models.RdvConfirme && statut != models.RdvAnnule) {
		return map[string]any{"success": false, "error": "Demande non valide."}, nil
	}
	var r models.Rdv
	if err := db.Collection(models.RdvCollection).FindOne(ctx, bson.M{"_id": id, "ownerId": user.ID}).Decode(&r); err != nil {
		return map[string]any{"success": false, "error": "Rendez-vous introuvable."}, nil
	}
	if r.Statut == models.RdvAnnule {
		return map[string]any{"success": false, "error": "Ce rendez-vous est déjà annulé."}, nil
	}
	set := bson.M{"statut": statut, "updatedAt": time.Now()}
	if statut == models.RdvAnnule {
		set["active"] = false // le creneau redevient libre
	}
	if _, err := db.Collection(models.RdvCollection).UpdateOne(ctx, bson.M{"_id": id, "ownerId": user.ID}, bson.M{"$set": set}); err != nil {
		return nil, err
	}

	// le visiteur qui a laisse son e-mail est prevenu
	if r.Email != "" {
		nomTitulaire := user.Name
		if p, err := findProfileByUserID(ctx, user.ID); err == nil && p != nil && p.NomComplet != "" {
			nomTitulaire = p.NomComplet
		}
		if nomTitulaire == "" {
			nomTitulaire = "Votre contact"
		}
		quand := rdvDateLongue(r.Start)
		sujet, phrase := sansAccents("Rendez-vous confirme - "+quand), "est confirmé"
		if statut == models.RdvAnnule {
			sujet, phrase = sansAccents("Rendez-vous annule - "+quand), "a dû être annulé"
		}
		dest := r.Email
		go func() {
			corps := fmt.Sprintf(`<div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #1a1a1a; line-height: 1.7; font-size: 16px;">
  <p>Bonjour %s,</p>
  <p>Votre rendez-vous avec <strong>%s</strong> le <strong>%s</strong> (heure de Dakar) %s.</p>
  <p style="color: #777; font-size: 13px;">Message envoyé par MAHU pour %s.</p></div>`,
				html.EscapeString(r.Nom), html.EscapeString(nomTitulaire), html.EscapeString(quand), phrase, html.EscapeString(nomTitulaire))
			if err := d.Email.Send(dest, sujet, corps); err != nil {
				d.logAction(context.Background(), "updateRdvStatus", models.LogStatusError, "Erreur envoi email visiteur: "+err.Error(), user.Email)
			}
		}()
	}
	return map[string]any{"success": true}, nil
}

// invalidateUserProfiles vide le cache des profils publics d'un compte
// (le bouton « Prendre rendez-vous » depend de l'option et des horaires).
func invalidateUserProfiles(ctx context.Context, user *models.User) {
	for _, slug := range []string{user.ProfileURL, user.ProfileURL2, user.ProfileURL3} {
		if slug != "" {
			_ = db.InvalidateCache(ctx, profileCacheKey(slug))
		}
	}
	// profils supplementaires du meme compte (multi-profils)
	var extras []models.ExtraProfile
	if cur, err := db.Collection(models.ExtraProfilesCollection).Find(ctx, bson.M{"userId": user.ID}); err == nil && cur.All(ctx, &extras) == nil {
		for _, ep := range extras {
			_ = db.InvalidateCache(ctx, profileCacheKey(ep.Slug))
		}
	}
}

// rdvActifPourProfil : valeur de Rdv_Actif dans les donnees du profil public.
func rdvActifPourProfil(ctx context.Context, user *models.User) string {
	if user == nil || !user.RdvEnabled {
		return ""
	}
	cfg, err := loadRdvConfig(ctx, user.ID)
	if err != nil || !rdvOuvert(user, cfg) {
		return ""
	}
	return "OUI"
}

// ---------- admin ----------

// SetUserRdvEnabled ouvre ou ferme la prise de rendez-vous d'un compte
// (PATCH /api/admin/users/{id}/rdv, body {"rdvEnabled": true}).
func (d *Deps) SetUserRdvEnabled(w http.ResponseWriter, r *http.Request, userIDHex string) {
	var req struct {
		RdvEnabled bool `json:"rdvEnabled"`
	}
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Invalid payload")
		return
	}
	userID, err := primitive.ObjectIDFromHex(userIDHex)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "Invalid user id")
		return
	}
	ctx := r.Context()
	var user models.User
	err = db.Collection(models.UsersCollection).FindOneAndUpdate(ctx, bson.M{"_id": userID},
		bson.M{"$set": bson.M{"rdvEnabled": req.RdvEnabled, "updatedAt": time.Now()}},
		options.FindOneAndUpdate().SetReturnDocument(options.After)).Decode(&user)
	if errors.Is(err, mongo.ErrNoDocuments) {
		httpx.WriteError(w, http.StatusNotFound, "Utilisateur introuvable")
		return
	}
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
		return
	}
	// Sans horaires, le bouton n'apparait pas : a l'ouverture, on pose les
	// horaires par defaut (lun-ven 9 h-17 h) si le titulaire n'en a pas encore.
	// Il les change ensuite dans « Mes rendez-vous ».
	if req.RdvEnabled {
		if err := poserHorairesParDefaut(ctx, user.ID); err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, "Erreur serveur")
			return
		}
	}
	invalidateUserProfiles(ctx, &user)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true})
}

// poserHorairesParDefaut cree les horaires par defaut d'un compte, sans
// toucher a ceux qu'il a deja enregistres.
func poserHorairesParDefaut(ctx context.Context, userID primitive.ObjectID) error {
	def := rdvConfigParDefaut(userID)
	_, err := db.Collection(models.RdvConfigsCollection).UpdateOne(ctx, bson.M{"_id": userID},
		bson.M{"$setOnInsert": bson.M{
			"plages": def.Plages, "pauseStart": def.PauseStart, "pauseEnd": def.PauseEnd,
			"minutes": def.Minutes, "prevenance": def.Prevenance, "joursAvance": def.JoursAvance,
			"updatedAt": time.Now(),
		}}, options.Update().SetUpsert(true))
	return err
}

// sansAccents : objet d'e-mail en ASCII (l'envoi SMTP de secours ne l'encode pas).
var sansAccentsRemplacer = strings.NewReplacer(
	"à", "a", "â", "a", "ä", "a", "é", "e", "è", "e", "ê", "e", "ë", "e", "î", "i", "ï", "i",
	"ô", "o", "ö", "o", "ù", "u", "û", "u", "ü", "u", "ç", "c",
	"À", "A", "Â", "A", "É", "E", "È", "E", "Ê", "E", "Î", "I", "Ô", "O", "Ù", "U", "Û", "U", "Ç", "C",
)

func sansAccents(s string) string { return sansAccentsRemplacer.Replace(s) }
