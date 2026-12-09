package emailutil

import (
	"testing"

	"mahu-backend/internal/config"
)

// Aucune requete ne doit partir vers une adresse .invalid (cartes sans compte),
// meme quand des cles d'envoi sont configurees.
func TestSendRefusesInvalidDomain(t *testing.T) {
	s := NewSender(&config.Env{ResendAPIKeys: []string{"cle-de-test"}, SMTPUser: "x", SMTPPassword: "y"})
	if err := s.Send("afrique-couture@carte-sans-compte.invalid", "Test", "<p>test</p>"); err == nil {
		t.Fatal("un email vers .invalid doit etre refuse sans envoi")
	}
}
