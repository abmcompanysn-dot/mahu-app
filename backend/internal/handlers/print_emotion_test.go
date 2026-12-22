package handlers

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"go.mongodb.org/mongo-driver/mongo/integration/mtest"

	"mahu-backend/internal/models"
)

const yesTestToken = "jeton-de-test-yes-0123456789abcdef0123"

func TestCleanPrintMembres(t *testing.T) {
	got, err := cleanPrintMembres([]models.PrintMembre{
		{Nom: " Fatou ", Email: " Fatou@Exemple.TEST "},
		{Nom: "", Email: ""}, // ligne vide du formulaire
		{Nom: "Moussa", Email: "moussa@exemple.test"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || got[0].Nom != "Fatou" || got[0].Email != "fatou@exemple.test" {
		t.Fatalf("liste nettoyee inattendue : %+v", got)
	}

	many := make([]models.PrintMembre, yesMaxMembres+1)
	for i := range many {
		many[i] = models.PrintMembre{Nom: "P", Email: strings.Repeat("a", i+1) + "@exemple.test"}
	}
	for name, in := range map[string][]models.PrintMembre{
		"vide":          {},
		"sans prenom":   {{Email: "a@exemple.test"}},
		"e-mail faux":   {{Nom: "A", Email: "pas-un-email"}},
		"nom dans mail": {{Nom: "A", Email: "Awa <awa@exemple.test>"}},
		"doublon":       {{Nom: "A", Email: "a@exemple.test"}, {Nom: "B", Email: "A@exemple.test"}},
		"trop":          many,
	} {
		if _, err := cleanPrintMembres(in); err == nil {
			t.Errorf("%s : accepte alors qu'il faut refuser", name)
		}
	}
}

func TestYesTitle(t *testing.T) {
	membres := []models.PrintMembre{{Nom: "Fatou"}, {Nom: "Awa"}, {Nom: "Moussa"}}
	if got := yesTitle(&models.PrintGadget{Type: "tableau-union"}, membres); got != "💍 Fatou, Awa & Moussa" {
		t.Errorf("titre : %q", got)
	}
	if got := yesTitle(&models.PrintGadget{Type: "tableau-amour", Titre: "Nous deux"}, membres); got != "💞 Nous deux" {
		t.Errorf("titre : %q", got)
	}
	long := yesTitle(&models.PrintGadget{Type: "inconnu", Titre: strings.Repeat("é", 200)}, nil)
	if n := len([]rune(long)); n != yesMaxTitre || !strings.HasPrefix(long, "✨ ") {
		t.Errorf("titre long : %d caracteres %q", n, long)
	}
}

func TestPrintPublicPageConversation(t *testing.T) {
	g, _ := printTestGadget(t)
	g.Membres = []models.PrintMembre{{Nom: "Fatou", Email: "fatou-prive@exemple.test"}, {Nom: "Moussa", Email: "moussa-prive@exemple.test"}}

	out, _ := json.Marshal(printPublicMap(&g, nil))
	if strings.Contains(string(out), `"conversation":true`) || strings.Contains(string(out), "Fatou") {
		t.Errorf("sans conversation, rien ne doit apparaitre : %s", out)
	}

	g.YesGroupID = "11111111-2222-3333-4444-555555555555"
	out, _ = json.Marshal(printPublicMap(&g, nil))
	s := string(out)
	if !strings.Contains(s, `"conversation":true`) || !strings.Contains(s, `"personnes":["Fatou","Moussa"]`) {
		t.Errorf("conversation ou prenoms absents : %s", s)
	}
	for _, private := range []string{"prive@", g.YesGroupID} {
		if strings.Contains(s, private) {
			t.Errorf("la page publique contient %q : %s", private, s)
		}
	}
}

// fakeYes joue le port interne de Yes et garde la derniere demande recue.
type fakeYes struct {
	mu     sync.Mutex
	token  string
	method string
	path   string
	body   map[string]any
	status int
}

func (f *fakeYes) start(t *testing.T) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		f.mu.Lock()
		defer f.mu.Unlock()
		f.token, f.method, f.path, f.body = r.Header.Get("X-Emotion-Token"), r.Method, r.URL.Path, nil
		_ = json.NewDecoder(r.Body).Decode(&f.body)
		switch {
		case f.status != 0:
			w.WriteHeader(f.status)
			_, _ = w.Write([]byte(`{"error":"refus de test"}`))
		case r.Method == http.MethodDelete:
			w.WriteHeader(http.StatusNoContent)
		default:
			_, _ = w.Write([]byte(`{"groupId":"11111111-2222-3333-4444-555555555555","membres":[]}`))
		}
	}))
	t.Cleanup(srv.Close)
	return srv
}

func yesTestDeps(url string) *Deps {
	d := printTestDeps()
	d.Env.YesInternalURL, d.Env.YesEmotionToken = url, yesTestToken
	return d
}

