"use strict";

// === ADMINISTRATION DANS LE DASHBOARD (ÉTAPE 100) ===
// L'administration de Vocab n'est plus dans l'appli : elle est dans le dashboard nuagepean
// (https://dashboard.nuagepean.fr/vocab-admin.html). Le serveur (tables, RPC admin_* / mod_*, crons, send-push) ne change pas.
// - Réglages → Mon compte : carte « Administration (dashboard) », pour l'admin seulement (auth.isAdmin, lu par my_profile).
// - Anciens liens #admin, #admin-… (favoris, vieilles notifications) : l'admin part vers l'écran correspondant du dashboard,
//   les autres comptes (modérateurs compris) arrivent sur Réglages.
// - Les modérateurs n'ont plus d'écran dans l'appli (choix de Jules) ; leurs droits restent sur le serveur.
// Textes : clés adl.* (js/i18n/admin-lien-<langue>.js).
const AdminLink = (() => {
  const URL_BASE = "https://dashboard.nuagepean.fr/vocab-admin.html";
  // Ancien écran de l'appli → écran du dashboard.
  const OLD = {
    "admin": "accueil", "admin-demandes": "claude", "admin-journal": "journal", "admin-comptes": "comptes",
    "admin-fiche": "comptes", "admin-annonces": "annonces", "admin-modeles": "modeles", "admin-notifications": "notifications",
    "admin-dictionnaire": "dictionnaire", "admin-erreurs": "erreurs", "admin-sauvegardes": "sauvegardes", "admin-idees": "idees",
    "admin-messages": "messages", "admin-equipes": "equipes", "admin-moderateurs": "moderateurs", "admin-signalements": "signalements"
  };
  function url(section) { return URL_BASE + "#" + (section || "accueil"); }
  function isAdmin() { return auth.mode === "supabase" && !!auth.isAdmin; }
  // Ancien lien de l'administration ? (hash sans « # »)
  function isOld(h) { return Object.prototype.hasOwnProperty.call(OLD, String(h || "")); }
  // Appelé par showScreen quand le hash est un ancien écran admin : Réglages dans l'appli, et le dashboard pour l'admin.
  function redirect(h) {
    try { history.replaceState(null, "", "#" + HASH_OF.settings); } catch (e) {}
    if (isAdmin()) {
      try { location.assign(url(OLD[h])); } catch (e) {}
    }
  }
  function open() {
    const w = (() => { try { return window.open(url("accueil"), "_blank", "noopener"); } catch (e) { return null; } })();
    if (!w) { try { location.assign(url("accueil")); } catch (e) {} }
  }
  // Carte des Réglages (#adminCard) : visible pour l'admin seulement.
  function renderCard() {
    const c = $("#adminCard");
    if (!c) return;
    c.hidden = !isAdmin();
  }
  function init() {
    const b = $("#btnAdmin");
    if (b) b.addEventListener("click", open);
  }
  return { url, isAdmin, isOld, redirect, open, renderCard, init };
})();
