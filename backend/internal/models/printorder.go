package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

const PrintOrdersCollection = "print_orders"

// Statuts d'une commande MAHU Emotion+.
const (
	PrintOrderNouvelle  = "nouvelle"
	PrintOrderConfirmee = "confirmee"
	PrintOrderLivree    = "livree"
	PrintOrderAnnulee   = "annulee"
)

// PrintOrderLine est un article commande. PrixUnitaire vaut nil quand le prix
// se fait sur devis (tableaux, ludo, cartes avec QR).
type PrintOrderLine struct {
	Article      string `bson:"article" json:"article"`
	Nom          string `bson:"nom" json:"nom"`
	Quantite     int    `bson:"quantite" json:"quantite"`
	PrixUnitaire *int   `bson:"prixUnitaire,omitempty" json:"prixUnitaire,omitempty"`
}

// PrintOrder est une commande passee depuis /emotion. Les photos ne passent
// pas par le site : le client les envoie sur WhatsApp avec le numero.
type PrintOrder struct {
	ID        primitive.ObjectID `bson:"_id,omitempty" json:"_id"`
	Numero    string             `bson:"numero" json:"numero"`
	Lignes    []PrintOrderLine   `bson:"lignes" json:"lignes"`
	Total     int                `bson:"total" json:"total"`
	Devis     bool               `bson:"devis" json:"devis"`
	Nom       string             `bson:"nom" json:"nom"`
	Telephone string             `bson:"telephone" json:"telephone"`
	Ville     string             `bson:"ville" json:"ville"`
	Date      string             `bson:"date" json:"date"`
	Message   string             `bson:"message" json:"message"`
	Statut    string             `bson:"statut" json:"statut"`
	Note      string             `bson:"note" json:"note"`
	CreatedAt time.Time          `bson:"createdAt" json:"createdAt"`
	UpdatedAt time.Time          `bson:"updatedAt" json:"updatedAt"`
}
