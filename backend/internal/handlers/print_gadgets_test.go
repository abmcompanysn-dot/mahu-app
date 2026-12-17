package handlers

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo/integration/mtest"

	"mahu-backend/internal/authutil"
	"mahu-backend/internal/config"
	"mahu-backend/internal/db"
	"mahu-backend/internal/legacyauth"
	"mahu-backend/internal/models"
)

const printTestSecret = "cle-de-test-uniquement-0123456789"

func printTestDeps() *Deps {
	return &Deps{Env: &config.Env{JWTSecret: printTestSecret, PublicSiteURL: "https://exemple.test"}}
}

func printTestGadget(t *testing.T) (models.PrintGadget, string) {
	t.Helper()
	code, err := randomPrintCode(printCodeLength)
	if err != nil {
		t.Fatal(err)
	}
	shown, hash, err := newPrintSecret()
	if err != nil {
		t.Fatal(err)
	}
	return models.PrintGadget{
		ID: primitive.NewObjectID(), Code: code, Type: "tableau", AvecQR: true, Statut: models.PrintStatutActif,
		ClientNom: "CLIENT-PRIVE", ClientContact: "CONTACT-PRIVE", NoteAtelier: "NOTE-PRIVEE", EmailAvis: "avis@exemple.test",
		Pour: "Awa", Titre: "Joyeux anniversaire", Mots: []models.PrintMot{{ID: "m1", Texte: "Bonjour"}},
		ReponsesOuvertes: true, SecretHash: hash, SecretVersion: 3,
	}, shown
}

// found / none : reponses simulees de MongoDB pour un Find.
func found(t *testing.T, docs ...any) bson.D {
	t.Helper()
	batch := make([]bson.D, len(docs))
	for i, doc := range docs {
		raw, err := bson.Marshal(doc)
		if err != nil {
			t.Fatal(err)
		}
		if err := bson.Unmarshal(raw, &batch[i]); err != nil {
			t.Fatal(err)
		}
	}
	return mtest.CreateCursorResponse(0, "test.print", mtest.FirstBatch, batch...)
}

func modified(n int) bson.D { return mtest.CreateSuccessResponse(bson.E{Key: "n", Value: n}) }

func printMock(t *testing.T, name string, fn func(mt *mtest.T)) {
	t.Helper()
	mt := mtest.New(t, mtest.NewOptions().ClientType(mtest.Mock))
	mt.Run(name, func(mt *mtest.T) {
		previous := db.DB
		db.DB = mt.Client.Database("test")
		defer func() { db.DB = previous }()
		fn(mt)
	})
}

func printRequest(method, body, token string) *http.Request {
	r := httptest.NewRequest(method, "/", strings.NewReader(body))
	if token != "" {
		r.Header.Set("Authorization", "Bearer "+token)
	}
	return r
}

func TestPrintCodes(t *testing.T) {
	seen := map[string]bool{}
	for i := 0; i < 2000; i++ {
		code, err := randomPrintCode(printCodeLength)
		if err != nil {
			t.Fatal(err)
		}
		if !printCodeRe.MatchString(code) || seen[code] {
			t.Fatalf("code invalide ou deja tire : %s", code)
		}
		seen[code] = true
	}
	shown, hash, err := newPrintSecret()
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(hash, normalizePrintSecret(shown)) {
		t.Fatal("le code secret est lisible dans l'empreinte")
	}
	for _, typed := range []string{shown, strings.ToLower(shown), strings.ReplaceAll(shown, "-", ""), " " + strings.ReplaceAll(shown, "-", " ") + " "} {
		if ok, _, _ := legacyauth.VerifyPassword(hash, normalizePrintSecret(typed)); !ok {
			t.Errorf("code secret refuse a tort : %q", typed)
		}
	}
}

