package handlers

import (
	"strings"
	"testing"
)

func TestValidatePayments(t *testing.T) {
	ok, err := validatePayments(`[{"type":"wave","lien":"https://pay.wave.com/m/X","numero":"+221 77 000 00 00","inconnu":"x"},
		{"type":"orange_money","numero":"78 624 65 64","code":"#144#5*526382*MONTANT*CODE SECRET#"},
		{"type":"banque","banque":"Ecobank","compte":"SN094 01004 100027539001 65"},
		{"type":"autre","titre":"vide"}]`)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(ok, "inconnu") || strings.Contains(ok, "vide") || strings.Count(ok, `"type"`) != 3 {
		t.Fatalf("normalisation inattendue : %s", ok)
	}
	if v, _ := validatePayments(""); v != "[]" {
		t.Fatalf("vide : %s", v)
	}
	for _, bad := range []string{
		`[{"type":"wave","lien":"javascript:alert(1)"}]`,
		`[{"type":"wave","lien":"http://pay.wave.com"}]`,
		`[{"type":"crypto","numero":"770000000"}]`,
		`[{"type":"wave","numero":"<script>"}]`,
		`[{"type":"orange_money","code":"<b>#144#</b>"}]`,
		`pas du json`,
	} {
		if _, err := validatePayments(bad); err == nil {
			t.Errorf("accepte a tort : %s", bad)
		}
	}
}
