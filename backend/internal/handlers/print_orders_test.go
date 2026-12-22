package handlers

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo/integration/mtest"
)

func TestBuildPrintOrder(t *testing.T) {
	in := printOrderInput{Nom: " Awa ", Telephone: "+221 77 000 00 00", Message: "Pour  maman\r\nmerci"}
	in.Lignes = append(in.Lignes,
		struct {
			Article  string `json:"article"`
			Quantite int    `json:"quantite"`
		}{"mug", 2},
		struct {
			Article  string `json:"article"`
			Quantite int    `json:"quantite"`
		}{"amour", 0},
		struct {
			Article  string `json:"article"`
			Quantite int    `json:"quantite"`
		}{"mug", 1},
	)
	o, err := buildPrintOrder(&in)
	if err != nil {
		t.Fatal(err)
	}
	if len(o.Lignes) != 2 || o.Lignes[0].Quantite != 3 || o.Lignes[1].Quantite != 1 {
		t.Fatalf("lignes inattendues : %+v", o.Lignes)
	}
	if o.Total != 3*3500 || !o.Devis {
		t.Errorf("total %d devis %v", o.Total, o.Devis)
	}
	if o.Nom != "Awa" || o.Message != "Pour  maman\nmerci" {
		t.Errorf("texte nettoye : %q %q", o.Nom, o.Message)
	}
}

func TestPrintOrderRefused(t *testing.T) {
	ok := `"nom":"Awa","telephone":"77 000 00 00"`
	for name, body := range map[string]string{
		"sans article":   `{` + ok + `,"lignes":[]}`,
		"article faux":   `{` + ok + `,"lignes":[{"article":"voiture"}]}`,
		"quantite":       `{` + ok + `,"lignes":[{"article":"mug","quantite":51}]}`,
		"negatif":        `{` + ok + `,"lignes":[{"article":"mug","quantite":-2}]}`,
		"sans nom":       `{"telephone":"77 000 00 00","lignes":[{"article":"mug"}]}`,
		"telephone faux": `{"nom":"Awa","telephone":"appelez-moi","lignes":[{"article":"mug"}]}`,
		"trop court":     `{"nom":"Awa","telephone":"1234","lignes":[{"article":"mug"}]}`,
		"message long":   `{` + ok + `,"lignes":[{"article":"mug"}],"message":"` + strings.Repeat("a", 1501) + `"}`,
	} {
		printMock(t, name, func(mt *mtest.T) {
			w := httptest.NewRecorder()
			printTestDeps().SubmitPrintOrder(w, printRequest("POST", body, ""))
			if w.Code != http.StatusBadRequest {
				mt.Fatalf("attendu 400, recu %d : %s", w.Code, w.Body)
			}
			if ev := mt.GetStartedEvent(); ev != nil {
				mt.Fatalf("la base a ete touchee : %s", ev.CommandName)
			}
		})
	}
}

func TestPrintOrderSaved(t *testing.T) {
	printMock(t, "enregistree", func(mt *mtest.T) {
		mt.AddMockResponses(mtest.CreateSuccessResponse())
		w := httptest.NewRecorder()
		// Le prix envoye par le navigateur est ignore : il vient du catalogue.
		printTestDeps().SubmitPrintOrder(w, printRequest("POST",
			`{"nom":"Awa","telephone":"77 000 00 00","lignes":[{"article":"dames","quantite":1,"prixUnitaire":1}],"statut":"livree","total":1}`, ""))
		if w.Code != http.StatusCreated {
			mt.Fatalf("recu %d : %s", w.Code, w.Body)
		}
		var res struct {
			Numero string `json:"numero"`
			Total  int    `json:"total"`
		}
		if err := json.Unmarshal(w.Body.Bytes(), &res); err != nil || !strings.HasPrefix(res.Numero, "EM-") || len(res.Numero) != 9 || res.Total != 10000 {
			mt.Fatalf("reponse inattendue : %s", w.Body)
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
		if doc.Lookup("statut").StringValue() != "nouvelle" || doc.Lookup("total").AsInt64() != 10000 || doc.Lookup("numero").StringValue() != res.Numero {
			mt.Errorf("commande inattendue : %s", doc)
		}
	})
	printMock(t, "robot", func(mt *mtest.T) {
		w := httptest.NewRecorder()
		printTestDeps().SubmitPrintOrder(w, printRequest("POST", `{"nom":"Bot","telephone":"77 000 00 00","lignes":[{"article":"mug"}],"site":"http://spam.test"}`, ""))
		if w.Code != http.StatusCreated {
			mt.Fatalf("recu %d", w.Code)
		}
		if ev := mt.GetStartedEvent(); ev != nil {
			mt.Fatalf("un robot a ete enregistre : %s", ev.CommandName)
		}
	})
}

func TestAdminUpdatePrintOrder(t *testing.T) {
	id := primitive.NewObjectID().Hex()
	printMock(t, "statut faux", func(mt *mtest.T) {
		w := httptest.NewRecorder()
		printTestDeps().AdminUpdatePrintOrder(w, printRequest("PATCH", `{"statut":"payee-par-magie"}`, ""), id)
		if w.Code != http.StatusBadRequest {
			mt.Fatalf("attendu 400, recu %d", w.Code)
		}
	})
	printMock(t, "statut et note", func(mt *mtest.T) {
		mt.AddMockResponses(bson.D{{Key: "ok", Value: 1}, {Key: "n", Value: 1}, {Key: "nModified", Value: 1}})
		w := httptest.NewRecorder()
		printTestDeps().AdminUpdatePrintOrder(w, printRequest("PATCH", `{"statut":"confirmee","note":"Photos recues"}`, ""), id)
		if w.Code != http.StatusOK {
			mt.Fatalf("recu %d : %s", w.Code, w.Body)
		}
	})
}
