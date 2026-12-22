package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

const (
	PrintGadgetsCollection = "print_gadgets"
	PrintRepliesCollection = "print_replies"
)

// Etat de la page d'un gadget MAHU PRINT.
const (
	PrintStatutActif  = "actif"
	PrintStatutPause  = "pause"  // mise en pause par le proprietaire, il peut la rouvrir
	PrintStatutBloque = "bloque" // bloquee par MAHU, seul l'admin peut la rouvrir
)

// PrintMot est un petit mot, une phrase ou une histoire affichee sur la page.
type PrintMot struct {
	ID    string `bson:"id" json:"id"`
	Titre string `bson:"titre,omitempty" json:"titre"`
	Texte string `bson:"texte" json:"texte"`
}

// PrintGadget est un objet imprime par MAHU PRINT (mug, tableau, carte...),
// avec ou sans QR code. Avec QR, /m/<code> affiche les mots et la personne qui
// a recu le cadeau peut repondre. Le code est tire au hasard (non devinable) ;
// le code secret du proprietaire n'est garde que sous forme d'empreinte.
type PrintGadget struct {
	ID   primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	Code string             `bson:"code" json:"code"`
	Type string             `bson:"type" json:"type"`
	// AvecQR : l'objet porte un QR code. Sans QR, la page n'existe pas.
	AvecQR bool   `bson:"avecQr" json:"avecQr"`
	Statut string `bson:"statut" json:"statut"`

	// Atelier (visible de l'admin seulement)
	ClientNom     string `bson:"clientNom,omitempty" json:"clientNom"`
	ClientContact string `bson:"clientContact,omitempty" json:"clientContact"`
	NoteAtelier   string `bson:"noteAtelier,omitempty" json:"noteAtelier"`
	Quantite      int    `bson:"quantite" json:"quantite"`
	Impression    string `bson:"impression" json:"impression"`

	// Page publique
	Pour             string     `bson:"pour,omitempty" json:"pour"`
	De               string     `bson:"de,omitempty" json:"de"`
	Titre            string     `bson:"titre,omitempty" json:"titre"`
	URLPhoto         string     `bson:"urlPhoto,omitempty" json:"urlPhoto"`
	CouleurTheme     string     `bson:"couleurTheme,omitempty" json:"couleurTheme"`
	Mots             []PrintMot `bson:"mots" json:"mots"`
	ReponsesOuvertes bool       `bson:"reponsesOuvertes" json:"reponsesOuvertes"`

	// EmailAvis recoit un avis (sans le contenu) a chaque reponse.
	EmailAvis string `bson:"emailAvis,omitempty" json:"emailAvis"`

	// MAHU Emotion+ : les personnes de l'objet s'ecrivent dans une conversation
	// privee Yes.abmcy, ouverte par le QR. Membres = qui y a acces (les e-mails
	// ne sortent jamais sur la page publique). YesGroupID est rempli quand la
	// conversation existe ; YesRelie est le code de l'autre tableau d'un duo
	// (deux tableaux, une seule conversation).
	Membres    []PrintMembre `bson:"membres,omitempty" json:"membres"`
	YesGroupID string        `bson:"yesGroupId,omitempty" json:"yesGroupId"`
	YesRelie   string        `bson:"yesRelie,omitempty" json:"yesRelie"`
	// SecretVersion change avec le code secret : les sessions ouvertes avec
	// l'ancien code sont refusees.
	SecretHash    string `bson:"secretHash,omitempty" json:"-"`
	SecretVersion int    `bson:"secretVersion" json:"-"`

	CreatedBy string    `bson:"createdBy" json:"createdBy"`
	CreatedAt time.Time `bson:"createdAt" json:"createdAt"`
	UpdatedAt time.Time `bson:"updatedAt" json:"updatedAt"`
}

// PrintMembre est une personne d'un tableau MAHU Emotion+ : son prenom (affiche
// dans la conversation) et l'adresse e-mail avec laquelle elle se connecte a
// Yes.abmcy.
type PrintMembre struct {
	Nom   string `bson:"nom" json:"nom"`
	Email string `bson:"email" json:"email"`
}

// PrintReply est une reponse laissee depuis la page d'un gadget. Elle est
// privee (proprietaire + MAHU) tant que le proprietaire ne la publie pas.
type PrintReply struct {
	ID        primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	GadgetID  primitive.ObjectID `bson:"gadgetId" json:"-"`
	Nom       string             `bson:"nom,omitempty" json:"nom"`
	Texte     string             `bson:"texte" json:"texte"`
	Publiee   bool               `bson:"publiee" json:"publiee"`
	Lue       bool               `bson:"lue" json:"lue"`
	CreatedAt time.Time          `bson:"createdAt" json:"createdAt"`
}