func TestPrintLinkYes(t *testing.T) {
	fake := &fakeYes{}
	srv := fake.start(t)
	body := `{"membres":[{"nom":"Fatou","email":"fatou@exemple.test"},{"nom":"Moussa","email":"moussa@exemple.test"}]}`

	printMock(t, "conversation creee", func(mt *mtest.T) {
		g, _ := printTestGadget(mt.T)
		g.Type = "tableau-amour"
		g.URLPhoto = "https://res.cloudinary.com/demo/image/upload/v1/photo.jpg"
		mt.AddMockResponses(found(mt.T, g), modified(1), mtest.CreateSuccessResponse())
		w := httptest.NewRecorder()
		yesTestDeps(srv.URL).AdminLinkPrintYes(w, printRequest(http.MethodPost, body, ""), g.ID.Hex())
		if w.Code != http.StatusOK {
			mt.Fatalf("code %d : %s", w.Code, w.Body.String())
		}
		fake.mu.Lock()
		defer fake.mu.Unlock()
		if fake.token != yesTestToken || fake.method != http.MethodPost || fake.path != "/internal/emotion/boards" {
			mt.Errorf("appel Yes inattendu : %s %s (jeton bon : %v)", fake.method, fake.path, fake.token == yesTestToken)
		}
		codes, _ := fake.body["codes"].([]any)
		if len(codes) != 1 || codes[0] != g.Code || fake.body["photo"] != g.URLPhoto || fake.body["titre"] != "💞 Joyeux anniversaire" {
			mt.Errorf("demande envoyee a Yes : %v", fake.body)
		}
		if !strings.Contains(w.Body.String(), `"yesGroupId":"11111111-2222-3333-4444-555555555555"`) {
			mt.Errorf("reponse sans le groupe : %s", w.Body.String())
		}
	})

	printMock(t, "photo hors Cloudinary jamais envoyee", func(mt *mtest.T) {
		g, _ := printTestGadget(mt.T)
		g.URLPhoto = "https://ailleurs.test/photo.jpg"
		mt.AddMockResponses(found(mt.T, g), modified(1), mtest.CreateSuccessResponse())
		w := httptest.NewRecorder()
		yesTestDeps(srv.URL).AdminLinkPrintYes(w, printRequest(http.MethodPost, body, ""), g.ID.Hex())
		fake.mu.Lock()
		defer fake.mu.Unlock()
		if w.Code != http.StatusOK || fake.body["photo"] != "" {
			mt.Errorf("code %d, photo envoyee %v", w.Code, fake.body["photo"])
		}
	})

	printMock(t, "objet sans QR", func(mt *mtest.T) {
		g, _ := printTestGadget(mt.T)
		g.AvecQR = false
		mt.AddMockResponses(found(mt.T, g))
		w := httptest.NewRecorder()
		yesTestDeps(srv.URL).AdminLinkPrintYes(w, printRequest(http.MethodPost, body, ""), g.ID.Hex())
		if w.Code != http.StatusBadRequest {
			mt.Errorf("code %d", w.Code)
		}
	})

	printMock(t, "refus de Yes", func(mt *mtest.T) {
		refuse := &fakeYes{status: http.StatusBadRequest}
		g, _ := printTestGadget(mt.T)
		mt.AddMockResponses(found(mt.T, g))
		w := httptest.NewRecorder()
		yesTestDeps(refuse.start(mt.T).URL).AdminLinkPrintYes(w, printRequest(http.MethodPost, body, ""), g.ID.Hex())
		if w.Code != http.StatusBadRequest || !strings.Contains(w.Body.String(), "refus de test") {
			mt.Errorf("code %d : %s", w.Code, w.Body.String())
		}
	})

	printMock(t, "Yes en panne", func(mt *mtest.T) {
		panne := &fakeYes{status: http.StatusInternalServerError}
		g, _ := printTestGadget(mt.T)
		mt.AddMockResponses(found(mt.T, g))
		w := httptest.NewRecorder()
		yesTestDeps(panne.start(mt.T).URL).AdminLinkPrintYes(w, printRequest(http.MethodPost, body, ""), g.ID.Hex())
		if w.Code != http.StatusBadGateway {
			mt.Errorf("code %d : %s", w.Code, w.Body.String())
		}
	})
}

func TestPrintYesNotConfigured(t *testing.T) {
	for name, d := range map[string]*Deps{
		"sans adresse": printTestDeps(),
		"cle courte":   func() *Deps { d := yesTestDeps("http://yes.test"); d.Env.YesEmotionToken = "court"; return d }(),
	} {
		w := httptest.NewRecorder()
		d.AdminLinkPrintYes(w, printRequest(http.MethodPost, `{}`, ""), "000000000000000000000000")
		if w.Code != http.StatusServiceUnavailable {
			t.Errorf("%s : code %d", name, w.Code)
		}
		w = httptest.NewRecorder()
		d.AdminUnlinkPrintYes(w, printRequest(http.MethodDelete, "", ""), "000000000000000000000000")
		if w.Code != http.StatusServiceUnavailable {
			t.Errorf("%s (delier) : code %d", name, w.Code)
		}
	}
}

func TestPrintUnlinkYes(t *testing.T) {
	fake := &fakeYes{}
	srv := fake.start(t)
	printMock(t, "delie", func(mt *mtest.T) {
		g, _ := printTestGadget(mt.T)
		g.YesGroupID, g.YesRelie = "11111111-2222-3333-4444-555555555555", "abcdefghjkmn"
		mt.AddMockResponses(found(mt.T, g), modified(1), modified(1), mtest.CreateSuccessResponse())
		w := httptest.NewRecorder()
		yesTestDeps(srv.URL).AdminUnlinkPrintYes(w, printRequest(http.MethodDelete, "", ""), g.ID.Hex())
		if w.Code != http.StatusOK || strings.Contains(w.Body.String(), g.YesGroupID) {
			mt.Fatalf("code %d : %s", w.Code, w.Body.String())
		}
		fake.mu.Lock()
		defer fake.mu.Unlock()
		if fake.method != http.MethodDelete || fake.path != "/internal/emotion/boards/"+g.Code || fake.token != yesTestToken {
			mt.Errorf("appel Yes inattendu : %s %s", fake.method, fake.path)
		}
	})
}
