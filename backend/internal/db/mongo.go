package db

import (
	"context"
	"net/url"
	"strings"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"

	"mahu-backend/internal/models"
)

var (
	Client *mongo.Client
	DB     *mongo.Database
)

func dbNameFromURI(uri string) string {
	u, err := url.Parse(uri)
	if err != nil {
		return "mahu"
	}
	name := strings.TrimPrefix(u.Path, "/")
	if name == "" {
		return "mahu"
	}
	return name
}

func ConnectMongo(uri string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	client, err := mongo.Connect(ctx, options.Client().ApplyURI(uri))
	if err != nil {
		return err
	}
	if err := client.Ping(ctx, nil); err != nil {
		return err
	}

	Client = client
	DB = client.Database(dbNameFromURI(uri))
	return nil
}

func Collection(name string) *mongo.Collection {
	return DB.Collection(name)
}

// EnsureIndexes creates the unique indexes previously provided for free by
// Mongoose's `unique: true` schema option (this backend uses the plain
// mongo-driver, which does not create indexes on its own).
func EnsureIndexes(ctx context.Context) error {
	type spec struct {
		collection string
		keys       bson.D
		unique     bool
		sparse     bool
		partial    bson.M
	}

	specs := []spec{
		{models.UsersCollection, bson.D{{Key: "email", Value: 1}}, true, false, nil},
		{models.UsersCollection, bson.D{{Key: "profileUrl", Value: 1}}, true, true, nil},
		{models.AdminUsersCollection, bson.D{{Key: "email", Value: 1}}, true, false, nil},
		{models.BiometricCardsCollection, bson.D{{Key: "cardCode", Value: 1}}, true, false, nil},
		{models.BiometricCardsCollection, bson.D{{Key: "userId", Value: 1}}, true, false, nil},
		{models.PaymentsCollection, bson.D{{Key: "paydunyaInvoiceToken", Value: 1}}, true, false, nil},
		{models.SubscriptionsCollection, bson.D{{Key: "userId", Value: 1}}, true, false, nil},
		{models.ProfilesCollection, bson.D{{Key: "userId", Value: 1}}, true, false, nil},
		{models.ExtraProfilesCollection, bson.D{{Key: "slug", Value: 1}}, true, false, nil},
		{models.ExtraProfilesCollection, bson.D{{Key: "userId", Value: 1}}, false, false, nil},
		{models.PaymePagesCollection, bson.D{{Key: "slug", Value: 1}}, true, false, nil},
		{models.PrintGadgetsCollection, bson.D{{Key: "code", Value: 1}}, true, false, nil},
		{models.PrintRepliesCollection, bson.D{{Key: "gadgetId", Value: 1}, {Key: "createdAt", Value: -1}}, false, false, nil},
		{models.PhysicalCardsCollection, bson.D{{Key: "codeCarte", Value: 1}}, true, false, nil},
		{models.PawaPayCheckoutsCollection, bson.D{{Key: "checkoutId", Value: 1}}, true, false, nil},
		{models.GmailConnectionsCollection, bson.D{{Key: "userId", Value: 1}}, true, false, nil},
		{models.CardOrdersCollection, bson.D{{Key: "reference", Value: 1}}, true, false, nil},
		{models.MyFocusDevicesCollection, bson.D{{Key: "deviceId", Value: 1}}, true, false, nil},
		{models.ProductsCollection, bson.D{{Key: "slug", Value: 1}}, true, false, nil},
		{models.ProspectsCollection, bson.D{{Key: "dateCapture", Value: -1}}, false, false, nil},
		{models.OutreachRecipientsCollection, bson.D{{Key: "token", Value: 1}}, true, false, nil},
		{models.OutreachRecipientsCollection, bson.D{{Key: "campaignId", Value: 1}, {Key: "status", Value: 1}}, false, false, nil},
		{models.PortfoliosCollection, bson.D{{Key: "userId", Value: 1}}, true, false, nil},
		{models.CloudPCsCollection, bson.D{{Key: "cardCode", Value: 1}}, true, false, nil},
		{models.SocialConnectionsCollection, bson.D{{Key: "userId", Value: 1}, {Key: "provider", Value: 1}}, true, false, nil},
		// un creneau ne peut etre pris qu'une fois tant que le rendez-vous n'est pas annule
		{models.RdvCollection, bson.D{{Key: "ownerId", Value: 1}, {Key: "start", Value: 1}}, true, false, bson.M{"active": true}},
		{models.RdvCollection, bson.D{{Key: "ownerId", Value: 1}, {Key: "start", Value: -1}}, false, false, nil},
	}

	for _, s := range specs {
		opts := options.Index().SetUnique(s.unique)
		if s.sparse {
			opts.SetSparse(true)
		}
		if s.partial != nil {
			opts.SetPartialFilterExpression(s.partial)
		}
		_, err := Collection(s.collection).Indexes().CreateOne(ctx, mongo.IndexModel{Keys: s.keys, Options: opts})
		if err != nil {
			return err
		}
	}
	return nil
}

func IsConnected() bool {
	if Client == nil {
		return false
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	return Client.Ping(ctx, nil) == nil
}
