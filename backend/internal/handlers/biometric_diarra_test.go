package handlers

import "testing"

// Pre-cartes du DIARRA Summit : seules les cartes BB (vierges) vont vers DIARRA.
func TestIsDiarraCardCode(t *testing.T) {
	for code, want := range map[string]bool{
		"BB-F8NKT52V":        true,
		"bb-f8nkt52v":        true,
		"MH-F8NKT52V":        false,
		"FDTRADING-PDEVQFGR": false,
		"BBX-1234":           false,
		"":                   false,
	} {
		if got := isDiarraCardCode(code); got != want {
			t.Errorf("%q : %v, attendu %v", code, got, want)
		}
	}
	if got := diarraCardURL("bb-f8nkt52v"); got != "https://diarra.app/summit/carte/?code=BB-F8NKT52V" {
		t.Errorf("diarraCardURL = %s", got)
	}
}
