// Installation comme application (Android / Chrome / ordinateur). Sans effet dans l'artifact Claude ni en local.
// Étape 94 : aussi sur la nouvelle adresse (vocab.nuagepean.fr), plus seulement github.io : sans service worker,
// pas de notifications ni de fonctionnement hors connexion. Demande d'installation du navigateur
// (beforeinstallprompt) gardée dès le début dans window.vocabBip (bouton « Installer l'appli », js/installer.js).
(function () {
  try {
    window.addEventListener("beforeinstallprompt", function (e) {
      window.vocabBip = e;
      try { window.dispatchEvent(new Event("vocab-bip")); } catch (x) {}
    });
    window.addEventListener("appinstalled", function () { window.vocabBip = null; });
  } catch (e) {}
  if (!("serviceWorker" in navigator) || location.protocol !== "https:") return;
  if (/^(localhost|127\.)/.test(location.hostname) || /claude\.(ai|site)|claudeusercontent/.test(location.hostname)) return;
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  });
})();
