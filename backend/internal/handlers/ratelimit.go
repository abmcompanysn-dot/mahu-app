package handlers

import (
	"context"
	"time"

	"mahu-backend/internal/db"
)

// Limite d'essais par compte (connexion, code 2FA, mot de passe oublie).
// Les requetes passent par le proxy Next.js : le backend ne voit pas l'IP du
// visiteur, on compte donc par email / compte. Compteurs dans Redis ; si
// Redis est indisponible on laisse passer (pas de blocage du service).

type attemptLimit struct {
	scope  string
	max    int64
	window time.Duration
}

var (
	limitUserLogin  = attemptLimit{"login", 8, 15 * time.Minute}
	limitAdminLogin = attemptLimit{"admin-login", 5, 15 * time.Minute}
	limitAdmin2FA   = attemptLimit{"admin-2fa", 5, 15 * time.Minute}
	limitForgotPwd  = attemptLimit{"forgot", 3, time.Hour}

	// MAHU PRINT, voir print_public.go. Les invites d'une fete partagent
	// souvent la meme adresse IP (meme WiFi) : la limite de reponses est large.
	limitPrintSecret  = attemptLimit{"print-secret", 6, 15 * time.Minute}
	limitPrintReplyIP = attemptLimit{"print-reply-ip", 20, 10 * time.Minute}
	limitPrintReply   = attemptLimit{"print-reply", 200, time.Hour}
	limitPrintNotice  = attemptLimit{"print-notice", 1, 30 * time.Minute}

	// Commandes MAHU Emotion+ (print_orders.go) : quelques-unes par visiteur,
	// et un plafond general contre un robot qui changerait d'adresse.
	limitPrintOrderIP = attemptLimit{"print-order-ip", 6, time.Hour}
	limitPrintOrder   = attemptLimit{"print-order", 120, time.Hour}
)

func (l attemptLimit) key(id string) string { return "ratelimit:" + l.scope + ":" + id }

// blocked indique si le compte a deja atteint le maximum d'echecs.
func (l attemptLimit) blocked(ctx context.Context, id string) bool {
	if db.Redis == nil || id == "" {
		return false
	}
	n, err := db.Redis.Get(ctx, l.key(id)).Int64()
	return err == nil && n >= l.max
}

// fail compte un echec (ou une demande, pour le mot de passe oublie).
func (l attemptLimit) fail(ctx context.Context, id string) {
	if db.Redis == nil || id == "" {
		return
	}
	k := l.key(id)
	if n, err := db.Redis.Incr(ctx, k).Result(); err == nil && n == 1 {
		db.Redis.Expire(ctx, k, l.window)
	}
}

// take compte un essai et dit s'il est permis. Compter avant de verifier evite
// qu'une rafale de requetes simultanees passe entre le controle et le compteur.
func (l attemptLimit) take(ctx context.Context, id string) bool {
	if db.Redis == nil || id == "" {
		return true
	}
	k := l.key(id)
	n, err := db.Redis.Incr(ctx, k).Result()
	if err != nil {
		return true
	}
	if n == 1 {
		db.Redis.Expire(ctx, k, l.window)
	}
	return n <= l.max
}

// reset efface le compteur apres une connexion reussie.
func (l attemptLimit) reset(ctx context.Context, id string) {
	if db.Redis != nil && id != "" {
		db.Redis.Del(ctx, l.key(id))
	}
}

const tooManyAttemptsMsg = "Trop de tentatives. Reessaie dans 15 minutes."