func TestPrintInputLimits(t *testing.T) {
	str := func(s string) *string { return &s }
	long := strings.Repeat("é", printMaxTexte+1)
	many := make([]models.PrintMot, printMaxMots+1)
	for name, in := range map[string]printGadgetInput{
		"type inconnu":     {Type: str("fusee")},
		"couleur":          {CouleurTheme: str("red;background:url(x)")},
		"image etrangere":  {URLPhoto: str("https://autre-site.test/x.jpg")},
		"image javascript": {URLPhoto: str("javascript:alert(1)")},
		"email":            {EmailAvis: str("a@b.test\r\nBcc: c@d.test")},
		"statut":           {Statut: str("admin")},
		"texte trop long":  {printContentInput: printContentInput{Mots: &[]models.PrintMot{{Texte: long}}}},
		"trop de mots":     {printContentInput: printContentInput{Mots: &many}},
		"mot sans texte":   {printContentInput: printContentInput{Mots: &[]models.PrintMot{{Titre: "Seul"}}}},
	} {
		g := models.PrintGadget{Type: "mug"}
		if err := in.apply(&g); err == nil {
			t.Errorf("accepte a tort : %s", name)
		}
	}
	// Le texte reste du texte : balises gardees telles quelles (React les
	// affiche sans les executer), caracteres de deguisement retires.
	if got := cleanPrintText("a‮b\x00c\r\nd 👩🏾‍🎨 <b>", true); got != "abc\nd 👩🏾‍🎨 <b>" {
		t.Errorf("nettoyage inattendu : %q", got)
	}
}

func TestPrintPublicPageHidesPrivateData(t *testing.T) {
	g, _ := printTestGadget(t)
	out, _ := json.Marshal(printPublicMap(&g, []models.PrintReply{
		{Nom: "Awa", Texte: "REPONSE-PRIVEE"},
		{Nom: "Moussa", Texte: "reponse publiee", Publiee: true},
	}))
	for _, private := range []string{"PRIVE", "avis@exemple.test", g.SecretHash, g.ID.Hex(), "secret"} {
		if strings.Contains(string(out), private) {
			t.Errorf("la page publique contient %q : %s", private, out)
		}
	}
	if !strings.Contains(string(out), "reponse publiee") {
		t.Error("la reponse publiee manque")
	}
	full, _ := json.Marshal(g)
	if strings.Contains(string(full), g.SecretHash) {
		t.Error("l'empreinte du code secret sort dans le JSON de l'admin")
	}
}

func TestPrintPageNotFound(t *testing.T) {
	d := printTestDeps()
	body := ""
	check := func(t *testing.T, w *httptest.ResponseRecorder) {
		t.Helper()
		if w.Code != http.StatusNotFound {
			t.Fatalf("attendu 404, recu %d", w.Code)
		}
		if body == "" {
			body = w.Body.String()
		}
		if w.Body.String() != body {
			t.Fatalf("les 404 different : %q / %q", w.Body.String(), body)
		}
	}
	printMock(t, "code mal forme", func(mt *mtest.T) {
		for _, code := range []string{"", "demo", "ABCDEFGHJKMN", "abcdefghjkm1", `{"$ne":null}`, "abcdefghjkmnp"} {
			w := httptest.NewRecorder()
			d.GetPrintPage(w, printRequest("GET", "", ""), code)
			check(mt.T, w)
		}
		if ev := mt.GetStartedEvent(); ev != nil {
			mt.Fatalf("un code mal forme a atteint la base : %s", ev.CommandName)
		}
	})
	for name, change := range map[string]func(*models.PrintGadget){
		"pause":   func(g *models.PrintGadget) { g.Statut = models.PrintStatutPause },
		"bloque":  func(g *models.PrintGadget) { g.Statut = models.PrintStatutBloque },
		"sans qr": func(g *models.PrintGadget) { g.AvecQR = false },
	} {
		printMock(t, name, func(mt *mtest.T) {
			g, _ := printTestGadget(mt.T)
			change(&g)
			mt.AddMockResponses(found(mt.T, g), found(mt.T, g))
			w := httptest.NewRecorder()
			d.GetPrintPage(w, printRequest("GET", "", ""), g.Code)
			check(mt.T, w)
			w = httptest.NewRecorder()
			d.SubmitPrintReply(w, printRequest("POST", `{"texte":"bonjour"}`, ""), g.Code)
			check(mt.T, w)
		})
	}
}

