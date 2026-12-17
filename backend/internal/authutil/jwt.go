package authutil

import (
	"errors"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

type AdminClaims struct {
	Type  string `json:"type"`
	Email string `json:"email"`
	Role  string `json:"role"`
	// MFA : le jeton a ete obtenu avec le code 2FA. Sans lui, l'admin ne peut
	// qu'activer sa 2FA (obligatoire) - voir middleware.RequireAdminAuth.
	MFA bool `json:"mfa,omitempty"`
	jwt.RegisteredClaims
}

type UserClaims struct {
	Type  string `json:"type"`
	Email string `json:"email"`
	Role  string `json:"role"`
	jwt.RegisteredClaims
}

func (c *AdminClaims) Sub() string { return c.RegisteredClaims.Subject }
func (c *UserClaims) Sub() string  { return c.RegisteredClaims.Subject }

func SignAdminToken(secret, sub, email, role string, mfa bool) (string, error) {
	now := time.Now()
	claims := AdminClaims{
		Type:  "admin",
		MFA:   mfa,
		Email: email,
		Role:  role,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   sub,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(12 * time.Hour)),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(secret))
}

// SignAdminPendingToken issues a short-lived token proving password
// verification succeeded, used only to carry the admin through the second
// (TOTP code) step of login. VerifyAdminToken rejects it outright since its
// Type is "admin_pending", not "admin" - it can never be used against
// RequireAdminAuth.
func SignAdminPendingToken(secret, sub, email string) (string, error) {
	now := time.Now()
	claims := AdminClaims{
		Type:  "admin_pending",
		Email: email,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   sub,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(5 * time.Minute)),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(secret))
}

func VerifyAdminPendingToken(secret, tokenString string) (*AdminClaims, error) {
	claims := &AdminClaims{}
	token, err := jwt.ParseWithClaims(tokenString, claims, func(t *jwt.Token) (any, error) {
		return []byte(secret), nil
	})
	if err != nil || !token.Valid {
		return nil, errors.New("invalid or expired token")
	}
	if claims.Type != "admin_pending" {
		return nil, errors.New("not a pending admin token")
	}
	return claims, nil
}

func SignUserToken(secret, sub, email, role string) (string, error) {
	now := time.Now()
	claims := UserClaims{
		Type:  "user",
		Email: email,
		Role:  role,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   sub,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(30 * 24 * time.Hour)),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(secret))
}

func VerifyAdminToken(secret, tokenString string) (*AdminClaims, error) {
	claims := &AdminClaims{}
	token, err := jwt.ParseWithClaims(tokenString, claims, func(t *jwt.Token) (any, error) {
		return []byte(secret), nil
	})
	if err != nil || !token.Valid {
		return nil, errors.New("invalid or expired token")
	}
	if claims.Type != "admin" {
		return nil, errors.New("not an admin token")
	}
	return claims, nil
}

func VerifyUserToken(secret, tokenString string) (*UserClaims, error) {
	claims := &UserClaims{}
	token, err := jwt.ParseWithClaims(tokenString, claims, func(t *jwt.Token) (any, error) {
		return []byte(secret), nil
	})
	if err != nil || !token.Valid {
		return nil, errors.New("invalid or expired token")
	}
	if claims.Type != "user" {
		return nil, errors.New("not a user token")
	}
	return claims, nil
}

// PrintClaims ouvre l'espace du proprietaire d'un seul gadget MAHU PRINT
// (Subject = identifiant du gadget). Version suit SecretVersion : changer le
// code secret ferme les sessions ouvertes avec l'ancien.
type PrintClaims struct {
	Type    string `json:"type"`
	Version int    `json:"v"`
	jwt.RegisteredClaims
}

func SignPrintToken(secret, gadgetID string, version int) (string, error) {
	now := time.Now()
	claims := PrintClaims{
		Type:    "print_owner",
		Version: version,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   gadgetID,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(2 * time.Hour)),
		},
	}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(secret))
}

func VerifyPrintToken(secret, tokenString string) (*PrintClaims, error) {
	claims := &PrintClaims{}
	token, err := jwt.ParseWithClaims(tokenString, claims, func(t *jwt.Token) (any, error) {
		return []byte(secret), nil
	}, jwt.WithValidMethods([]string{"HS256"}))
	if err != nil || !token.Valid {
		return nil, errors.New("invalid or expired token")
	}
	if claims.Type != "print_owner" {
		return nil, errors.New("not a print owner token")
	}
	return claims, nil
}
