package main

import (
	"context"
	"log"
	"net/http"

	"mahu-backend/internal/config"
	"mahu-backend/internal/db"
	"mahu-backend/internal/emailutil"
	"mahu-backend/internal/firebaseauth"
	"mahu-backend/internal/handlers"
	"mahu-backend/internal/httpx"
	"mahu-backend/internal/middleware"
)

const maxBodyBytes = 8 << 20 // 8mb, matches the previous express.json({ limit: "8mb" })

func main() {
	env, err := config.Load()
	if err != nil {
		log.Fatalf("[backend] %v", err)
	}

	if err := db.ConnectMongo(env.MongoURI); err != nil {
		log.Fatalf("[backend] fatal startup error: mongo: %v", err)
	}
	log.Println("[mongo] connected")

	if err := db.ConnectRedis(env.RedisURL); err != nil {
		log.Fatalf("[backend] fatal startup error: redis: %v", err)
	}
	log.Println("[redis] connected")

	firebaseAuth, err := firebaseauth.New(context.Background(), env.FirebaseProjectID, env.FirebaseClientEmail, env.FirebasePrivateKey)
	if err != nil {
		log.Fatalf("[backend] fatal startup error: firebase: %v", err)
	}

	if err := db.EnsureIndexes(context.Background()); err != nil {
		log.Fatalf("[backend] fatal startup error: indexes: %v", err)
	}

	if err := handlers.SeedProducts(context.Background()); err != nil {
		log.Printf("[shop] product seed failed: %v", err)
	}
	if err := handlers.EnsurePortfolioProduct(context.Background()); err != nil {
		log.Printf("[shop] portfolio product: %v", err)
	}
	if err := handlers.EnsureComputerProducts(context.Background()); err != nil {
		log.Printf("[shop] computer products: %v", err)
	}
	if err := handlers.EnsureBuBeesProduct(context.Background()); err != nil {
		log.Printf("[shop] bu bees product: %v", err)
	}

	deps := &handlers.Deps{Env: env, FirebaseAuth: firebaseAuth, Email: emailutil.NewSender(env)}

	deps.ResumeOutreach(context.Background())
	go deps.RunCloudPCReaper(context.Background())
	go deps.RunBlankCardExpiry(context.Background())
	go deps.RunKitDaily(context.Background())

	mux := http.NewServeMux()

	mux.HandleFunc("GET /health", handlers.Health)

	// Called directly by the browser from the standalone beta-carte-ai
	// static page (its own subdomain, no service key) - see CORS_ORIGIN.
	mux.HandleFunc("POST /api/beta/signup", deps.SubmitBetaSignup)
	mux.HandleFunc("GET /api/beta/count", deps.GetBetaSignupCount)

	// Called directly by PayDunya's/PawaPay's servers, so they must stay ahead
	// of requireServiceKey — each verifies the payment with its own provider
	// directly instead.
	mux.HandleFunc("POST /api/billing/webhook/paydunya", deps.PaydunyaWebhook)
	mux.HandleFunc("POST /api/billing/webhook/pawapay", deps.PawaPayWebhook)

	// MyFocus Android app (myfocus-android/) calls these directly from the
	// phone - no service key. Guarded by email verification + HMAC-signed
	// alerts instead, see handlers/myfocus.go.
	mux.HandleFunc("POST /api/myfocus/register", deps.MyFocusRegister)
	mux.HandleFunc("POST /api/myfocus/verify", deps.MyFocusVerify)
	mux.HandleFunc("POST /api/myfocus/alert", deps.MyFocusAlert)

	// Google redirects the user's browser here directly after OAuth consent -
	// no Mahu session cookie/header exists on that request, so this must stay
	// ahead of requireServiceKey too. CSRF-protected via the single-use
	// `state` token instead (see GmailAuthorize/GmailCallback).
	mux.HandleFunc("GET /api/connectors/gmail/callback", deps.GmailCallback)
	mux.HandleFunc("GET /api/connectors/facebook/callback", deps.FacebookCallback)
	mux.HandleFunc("GET /api/connectors/youtube/callback", deps.YouTubeCallback)
	mux.HandleFunc("GET /api/connectors/tiktok/callback", deps.TikTokCallback)
	mux.HandleFunc("GET /api/connectors/linkedin/callback", deps.LinkedInCallback)

	// Every route registered below only accepts requests carrying the
	// service API key, i.e. requests forwarded by the Next.js server through
	// app/api/backend/route.ts — never called directly by browsers.
	protected := http.NewServeMux()

	protected.HandleFunc("POST /api/auth/login", deps.AdminLogin)
	protected.HandleFunc("POST /api/auth/login/verify-2fa", deps.Verify2FA)
	protected.HandleFunc("POST /api/auth/social", deps.SocialLogin)
	protected.HandleFunc("POST /api/auth/face-verify", deps.FaceVerify)
	protected.HandleFunc("GET /api/auth/card-info/{cardCode}", func(w http.ResponseWriter, r *http.Request) {
		deps.GetCardPublicInfo(w, r, r.PathValue("cardCode"))
	})

	// Signup by deposit: public (no user yet), reached through the Next.js
	// proxy like the legacy public actions.
	protected.HandleFunc("GET /api/shop/products", deps.ListShopProducts)
	protected.HandleFunc("POST /api/shop/deposit-checkout", deps.CreateDepositCheckout)
	protected.HandleFunc("POST /api/enterprise-requests", deps.SubmitEnterpriseRequest)
	protected.HandleFunc("POST /api/shop/check-code", deps.CheckCardCode)
	protected.HandleFunc("POST /api/shop/code-checkout", deps.CreateCodeCheckout)
	protected.HandleFunc("GET /api/shop/orders/{ref}", func(w http.ResponseWriter, r *http.Request) {
		deps.GetDepositOrderStatus(w, r, r.PathValue("ref"))
	})

	adminOnly := middleware.RequireAdminAuth(env.JWTSecret)
	protected.Handle("GET /api/admin/stats", adminOnly(http.HandlerFunc(deps.GetStats)))
	protected.Handle("GET /api/admin/export", adminOnly(http.HandlerFunc(deps.AdminExportDatabase)))
	protected.Handle("GET /api/admin/consumption", adminOnly(http.HandlerFunc(deps.GetConsumption)))
	protected.Handle("GET /api/admin/litellm/health", adminOnly(http.HandlerFunc(deps.GetLitellmHealth)))
	protected.Handle("GET /api/admin/payments", adminOnly(http.HandlerFunc(deps.GetPayments)))
	protected.Handle("GET /api/admin/announcements", adminOnly(http.HandlerFunc(deps.ListAnnouncements)))
	protected.Handle("POST /api/admin/announcements", adminOnly(http.HandlerFunc(deps.CreateAnnouncement)))
	protected.Handle("GET /api/admin/users", adminOnly(http.HandlerFunc(deps.ListUsers)))
	protected.Handle("PATCH /api/admin/users/{id}/plan", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.UpdateUserPlan(w, r, r.PathValue("id"))
	})))
	protected.Handle("PATCH /api/admin/users/{id}/disable", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.SetUserDisabled(w, r, r.PathValue("id"))
	})))
	protected.Handle("PATCH /api/admin/users/{id}/ai-access", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.SetUserAiEnabled(w, r, r.PathValue("id"))
	})))
	protected.Handle("PATCH /api/admin/users/{id}/rdv", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.SetUserRdvEnabled(w, r, r.PathValue("id"))
	})))
	protected.Handle("POST /api/admin/users/{id}/reset-password", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminResetPasswordToDefault(w, r, r.PathValue("id"))
	})))
	protected.Handle("PATCH /api/admin/users/{id}/profile", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminUpdateUserProfile(w, r, r.PathValue("id"))
	})))
	protected.Handle("POST /api/admin/users/{id}/profiles", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminAddExtraProfile(w, r, r.PathValue("id"))
	})))
	// Cartes sans compte (artisans) : profil cree et modifie seulement par l'admin
	protected.Handle("POST /api/admin/managed-profiles", adminOnly(http.HandlerFunc(deps.AdminCreateManagedProfile)))
	// Pages MAHU PAYME d'organisation (/pay/<adresse>, sans compte client)
	protected.Handle("GET /api/admin/payme-pages", adminOnly(http.HandlerFunc(deps.AdminListPaymePages)))
	protected.Handle("POST /api/admin/payme-pages", adminOnly(http.HandlerFunc(deps.AdminCreatePaymePage)))
	protected.Handle("PATCH /api/admin/payme-pages/{id}", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminUpdatePaymePage(w, r, r.PathValue("id"))
	})))
	protected.Handle("DELETE /api/admin/payme-pages/{id}", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminDeletePaymePage(w, r, r.PathValue("id"))
	})))
	// MAHU PRINT : objets imprimes (mug, tableau, carte...) et page de mots /m/<code>.
	protected.Handle("GET /api/admin/print-orders", adminOnly(http.HandlerFunc(deps.AdminListPrintOrders)))
	protected.Handle("PATCH /api/admin/print-orders/{id}", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminUpdatePrintOrder(w, r, r.PathValue("id"))
	})))
	protected.Handle("GET /api/admin/print-gadgets", adminOnly(http.HandlerFunc(deps.AdminListPrintGadgets)))
	protected.Handle("POST /api/admin/print-gadgets", adminOnly(http.HandlerFunc(deps.AdminCreatePrintGadget)))
	protected.Handle("PATCH /api/admin/print-gadgets/{id}", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminUpdatePrintGadget(w, r, r.PathValue("id"))
	})))
	protected.Handle("DELETE /api/admin/print-gadgets/{id}", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminDeletePrintGadget(w, r, r.PathValue("id"))
	})))
	protected.Handle("POST /api/admin/print-gadgets/{id}/secret", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminResetPrintSecret(w, r, r.PathValue("id"))
	})))
	protected.Handle("POST /api/admin/print-gadgets/{id}/yes", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminLinkPrintYes(w, r, r.PathValue("id"))
	})))
	protected.Handle("DELETE /api/admin/print-gadgets/{id}/yes", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminUnlinkPrintYes(w, r, r.PathValue("id"))
	})))
	protected.Handle("GET /api/admin/print-gadgets/{id}/replies", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminListPrintReplies(w, r, r.PathValue("id"))
	})))
	protected.Handle("PATCH /api/admin/print-gadgets/{id}/replies/{reply}", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminUpdatePrintReply(w, r, r.PathValue("id"), r.PathValue("reply"))
	})))
	protected.Handle("DELETE /api/admin/print-gadgets/{id}/replies/{reply}", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminDeletePrintReply(w, r, r.PathValue("id"), r.PathValue("reply"))
	})))
	// Sans compte : l'adresse du QR pour lire et repondre, le code secret pour modifier.
	protected.HandleFunc("POST /api/print/orders", deps.SubmitPrintOrder)
	protected.HandleFunc("GET /api/print/{code}", func(w http.ResponseWriter, r *http.Request) {
		deps.GetPrintPage(w, r, r.PathValue("code"))
	})
	protected.HandleFunc("POST /api/print/{code}/replies", func(w http.ResponseWriter, r *http.Request) {
		deps.SubmitPrintReply(w, r, r.PathValue("code"))
	})
	protected.HandleFunc("POST /api/print/{code}/session", func(w http.ResponseWriter, r *http.Request) {
		deps.OpenPrintOwnerSession(w, r, r.PathValue("code"))
	})
	protected.HandleFunc("GET /api/print/{code}/owner", func(w http.ResponseWriter, r *http.Request) {
		deps.GetPrintOwner(w, r, r.PathValue("code"))
	})
	protected.HandleFunc("PATCH /api/print/{code}/owner", func(w http.ResponseWriter, r *http.Request) {
		deps.UpdatePrintOwner(w, r, r.PathValue("code"))
	})
	protected.HandleFunc("PATCH /api/print/{code}/replies/{reply}", func(w http.ResponseWriter, r *http.Request) {
		deps.UpdatePrintOwnerReply(w, r, r.PathValue("code"), r.PathValue("reply"))
	})
	protected.HandleFunc("DELETE /api/print/{code}/replies/{reply}", func(w http.ResponseWriter, r *http.Request) {
		deps.DeletePrintOwnerReply(w, r, r.PathValue("code"), r.PathValue("reply"))
	})
	protected.Handle("POST /api/admin/2fa/setup", adminOnly(http.HandlerFunc(deps.Setup2FA)))
	protected.Handle("POST /api/admin/2fa/confirm", adminOnly(http.HandlerFunc(deps.Confirm2FA)))
	protected.Handle("POST /api/admin/2fa/disable", adminOnly(http.HandlerFunc(deps.Disable2FA)))
	protected.Handle("GET /api/admin/beta-signups", adminOnly(http.HandlerFunc(deps.ListBetaSignups)))
	protected.Handle("GET /api/admin/card-orders", adminOnly(http.HandlerFunc(deps.AdminListCardOrders)))
	protected.Handle("PATCH /api/admin/card-orders/{id}", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminUpdateCardOrder(w, r, r.PathValue("id"))
	})))
	protected.Handle("GET /api/admin/products", adminOnly(http.HandlerFunc(deps.AdminListProducts)))
	protected.Handle("POST /api/admin/products", adminOnly(http.HandlerFunc(deps.AdminCreateProduct)))
	protected.Handle("PUT /api/admin/products/{id}", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminUpdateProduct(w, r, r.PathValue("id"))
	})))
	protected.Handle("DELETE /api/admin/products/{id}", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminDeleteProduct(w, r, r.PathValue("id"))
	})))
	protected.Handle("GET /api/admin/prospects", adminOnly(http.HandlerFunc(deps.AdminListProspects)))
	protected.Handle("GET /api/admin/pricing", adminOnly(http.HandlerFunc(deps.AdminGetPricing)))
	protected.Handle("PUT /api/admin/pricing", adminOnly(http.HandlerFunc(deps.AdminUpdatePricing)))
	protected.Handle("PATCH /api/admin/resellers/{email}/price", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminUpdateResellerPrice(w, r, r.PathValue("email"))
	})))
	protected.Handle("GET /api/admin/users/{id}/details", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminGetUserDetails(w, r, r.PathValue("id"))
	})))
	protected.Handle("GET /api/admin/enterprise-requests", adminOnly(http.HandlerFunc(deps.AdminListEnterpriseRequests)))
	protected.Handle("PATCH /api/admin/enterprise-requests/{id}", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminUpdateEnterpriseRequest(w, r, r.PathValue("id"))
	})))

	protected.Handle("GET /api/admin/outreach/senders", adminOnly(http.HandlerFunc(deps.AdminOutreachSenders)))
	protected.Handle("GET /api/admin/outreach/all-users", adminOnly(http.HandlerFunc(deps.AdminOutreachAllUsers)))
	protected.Handle("POST /api/admin/outreach/test", adminOnly(http.HandlerFunc(deps.AdminOutreachTest)))
	protected.Handle("POST /api/admin/outreach/preview", adminOnly(http.HandlerFunc(deps.AdminOutreachPreview)))
	protected.Handle("GET /api/admin/outreach/campaigns", adminOnly(http.HandlerFunc(deps.AdminListOutreachCampaigns)))
	protected.Handle("POST /api/admin/outreach/campaigns", adminOnly(http.HandlerFunc(deps.AdminCreateOutreachCampaign)))
	protected.Handle("GET /api/admin/outreach/campaigns/{id}", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminGetOutreachCampaign(w, r, r.PathValue("id"))
	})))
	protected.Handle("POST /api/admin/outreach/campaigns/{id}/send", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminSendOutreachCampaign(w, r, r.PathValue("id"))
	})))
	protected.Handle("POST /api/admin/outreach/campaigns/{id}/retry", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminRetryOutreachFailed(w, r, r.PathValue("id"))
	})))
	protected.Handle("DELETE /api/admin/outreach/campaigns/{id}", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminDeleteOutreachCampaign(w, r, r.PathValue("id"))
	})))
	// Feedback / unsubscribe page linked from the outreach emails (no login,
	// the token is the key).
	protected.HandleFunc("GET /api/outreach/{token}", func(w http.ResponseWriter, r *http.Request) {
		deps.GetOutreachFeedback(w, r, r.PathValue("token"))
	})
	protected.HandleFunc("POST /api/outreach/{token}/feedback", func(w http.ResponseWriter, r *http.Request) {
		deps.SubmitOutreachFeedback(w, r, r.PathValue("token"))
	})
	protected.HandleFunc("POST /api/outreach/{token}/unsubscribe", func(w http.ResponseWriter, r *http.Request) {
		deps.OutreachUnsubscribe(w, r, r.PathValue("token"))
	})

	protected.Handle("GET /api/admin/services", adminOnly(http.HandlerFunc(deps.AdminListServices)))
	protected.Handle("POST /api/admin/services/{id}", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminSetService(w, r, r.PathValue("id"))
	})))
	protected.Handle("GET /api/admin/cloudpc", adminOnly(http.HandlerFunc(deps.AdminListCloudPCs)))
	protected.Handle("POST /api/admin/cloudpc", adminOnly(http.HandlerFunc(deps.AdminCreateCloudPC)))
	protected.Handle("PATCH /api/admin/cloudpc/{id}", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminUpdateCloudPC(w, r, r.PathValue("id"))
	})))
	protected.Handle("POST /api/admin/cloudpc/{id}/stop", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminStopCloudPC(w, r, r.PathValue("id"))
	})))
	protected.Handle("DELETE /api/admin/cloudpc/{id}", adminOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.AdminDeleteCloudPC(w, r, r.PathValue("id"))
	})))
	// Ecran du code secret ouvert par le scan d'une carte Cloud PC.
	protected.HandleFunc("GET /api/pc/{code}", func(w http.ResponseWriter, r *http.Request) {
		deps.GetCloudPCInfo(w, r, r.PathValue("code"))
	})
	protected.HandleFunc("POST /api/pc/{code}/session", func(w http.ResponseWriter, r *http.Request) {
		deps.OpenCloudPCSession(w, r, r.PathValue("code"))
	})

	userOnly := middleware.RequireUserAuth(env.JWTSecret)
	protected.Handle("GET /api/ai/models", userOnly(http.HandlerFunc(deps.ListModels)))
	protected.Handle("GET /api/ai/conversations", userOnly(http.HandlerFunc(deps.ListConversations)))
	protected.Handle("POST /api/ai/conversations", userOnly(http.HandlerFunc(deps.CreateConversation)))
	protected.Handle("DELETE /api/ai/conversations/{id}", userOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.DeleteConversation(w, r, r.PathValue("id"))
	})))
	protected.Handle("GET /api/ai/conversations/{id}/messages", userOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.ListMessages(w, r, r.PathValue("id"))
	})))
	protected.Handle("POST /api/ai/conversations/{id}/messages", userOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.SendMessage(w, r, r.PathValue("id"))
	})))
	protected.Handle("POST /api/ai/conversations/{id}/generate-image", userOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.GenerateImage(w, r, r.PathValue("id"))
	})))
	protected.Handle("POST /api/ai/conversations/{id}/edit-image", userOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.EditImage(w, r, r.PathValue("id"))
	})))
	protected.Handle("POST /api/ai/conversations/{id}/generate-image-job", userOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.SubmitImageJob(w, r, r.PathValue("id"))
	})))
	protected.Handle("GET /api/ai/generate-image-job/{jobId}", userOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.GetImageJob(w, r, r.PathValue("jobId"))
	})))
	protected.Handle("POST /api/ai/speak", userOnly(http.HandlerFunc(deps.SpeakText)))
	protected.Handle("POST /api/ai/transcribe", userOnly(http.HandlerFunc(deps.TranscribeAudio)))
	protected.Handle("POST /api/ai/video", userOnly(http.HandlerFunc(deps.SubmitVideoJob)))
	protected.Handle("GET /api/ai/video/{id}", userOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.GetVideoJob(w, r, r.PathValue("id"))
	})))
	protected.Handle("POST /api/ai/video/{id}/narrate", userOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.MergeVideoNarration(w, r, r.PathValue("id"))
	})))
	protected.Handle("GET /api/ai/videos", userOnly(http.HandlerFunc(deps.ListVideoJobs)))
	protected.Handle("POST /api/ai/music", userOnly(http.HandlerFunc(deps.SubmitMusicJob)))
	protected.Handle("GET /api/ai/music/{id}", userOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.GetMusicJob(w, r, r.PathValue("id"))
	})))
	protected.Handle("GET /api/ai/musics", userOnly(http.HandlerFunc(deps.ListMusicJobs)))
	protected.Handle("POST /api/ai/embed", userOnly(http.HandlerFunc(deps.EmbedText)))

	protected.Handle("GET /api/ai/card", userOnly(http.HandlerFunc(deps.GetCard)))
	protected.Handle("POST /api/ai/card/enroll-face", userOnly(http.HandlerFunc(deps.EnrollFace)))
	protected.Handle("POST /api/ai/card/disable", userOnly(http.HandlerFunc(deps.DisableCard)))
	protected.Handle("PATCH /api/ai/card/profile-link", userOnly(http.HandlerFunc(deps.UpdateProfileLink)))
	protected.Handle("PATCH /api/ai/card/redirect-mode", userOnly(http.HandlerFunc(deps.UpdateRedirectMode)))

	protected.Handle("POST /api/billing/checkout", userOnly(http.HandlerFunc(deps.CreateCheckout)))
	protected.Handle("POST /api/billing/checkout-pawapay", userOnly(http.HandlerFunc(deps.CreatePawaPayCheckout)))

	protected.Handle("GET /api/connectors/gmail/authorize", userOnly(http.HandlerFunc(deps.GmailAuthorize)))
	protected.Handle("GET /api/connectors/gmail/status", userOnly(http.HandlerFunc(deps.GmailStatus)))
	protected.Handle("POST /api/connectors/gmail/disconnect", userOnly(http.HandlerFunc(deps.GmailDisconnect)))
	protected.Handle("POST /api/connectors/gmail/send", userOnly(http.HandlerFunc(deps.GmailSend)))

	protected.Handle("GET /api/connectors/facebook/authorize", userOnly(http.HandlerFunc(deps.FacebookAuthorize)))
	protected.Handle("POST /api/connectors/facebook/publish", userOnly(http.HandlerFunc(deps.FacebookPublish)))
	protected.Handle("POST /api/connectors/publish-video", userOnly(http.HandlerFunc(deps.PublishVideo)))
	protected.Handle("GET /api/connectors/youtube/authorize", userOnly(http.HandlerFunc(deps.YouTubeAuthorize)))
	protected.Handle("GET /api/connectors/tiktok/authorize", userOnly(http.HandlerFunc(deps.TikTokAuthorize)))
	protected.Handle("GET /api/connectors/linkedin/authorize", userOnly(http.HandlerFunc(deps.LinkedInAuthorize)))

	// Status/disconnect are identical across facebook/youtube/tiktok, so they
	// share one generic handler parameterized by {provider} - see
	// handlers/connectors_social.go. The literal /gmail/status route above
	// still wins for that provider (Go's mux prefers the more specific match).
	protected.Handle("GET /api/connectors/{provider}/status", userOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.SocialStatus(w, r, r.PathValue("provider"))
	})))
	protected.Handle("POST /api/connectors/{provider}/disconnect", userOnly(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deps.SocialDisconnect(w, r, r.PathValue("provider"))
	})))

	// Single action-dispatch endpoint replacing the previous Google Apps
	// Script backend - see app/api/appscript/route.ts (now forwarding here
	// instead of script.google.com) and handlers/legacy_switch.go. Auth is
	// per-action via a token field in the body/query, not this router, so it
	// isn't wrapped in adminOnly/userOnly like the routes above.
	protected.HandleFunc("GET /api/legacy", deps.LegacyGet)
	protected.HandleFunc("POST /api/legacy", deps.LegacyPost)

	protected.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		httpx.WriteError(w, http.StatusNotFound, "Not found")
	})

	mux.Handle("/", middleware.RequireServiceKey(env.ServiceAPIKey)(protected))

	handler := middleware.Chain(mux,
		middleware.SecurityHeaders,
		middleware.CORS(env.CORSOrigin),
		middleware.MaxBody(maxBodyBytes),
		middleware.Recover,
	)

	log.Printf("[backend] listening on port %s", env.Port)
	if err := http.ListenAndServe(":"+env.Port, handler); err != nil {
		log.Fatalf("[backend] fatal startup error: %v", err)
	}
}