func TestPrintReply(t *testing.T) {
	d := printTestDeps()
	printMock(t, "enregistree privee", func(mt *mtest.T) {
		g, _ := printTestGadget(mt.T)
		g.EmailAvis = ""
		mt.AddMockResponses(found(mt.T, g), found(mt.T, bson.M{"n": 0}), mtest.CreateSuccessResponse())
		w := httptest.NewRecorder()
		d.SubmitPrintReply(w, printRequest("POST", `{"nom":" Awa ","texte":"Merci !","publiee":true,"lue":true}`, ""), g.Code)
		if w.Code != http.StatusOK {
			mt.Fatalf("recu %d : %s", w.Code, w.Body)
		}
		var doc bson.Raw
		for ev := mt.GetStartedEvent(); ev != nil; ev = mt.GetStartedEvent() {
			if ev.CommandName == "insert" {
				doc = ev.Command.Lookup("documents", "0").Document()
			}
		}
		if doc == nil {
			mt.Fatal("rien n'a ete enregistre")
		}
		if doc.Lookup("publiee").Boolean() || doc.Lookup("lue").Boolean() {
			mt.Error("le visiteur a pu publier lui-meme sa reponse")
		}
		if doc.Lookup("nom").StringValue() != "Awa" || doc.Lookup("gadgetId").ObjectID() != g.ID {
			mt.Errorf("reponse inattendue : %s", doc)
		}
	})
	for name, c := range map[string]struct {
		body   string
		closed bool
		code   int
	}{
		"vide":      {`{"texte":"  \n "}`, false, http.StatusBadRequest},
		"trop long": {`{"texte":"` + strings.Repeat("a", 1501) + `"}`, false, http.StatusBadRequest},
		"fermees":   {`{"texte":"bonjour"}`, true, http.StatusForbidden},
		"robot":     {`{"texte":"achetez","site":"http://spam.test"}`, false, http.StatusOK},
	} {
		printMock(t, name, func(mt *mtest.T) {
			g, _ := printTestGadget(mt.T)
			g.ReponsesOuvertes = !c.closed
			mt.AddMockResponses(found(mt.T, g))
			w := httptest.NewRecorder()
			d.SubmitPrintReply(w, printRequest("POST", c.body, ""), g.Code)
			if w.Code != c.code {
				mt.Fatalf("attendu %d, recu %d", c.code, w.Code)
			}
			for ev := mt.GetStartedEvent(); ev != nil; ev = mt.GetStartedEvent() {
				if ev.CommandName == "insert" {
					mt.Fatal("la reponse a ete enregistree a tort")
				}
			}
		})
	}
}

func TestPrintOwnerSession(t *testing.T) {
	d := printTestDeps()
	printMock(t, "bon code", func(mt *mtest.T) {
		g, shown := printTestGadget(mt.T)
		mt.AddMockResponses(found(mt.T, g))
		w := httptest.NewRecorder()
		d.OpenPrintOwnerSession(w, printRequest("POST", `{"secret":"`+strings.ToLower(shown)+`"}`, ""), g.Code)
		var out struct{ Token string }
		if w.Code != http.StatusOK || json.Unmarshal(w.Body.Bytes(), &out) != nil || out.Token == "" {
			mt.Fatalf("recu %d : %s", w.Code, w.Body)
		}
		claims, err := authutil.VerifyPrintToken(printTestSecret, out.Token)
		if err != nil || !printTokenMatches(claims, &g) {
			mt.Fatal("jeton inutilisable")
		}
		// Ce jeton n'ouvre ni l'admin, ni un compte client.
		if _, err := authutil.VerifyAdminToken(printTestSecret, out.Token); err == nil {
			mt.Error("le jeton d'un gadget ouvre l'admin")
		}
		if _, err := authutil.VerifyUserToken(printTestSecret, out.Token); err == nil {
			mt.Error("le jeton d'un gadget ouvre un compte client")
		}
	})
	printMock(t, "refus identiques", func(mt *mtest.T) {
		g, _ := printTestGadget(mt.T)
		noSecret := g
		noSecret.SecretHash = "" // sans empreinte, un code vide ne doit pas passer
		mt.AddMockResponses(found(mt.T, g), found(mt.T), found(mt.T, noSecret))
		var first string
		for _, secret := range []string{"AAAAA-AAAAA", "AAAAA-AAAAA", ""} {
			w := httptest.NewRecorder()
			d.OpenPrintOwnerSession(w, printRequest("POST", `{"secret":"`+secret+`"}`, ""), g.Code)
			if w.Code != http.StatusUnauthorized {
				mt.Fatalf("attendu 401, recu %d", w.Code)
			}
			if first == "" {
				first = w.Body.String()
			}
			if w.Body.String() != first {
				mt.Error("le message revele si la page existe")
			}
		}
	})
}

