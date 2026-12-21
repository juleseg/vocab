"use strict";

// === LIMITES CLAUDE PAR PERSONNE (ÉTAPE 102, demande D-vocab-4 du dashboard nuagepean) ===
// Le serveur déclare chaque demande à Claude au dashboard nuagepean, qui tient un nombre de demandes par jour, semaine et
// mois. Limite atteinte : la demande reste « En attente » et la tâche Claude ne la prend pas avant que les crédits
// reviennent (ou que la personne la relance sur le dashboard). Ce fichier lit seulement l'état de ses demandes
// (rpc claude_quota_mine, sql/etape102.sql de la branche truenas) pour l'afficher dans « Demandes à Claude ».
// Rien n'est gardé sur l'appareil ; fonction absente ou erreur = rien d'affiché (comme avant l'étape 102).
const QC_MANAGE_URL = "https://dashboard.nuagepean.fr/";

const QuotaClaude = (() => {
  let byId = {};
  async function load(client) {
    try {
      const r = await withTimeout(client.rpc("claude_quota_mine"), 8000);
      if (r && !r.error && Array.isArray(r.data)) {
        const m = {};
        r.data.forEach(x => { if (x && x.request_id) m[x.request_id] = x; });
        byId = m;
      }
    } catch (e) { /* hors ligne ou fonction absente : on garde l'état précédent */ }
  }
  // { blocked: ["jour"|"semaine"|"mois"], next_at } si la demande attend des crédits, sinon null.
  function info(id) {
    const x = byId[id];
    return x && Array.isArray(x.blocked) && x.blocked.length ? x : null;
  }
  // Ligne à afficher sous une demande en attente de crédits.
  function node(id) {
    const x = info(id);
    if (!x) return null;
    const p = ["mois", "semaine", "jour"].find(k => x.blocked.includes(k)) || "jour";
    let d = "";
    try { if (x.next_at) d = queueDate(x.next_at); } catch (e) { d = ""; }
    const box = el("div", "qc-held");
    box.appendChild(el("span", null, t(d ? "qc.held" : "qc.heldNoDate", { p: t("qc.p." + p), d }) + " "));
    const a = el("a", "qc-manage", t("qc.manage"));
    a.href = QC_MANAGE_URL; a.target = "_blank"; a.rel = "noopener";
    box.appendChild(a);
    return box;
  }
  return { load, info, node };
})();
