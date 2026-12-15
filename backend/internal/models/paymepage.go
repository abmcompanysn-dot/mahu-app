package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

const PaymePagesCollection = "payme_pages"

// PaymePage est une page MAHU PAYME d'organisation (eglise, association,
// entreprise) creee par MAHU depuis l'admin, sans compte client : elle
// s'affiche sur /pay/<slug>. L'argent va directement sur les comptes de
// l'organisation (Wave, Orange Money, banque...). UserID est rempli le jour
// ou la page est rattachee a un compte.
type PaymePage struct {
	ID            primitive.ObjectID  `bson:"_id,omitempty" json:"id"`
	Slug          string              `bson:"slug" json:"slug"`
	Nom           string              `bson:"nom" json:"nom"`
	SousTitre     string              `bson:"sousTitre,omitempty" json:"sousTitre"`
	URLPhoto      string              `bson:"urlPhoto,omitempty" json:"urlPhoto"`
	CouleurTheme  string              `bson:"couleurTheme,omitempty" json:"couleurTheme"`
	PaiementsJSON string              `bson:"paiementsJson" json:"paiementsJson"`
	UserID        *primitive.ObjectID `bson:"userId,omitempty" json:"userId,omitempty"`
	CreatedBy     string              `bson:"createdBy" json:"createdBy"`
	CreatedAt     time.Time           `bson:"createdAt" json:"createdAt"`
	UpdatedAt     time.Time           `bson:"updatedAt" json:"updatedAt"`
}
