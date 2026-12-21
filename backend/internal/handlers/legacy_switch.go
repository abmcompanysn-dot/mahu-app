package handlers

import (
	"context"
	"errors"

	"mahu-backend/internal/models"
)

// runLegacyAction is doPost(e)'s switch statement. The first block are
// public actions (no token required); the default branch requires an
// authenticated user, mirroring the previous `if (!user) throw ...` guard
// ahead of the nested authenticated-actions switch.
func (d *Deps) runLegacyAction(ctx context.Context, action string, payload map[string]any, user *models.User) (any, error) {
	switch action {
	case "registerUser":
		// enterpriseId is only set internally (legacyCreateEmployee) - accepting it
		// here would let a public signup skip the card code / deposit check.
		return d.legacyRegisterUser(ctx, str(payload, "email"), str(payload, "password"), "", str(payload, "cardCode"), str(payload, "profileUrl"))
	case "activateBlankCard":
		return d.legacyActivateBlankCard(ctx, payload)
	case "reviewBlankCard":
		return d.legacyReviewBlankCard(ctx, str(payload, "token"), str(payload, "decision"))
	case "checkProfileAvailability":
		return d.legacyCheckProfileAvailability(ctx, str(payload, "profileUrl"))
	case "loginUser":
		return d.legacyLoginUser(ctx, str(payload, "email"), str(payload, "password"))
	case "forgotPassword":
		return d.legacyForgotPassword(ctx, str(payload, "email"))
	case "resetPassword":
		return d.legacyResetPassword(ctx, str(payload, "token"), str(payload, "newPassword"))
	case "trackView":
		return d.legacyTrackView(ctx, str(payload, "profileUrl"), str(payload, "source"))
	case "handleLeadCapture":
		return d.legacyHandleLeadCapture(ctx, payload)
	case "submitWidgetMessage":
		return d.legacySubmitWidgetMessage(ctx, payload)
	case "getProfileData":
		userParam := str(payload, "user")
		return d.legacyGetProfileData(ctx, userParam)
	case "getPortfolioOffer":
		return d.legacyGetPortfolioOffer(ctx)
	case "getPortfolioPublic":
		return d.legacyGetPortfolioPublic(ctx, str(payload, "user"))
	case "checkCardStatus":
		return d.legacyCheckCardStatus(ctx, payload)
	case "quickRegisterAndActivate":
		// Ancienne action v1 (aucune page ne l'appelle) : creait un compte sans
		// code de carte paye et pouvait s'attribuer n'importe quelle carte.
		return map[string]any{"success": false, "error": "Action desactivee. Activez votre carte depuis la page d'inscription."}, nil
	case "saveCustomCardOrder":
		return d.legacySaveCustomCardOrder(ctx, payload)
	case "saveStoreOrder":
		return d.legacySaveStoreOrder(ctx, payload)
	case "contactSupport":
		return d.legacyContactSupport(ctx, payload, user)
	case "getRdvSlots":
		return d.legacyGetRdvSlots(ctx, payload)
	case "bookRdv":
		return d.legacyBookRdv(ctx, payload)
	}

	// Every action below requires an authenticated user.
	if user == nil {
		return nil, errors.New("Token d'authentification invalide ou manquant.")
	}

	switch action {
	case "changePassword":
		return d.legacyChangePassword(ctx, payload, user)
	case "getRdvConfig":
		return d.legacyGetRdvConfig(ctx, user)
	case "saveRdvConfig":
		return d.legacySaveRdvConfig(ctx, payload, user)
	case "listRdv":
		return d.legacyListRdv(ctx, payload, user)
	case "updateRdvStatus":
		return d.legacyUpdateRdvStatus(ctx, payload, user)
	case "getDashboardData":
		return d.legacyGetDashboardData(ctx, user)
	case "saveProfile":
		return d.legacySaveProfile(ctx, payload, user)
	case "listMyProfiles":
		return d.legacyListMyProfiles(ctx, user)
	case "addExtraProfile":
		return d.addExtraProfile(ctx, user, str(payload, "profileUrl"), str(payload, "cardCode"), false)
	case "getExtraProfile":
		return d.legacyGetExtraProfile(ctx, payload, user)
	case "saveExtraProfile":
		return d.legacySaveExtraProfile(ctx, payload, user)
	case "getPortfolio":
		return d.legacyGetPortfolio(ctx, user)
	case "savePortfolio":
		return d.legacySavePortfolio(ctx, payload, user)
	case "saveProfileImage":
		imageType := str(payload, "imageType")
		return d.legacySaveProfileImage(ctx, imageType, str(payload, "imageUrl"), user)
	case "saveDocument":
		return d.legacySaveDocument(ctx, payload, user)
	case "deleteDocument":
		return d.legacyDeleteDocument(ctx, str(payload, "docId"), user)
	case "updateOnboardingData":
		return d.legacyUpdateOnboardingData(ctx, payload, user)
	case "setModuleState":
		d.legacySetModuleState(ctx, str(payload, "moduleName"), boolField(payload, "isEnabled"), user)
		return map[string]any{"success": true}, nil
	case "getUploadSignature":
		// Envoi de photo/video sur Cloudinary : signe par le serveur pour un
		// utilisateur connecte (signed=false tant que le secret n'est pas configure).
		return d.legacyUploadSignature(), nil
	case "getPublicProfileUrl":
		return d.legacyGetPublicProfileUrl(user), nil
	case "logout":
		return map[string]any{"success": true}, nil
	case "syncCart":
		return map[string]any{"success": true}, nil
	case "linkNfcCard":
		return d.legacyLinkNfcCard(ctx, str(payload, "nfcId"), user)
	case "createEmployee":
		return d.legacyCreateEmployee(ctx, payload, user)
	case "saveEnterpriseInfo":
		return d.legacySaveEnterpriseInfo(ctx, payload, user)
	case "adminRegisterClient":
		return d.legacyAdminRegisterClient(ctx, payload, user)
	case "deleteEmployee":
		return d.legacyDeleteEmployee(ctx, payload, user)
	case "getTeamCards":
		return d.legacyGetTeamCards(ctx, user)
	case "deleteProspects":
		return d.legacyDeleteProspects(ctx, payload, user)
	case "updateProspectStatus":
		return d.legacyUpdateProspectStatus(ctx, payload, user)
	case "getTeamProspects":
		return d.legacyGetTeamProspects(ctx, user)
	case "activatePhysicalCard":
		return d.legacyActivatePhysicalCard(ctx, payload, user)
	case "adminGetCardsData":
		return d.legacyAdminGetCardsData(ctx, user)
	case "adminGenerateCardCodes":
		return d.legacyAdminGenerateCardCodes(ctx, payload, user)
	case "adminUpdateCardSale":
		return d.legacyAdminUpdateCardSale(ctx, payload, user)
	case "adminAssignCardLot":
		return d.legacyAdminAssignCardLot(ctx, payload, user)
	case "adminCreateReseller":
		return d.legacyAdminCreateReseller(ctx, payload, user)
	case "adminDeactivateCard":
		return d.legacyAdminDeactivateCard(ctx, payload, user)
	case "adminListPortfolioCards":
		return d.legacyAdminListPortfolioCards(ctx, user)
	case "adminMarkPortfolioCardsPrinted":
		return d.legacyAdminMarkPortfolioCardsPrinted(ctx, payload, user)
	case "adminActivatePortfolio":
		return d.legacyAdminActivatePortfolio(ctx, payload, user)
	case "adminBroadcastMessage":
		return d.legacyAdminBroadcastMessage(ctx, payload, user)
	}

	return map[string]any{"error": "Action POST non reconnue."}, nil
}
