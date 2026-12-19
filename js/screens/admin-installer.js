"use strict";

// === ADMINISTRATION : VERSIONS — INSTALLATION OBLIGATOIRE (ÉTAPE 94) ===
// Administration → Notifications → onglet « Versions » (npReleaseTab, js/screens/admin-release.js) : carte
// « Installation obligatoire », après « Version minimale acceptée ». Côté utilisateur : js/installer.js (Installer).
// Serveur : claude/supabase-etape94.sql : install_required_get() → { on, updated_at } (on = true sans ligne) ;
// admin_install_required_set(p_on boolean) (admin non bloqué ; journal admin_settings, clé install_required).
// « Activer » / « Désactiver » → confirmation → enregistrement. Droit de réglage : notif.release (comme la version minimale).
// Script SQL absent : message, aucune erreur (l'installation reste obligatoire : valeur par défaut de js/installer.js).
const instAd = { started: false, loading: false, missing: false, err: "", data: null, busy: false };

function instAdRerender() { if (typeof rlRerender === "function") rlRerender(); }
async function instAdLoad() {
  instAd.started = true; instAd.loading = true; instAd.err = "";
  try {
    instAd.data = await aqRpc("install_required_get");
    instAd.missing = false;
  } catch (e) { instAd.missing = alIsMissing(e); instAd.err = instAd.missing ? "" : modErrText(e); }
  instAd.loading = false;
  instAdRerender();
}
async function instAdSave(on) {
  if (instAd.busy) return;
  instAd.busy = true; instAdRerender();
  try {
    instAd.data = await aqRpc("admin_install_required_set", { p_on: on });
    instAd.err = "";
    try { Installer.setCached(!(instAd.data && instAd.data.on === false)); } catch (e) {}
    toast(on ? t("inst.ad.savedOn") : t("inst.ad.savedOff"));
  } catch (e) { toast(alIsMissing(e) ? t("inst.ad.missing") : modErrText(e)); }
  instAd.busy = false;
  instAdRerender();
}
function instAdCard(root) {
  if (!instAd.started) instAdLoad();
  const c = el("div", "card inst-ad");
  c.id = "instAdCard";
  c.appendChild(el("h3", "np-h3", t("inst.ad.h")));
  c.appendChild(el("p", "hint", t("inst.ad.help")));
  root.appendChild(c);
  let here = false;
  try { here = Installer.installed(); } catch (e) {}
  if (instAd.missing) {
    c.appendChild(el("div", "np-msg", t("inst.ad.missing")));
    return;
  }
  if (instAd.err) c.appendChild(el("div", "q-err", instAd.err));
  if (!instAd.data) { if (instAd.loading) c.appendChild(el("div", "muted", t("admin.loading"))); return; }
  const on = instAd.data.on !== false;
  const kv = (k, v, cls) => { const r = el("div", "rl-kv" + (cls ? " " + cls : "")); r.append(el("span", null, k), el("b", null, v)); c.appendChild(r); };
  kv(t("inst.ad.cur"), (on ? t("inst.ad.on") : t("inst.ad.off")) + (instAd.data.updated_at ? " · " + rlDate(instAd.data.updated_at) : ""), on ? "inst-ad-on" : "");
  c.appendChild(el("p", "hint", t("inst.ad.here", { s: here ? t("inst.ad.hereApp") : t("inst.ad.hereTab") })));
  const b = el("button", "btn " + (on ? "" : "primary"), on ? t("inst.ad.turnOff") : t("inst.ad.turnOn"));
  b.type = "button"; b.id = "instAdToggle";
  b.disabled = instAd.busy;
  b.addEventListener("click", () => {
    const next = !on;
    openModal(t("inst.ad.h"), el("p", null, next ? t("inst.ad.help") : t("inst.ad.off")), [
      { label: t("cancel") },
      { label: next ? t("inst.ad.turnOn") : t("inst.ad.turnOff"), kind: "primary", perm: "notif.release", onClick: () => { instAdSave(next); } }
    ]);
  });
  c.appendChild(b);
}
