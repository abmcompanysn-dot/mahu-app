package handlers

import (
	"testing"

	"mahu-backend/internal/models"
)

func TestProfileHidden(t *testing.T) {
	cases := []struct {
		nom  string
		user models.User
		want bool
	}{
		{"compte normal", models.User{}, false},
		{"carte sans compte", models.User{Managed: true}, false},
		{"compte bloque", models.User{Disabled: true}, true},
		{"activation refusee", models.User{BlankCardApproval: blankCardRefused}, true},
		{"activation expiree", models.User{BlankCardApproval: blankCardExpired}, true},
	}
	for _, c := range cases {
		if got := profileHidden(&c.user); got != c.want {
			t.Errorf("%s : %v, attendu %v", c.nom, got, c.want)
		}
	}
}
