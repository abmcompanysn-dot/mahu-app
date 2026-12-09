package models

import (
	"strings"
	"testing"
	"time"
)

func TestManagedAccount(t *testing.T) {
	if (&User{Managed: true}).SessionValid(time.Now()) {
		t.Fatal("carte sans compte : aucun jeton ne doit etre accepte")
	}
	email := ManagedEmail("afrique-couture")
	if email != "afrique-couture@carte-sans-compte.invalid" {
		t.Fatalf("email technique inattendu : %s", email)
	}
	if !strings.HasSuffix(email, ".invalid") {
		t.Fatal("l'email technique doit etre sur le domaine reserve .invalid")
	}
}