func TestPrintOwnerAccess(t *testing.T) {
	d := printTestDeps()
	g, _ := printTestGadget(t)
	token := func(id string, version int) string {
		s, err := authutil.SignPrintToken(printTestSecret, id, version)
		if err != nil {
			t.Fatal(err)
		}
		return s
	}
	userToken, _ := authutil.SignUserToken(printTestSecret, g.ID.Hex(), "x@exemple.test", "user")
	foreign, _ := authutil.SignPrintToken("une-autre-cle-de-signature-000000", g.ID.Hex(), g.SecretVersion)
	blocked := g
	blocked.Statut = models.PrintStatutBloque
	for name, c := range map[string]struct {
		token  string
		gadget models.PrintGadget
	}{
		"sans jeton":         {"", g},
		"autre gadget":       {token(primitive.NewObjectID().Hex(), g.SecretVersion), g},
		"ancien code secret": {token(g.ID.Hex(), g.SecretVersion-1), g},
		"jeton de client":    {userToken, g},
		"autre signature":    {foreign, g},
		"page bloquee":       {token(g.ID.Hex(), g.SecretVersion), blocked},
	} {
		printMock(t, name, func(mt *mtest.T) {
			for _, call := range []func(http.ResponseWriter, *http.Request){
				func(w http.ResponseWriter, r *http.Request) { d.GetPrintOwner(w, r, g.Code) },
				func(w http.ResponseWriter, r *http.Request) { d.UpdatePrintOwner(w, r, g.Code) },
				func(w http.ResponseWriter, r *http.Request) {
					d.UpdatePrintOwnerReply(w, r, g.Code, primitive.NewObjectID().Hex())
				},
				func(w http.ResponseWriter, r *http.Request) {
					d.DeletePrintOwnerReply(w, r, g.Code, primitive.NewObjectID().Hex())
				},
			} {
				mt.ClearMockResponses()
				mt.AddMockResponses(found(mt.T, c.gadget))
				w := httptest.NewRecorder()
				call(w, printRequest("PATCH", `{"publiee":true}`, c.token))
				if w.Code != http.StatusUnauthorized {
					mt.Fatalf("attendu 401, recu %d : %s", w.Code, w.Body)
				}
			}
		})
	}
	printMock(t, "ne change que le contenu", func(mt *mtest.T) {
		mt.AddMockResponses(found(mt.T, g), modified(1), found(mt.T, g), found(mt.T))
		w := httptest.NewRecorder()
		d.UpdatePrintOwner(w, printRequest("PATCH",
			`{"titre":"Nouveau","enPause":true,"emailAvis":"pirate@exemple.test","clientNom":"X","statut":"actif","type":"mug","urlPhoto":"https://x.test/a.jpg"}`,
			token(g.ID.Hex(), g.SecretVersion)), g.Code)
		if w.Code != http.StatusOK {
			mt.Fatalf("recu %d : %s", w.Code, w.Body)
		}
		for ev := mt.GetStartedEvent(); ev != nil; ev = mt.GetStartedEvent() {
			if ev.CommandName != "update" {
				continue
			}
			set := ev.Command.Lookup("updates", "0", "u", "$set").Document()
			for _, forbidden := range []string{"emailAvis", "clientNom", "type", "urlPhoto", "secretHash", "code"} {
				if _, err := set.LookupErr(forbidden); err == nil {
					mt.Errorf("le proprietaire a pu changer %s", forbidden)
				}
			}
			if set.Lookup("titre").StringValue() != "Nouveau" || set.Lookup("statut").StringValue() != models.PrintStatutPause {
				mt.Errorf("modification inattendue : %s", set)
			}
		}
	})
	printMock(t, "reponse filtree par gadget", func(mt *mtest.T) {
		mt.AddMockResponses(found(mt.T, g), modified(0))
		w := httptest.NewRecorder()
		d.UpdatePrintOwnerReply(w, printRequest("PATCH", `{"publiee":true}`, token(g.ID.Hex(), g.SecretVersion)), g.Code, primitive.NewObjectID().Hex())
		if w.Code != http.StatusNotFound {
			mt.Fatalf("attendu 404, recu %d", w.Code)
		}
		for ev := mt.GetStartedEvent(); ev != nil; ev = mt.GetStartedEvent() {
			if ev.CommandName == "update" && ev.Command.Lookup("updates", "0", "q", "gadgetId").ObjectID() != g.ID {
				mt.Error("la reponse n'est pas filtree par gadget")
			}
		}
	})
}

func TestPrintTokenExpires(t *testing.T) {
	signed, err := authutil.SignPrintToken(printTestSecret, primitive.NewObjectID().Hex(), 1)
	if err != nil {
		t.Fatal(err)
	}
	claims, err := authutil.VerifyPrintToken(printTestSecret, signed)
	if err != nil {
		t.Fatal(err)
	}
	if left := time.Until(claims.ExpiresAt.Time); left > 2*time.Hour || left < time.Hour {
		t.Fatalf("duree inattendue : %s", left)
	}
}
