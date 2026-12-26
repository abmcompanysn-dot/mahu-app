package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

// Prise de rendez-vous sur le profil public (handlers/rendezvous.go).
// L'option est fermee par defaut : un admin l'active compte par compte
// (User.RdvEnabled), ce qui pose des horaires par defaut (lun-ven 9 h-17 h)
// si le compte n'en a pas ; le titulaire les change dans
// /dashboard/rendez-vous. Le bouton n'apparait sur le profil qu'avec
// l'option ET des horaires.
const (
	RdvConfigsCollection = "rdv_configs"
	RdvCollection        = "rendez_vous"

	RdvEnAttente = "en_attente"
	RdvConfirme  = "confirme"
	RdvAnnule    = "annule"
)

// RdvPlage : une plage d'ouverture, ex. lundi 09:00-17:00. Weekday suit
// time.Weekday (0 = dimanche). Heures de Dakar (UTC+0, sans heure d'ete).
type RdvPlage struct {
	Weekday int    `bson:"weekday" json:"weekday"`
	Start   string `bson:"start" json:"start"`
	End     string `bson:"end" json:"end"`
}

// RdvConfig : les horaires d'un titulaire, un document par compte (_id = userId).
type RdvConfig struct {
	UserID      primitive.ObjectID `bson:"_id" json:"-"`
	Plages      []RdvPlage         `bson:"plages" json:"plages"`
	PauseStart  string             `bson:"pauseStart,omitempty" json:"pauseStart"`
	PauseEnd    string             `bson:"pauseEnd,omitempty" json:"pauseEnd"`
	Minutes     int                `bson:"minutes" json:"minutes"`         // duree d'un rendez-vous
	Prevenance  int                `bson:"prevenance" json:"prevenance"`   // heures minimum avant un rendez-vous
	JoursAvance int                `bson:"joursAvance" json:"joursAvance"` // jusqu'a combien de jours a l'avance
	Lieu        string             `bson:"lieu,omitempty" json:"lieu"`
	Note        string             `bson:"note,omitempty" json:"note"`
	UpdatedAt   time.Time          `bson:"updatedAt" json:"updatedAt"`
}

// Rdv : un rendez-vous demande par un visiteur. Active est vrai tant qu'il
// n'est pas annule : l'index unique (ownerId, start) ne porte que sur les
// rendez-vous actifs, deux visiteurs ne peuvent donc pas prendre le meme
// creneau, et un creneau annule redevient libre.
type Rdv struct {
	ID         primitive.ObjectID `bson:"_id,omitempty"`
	OwnerID    primitive.ObjectID `bson:"ownerId"`
	ProfileURL string             `bson:"profileUrl"`
	Start      time.Time          `bson:"start"`
	Minutes    int                `bson:"minutes"`
	Nom        string             `bson:"nom"`
	Telephone  string             `bson:"telephone"`
	Email      string             `bson:"email,omitempty"`
	Entreprise string             `bson:"entreprise,omitempty"`
	Motif      string             `bson:"motif,omitempty"`
	Statut     string             `bson:"statut"`
	Active     bool               `bson:"active"`
	CreatedAt  time.Time          `bson:"createdAt"`
	UpdatedAt  time.Time          `bson:"updatedAt"`
}
