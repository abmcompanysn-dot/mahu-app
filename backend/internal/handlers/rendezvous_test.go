package handlers

import (
	"testing"
	"time"

	"mahu-backend/internal/models"
)

func rdvCfgTest() *models.RdvConfig {
	return &models.RdvConfig{
		Plages: []models.RdvPlage{
			{Weekday: 1, Start: "09:00", End: "17:00"}, // lundi
			{Weekday: 2, Start: "09:00", End: "12:00"}, // mardi matin
		},
		PauseStart: "13:00", PauseEnd: "14:00",
		Minutes: 60, Prevenance: 2, JoursAvance: 7,
	}
}

func TestHHMM(t *testing.T) {
	for in, want := range map[string]int{"09:00": 540, "00:00": 0, "23:59": 1439, "24:00": -1, "9:00": -1, "ab:cd": -1, "": -1, "12:60": -1} {
		if got := hhmm(in); got != want {
			t.Errorf("hhmm(%q) = %d, attendu %d", in, got, want)
		}
	}
}

func TestRdvCalculer(t *testing.T) {
	// dimanche 20 decembre 2026, 10 h a Dakar
	now := time.Date(2026, 12, 20, 10, 0, 0, 0, rdvFuseau)
	jours := rdvCalculer(rdvCfgTest(), nil, now)
	if len(jours) != 2 {
		t.Fatalf("attendu lundi + mardi, obtenu %+v", jours)
	}
	lundi := jours[0]
	if lundi.Date != "2026-12-21" || lundi.Label != "lundi 21 décembre" {
		t.Fatalf("lundi : %+v", lundi)
	}
	// 9..16 sans 13 h (pause) = 7 creneaux
	want := []string{"09:00", "10:00", "11:00", "12:00", "14:00", "15:00", "16:00"}
	if len(lundi.Creneaux) != len(want) {
		t.Fatalf("creneaux lundi : %v", lundi.Creneaux)
	}
	for i := range want {
		if lundi.Creneaux[i] != want[i] {
			t.Fatalf("creneaux lundi : %v", lundi.Creneaux)
		}
	}
	if got := jours[1].Creneaux; len(got) != 3 || got[2] != "11:00" {
		t.Fatalf("creneaux mardi : %v", got)
	}
}

func TestRdvCalculerPrevenanceEtPris(t *testing.T) {
	// lundi 21 decembre 2026, 10 h 30 : prevenance 2 h => premier creneau 13 h, mais pause => 14 h
	now := time.Date(2026, 12, 21, 10, 30, 0, 0, rdvFuseau)
	pris := []models.Rdv{
		{Start: time.Date(2026, 12, 21, 15, 0, 0, 0, rdvFuseau), Minutes: 60},
		// rendez-vous de 90 min pris a 9 h 30 mardi : bloque 9 h et 10 h
		{Start: time.Date(2026, 12, 22, 9, 30, 0, 0, rdvFuseau), Minutes: 90},
	}
	jours := rdvCalculer(rdvCfgTest(), pris, now)
	if len(jours) < 2 {
		t.Fatalf("jours : %+v", jours)
	}
	if got := jours[0].Creneaux; len(got) != 2 || got[0] != "14:00" || got[1] != "16:00" {
		t.Fatalf("lundi : %v", got)
	}
	if got := jours[1].Creneaux; len(got) != 1 || got[0] != "11:00" {
		t.Fatalf("mardi : %v", got)
	}
	// lundi suivant (28) : complet a nouveau
	if jours[2].Date != "2026-12-28" || len(jours[2].Creneaux) != 7 {
		t.Fatalf("lundi 28 : %+v", jours[2])
	}
}

func TestRdvCalculerBorne(t *testing.T) {
	cfg := &models.RdvConfig{Minutes: 15, Prevenance: 0, JoursAvance: 90}
	for wd := 0; wd < 7; wd++ {
		cfg.Plages = append(cfg.Plages, models.RdvPlage{Weekday: wd, Start: "00:00", End: "23:59"})
	}
	total := 0
	for _, j := range rdvCalculer(cfg, nil, time.Date(2026, 12, 20, 0, 0, 0, 0, rdvFuseau)) {
		total += len(j.Creneaux)
	}
	if total > rdvMaxCreneaux+96 {
		t.Fatalf("trop de creneaux : %d", total)
	}
}

func TestRdvTexteEtSujet(t *testing.T) {
	p := map[string]any{"nom": "  Awa\r\nBcc: x@y.z  ", "motif": "ligne 1\nligne 2"}
	if got := rdvTexte(p, "nom", 80); got != "Awa Bcc: x@y.z" {
		t.Fatalf("nom : %q", got)
	}
	if got := rdvTexte(p, "motif", 500); got != "ligne 1\nligne 2" {
		t.Fatalf("motif : %q", got)
	}
	if got := sansAccents(rdvDateLongue(time.Date(2026, 2, 3, 9, 30, 0, 0, rdvFuseau))); got != "mardi 3 fevrier a 09:30" {
		t.Fatalf("sujet : %q", got)
	}
}
