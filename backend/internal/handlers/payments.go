package handlers

import (
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
	"unicode/utf8"
)

// Carte MAHU PAYME : chaque profil peut regrouper ses moyens de paiement
// (Wave, Orange Money, Mixx, virement bancaire, lien de paiement...) sur la
// page publique /pay/<adresse>. L'argent va directement chez le client :
// MAHU affiche seulement ses numeros, liens et coordonnees bancaires.
// Stocke en JSON dans Paiements_JSON (meme principe que Services_JSON).

const maxPaymentMethods = 12

var (
	paymentTypes = map[string]bool{
		"wave": true, "orange_money": true, "mixx": true, "banque": true, "lien": true, "autre": true,
	}
	paymentNumberPattern = regexp.MustCompile(`^[0-9+ .()-]{4,30}$`)
	// Code a composer (USSD) : chiffres, * et #, plus des mots comme MONTANT.
	paymentCodePattern = regexp.MustCompile(`^[0-9A-Za-z*#+ ._-]{2,60}$`)
)

type paymentMethod struct {
	Type      string `json:"type"`
	Titre     string `json:"titre,omitempty"`     // ex. « Projet domicile », vide = nom du moyen
	Numero    string `json:"numero,omitempty"`    // numero Wave / Orange Money / Mixx
	Lien      string `json:"lien,omitempty"`      // lien de paiement (https://pay.wave.com/...)
	Code      string `json:"code,omitempty"`      // code a composer (#144#...)
	Titulaire string `json:"titulaire,omitempty"` // nom du compte
	Banque    string `json:"banque,omitempty"`
	Compte    string `json:"compte,omitempty"` // RIB / IBAN
	Swift     string `json:"swift,omitempty"`
	Note      string `json:"note,omitempty"`
}

// validatePayments verifie la liste envoyee (tableau de bord ou admin) et la
// renvoie normalisee : champs connus seulement, liens https, numeros propres.
func validatePayments(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return "[]", nil
	}
	var list []paymentMethod
	if err := json.Unmarshal([]byte(raw), &list); err != nil {
		return "", fmt.Errorf("liste des moyens de paiement illisible")
	}
	if len(list) > maxPaymentMethods {
		return "", fmt.Errorf("%d moyens de paiement maximum", maxPaymentMethods)
	}
	out := make([]paymentMethod, 0, len(list))
	for i, p := range list {
		n := i + 1
		p.Type = strings.ToLower(strings.TrimSpace(p.Type))
		if !paymentTypes[p.Type] {
			return "", fmt.Errorf("moyen de paiement %d : type inconnu", n)
		}
		for _, f := range []struct {
			v   *string
			max int
		}{{&p.Titre, 80}, {&p.Numero, 30}, {&p.Lien, 600}, {&p.Code, 60}, {&p.Titulaire, 120},
			{&p.Banque, 80}, {&p.Compte, 60}, {&p.Swift, 20}, {&p.Note, 200}} {
			*f.v = strings.TrimSpace(*f.v)
			if utf8.RuneCountInString(*f.v) > f.max {
				return "", fmt.Errorf("moyen de paiement %d : texte trop long (%d caracteres maximum)", n, f.max)
			}
			if unsafeLink(*f.v) {
				return "", fmt.Errorf("moyen de paiement %d : valeur refusee", n)
			}
		}
		if p.Numero != "" && !paymentNumberPattern.MatchString(p.Numero) {
			return "", fmt.Errorf("moyen de paiement %d : numero invalide", n)
		}
		if p.Code != "" && !paymentCodePattern.MatchString(p.Code) {
			return "", fmt.Errorf("moyen de paiement %d : code a composer invalide", n)
		}
		if p.Lien != "" && !strings.HasPrefix(strings.ToLower(p.Lien), "https://") {
			return "", fmt.Errorf("moyen de paiement %d : le lien doit commencer par https://", n)
		}
		if p.Numero == "" && p.Lien == "" && p.Code == "" && p.Compte == "" {
			// ligne vide laissee dans l'editeur : on l'ignore
			continue
		}
		out = append(out, p)
	}
	b, _ := json.Marshal(out)
	return string(b), nil
}

// cleanPaymentsPayload valide Paiements_JSON s'il est dans payload et le
// remplace par la version normalisee. Renvoie un message d'erreur pour le
// client, ou "" si tout va bien.
func cleanPaymentsPayload(payload map[string]any) string {
	raw, ok := payload["Paiements_JSON"]
	if !ok {
		return ""
	}
	s, isString := raw.(string)
	if !isString {
		return "Moyens de paiement invalides."
	}
	clean, err := validatePayments(s)
	if err != nil {
		return err.Error()
	}
	payload["Paiements_JSON"] = clean
	return ""
}
