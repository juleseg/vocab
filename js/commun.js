"use strict";

// === OUTILS COMMUNS (ÉTAPE 100) ===
// L'administration a quitté l'appli (étape 100 : elle est dans le dashboard, https://dashboard.nuagepean.fr/vocab-admin.html).
// Ces petites fonctions vivaient dans les anciens écrans admin (js/screens/admin-*.js) mais servent aussi aux écrans
// utilisateur : elles gardent leur nom pour ne rien changer ailleurs.
//   aqRpc            appel d'une fonction du serveur (annonces, Amis, ligue…)
//   alIsMissing      erreur « fonction / table absente » (script SQL pas lancé) : à ignorer sans message
//   admDate          date courte dans la langue de l'interface (Amis, équipes)
//   dashFmt/dashRate nombre et pourcentage dans la langue de l'interface (Amis, ligue, équipes, XP)
//   dashTz           fuseau horaire de l'appareil (notifications)
//   dashBucketLabel  libellé d'un jour ou d'un mois (Stats, XP)
//   fcCalendar       calendrier d'activité façon « contributions » (Stats → Série)

async function aqRpc(name, args) {
  const cl = Supa.client();
  if (!cl) throw new Error("no client");
  const r = await withTimeout(cl.rpc(name, args || {}), 20000);
  if (r && r.error) throw r.error;
  return r ? r.data : null;
}
function alIsMissing(e) {
  const code = String((e && e.code) || ""), msg = String((e && (e.message || e.msg)) || "");
  return ["PGRST202", "42883", "PGRST205", "42P01"].includes(code) || /could not find|does not exist|schema cache/i.test(msg);
}
function admDate(ts) {
  if (!ts) return t("admin.never");
  try { return new Date(ts).toLocaleDateString(state.settings.uiLang); } catch (e) { return String(ts).slice(0, 10); }
}
function dashTz() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch (e) { return "UTC"; } }
function dashNum(v) { return num(Number(v), 0); }
function dashRate(v) { try { return (Number(v) || 0).toLocaleString(state.settings.uiLang, { maximumFractionDigits: 1 }) + " %"; } catch (e) { return (Number(v) || 0) + " %"; } }
function dashFmt(v) { try { return dashNum(v).toLocaleString(state.settings.uiLang); } catch (e) { return String(dashNum(v)); } }
function dashBucketDate(s) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || "")); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(NaN); }
function dashBucketLabel(s, month, long) {
  const d = dashBucketDate(s);
  if (isNaN(d)) return String(s || "");
  const o = month ? (long ? { month: "long", year: "numeric" } : { month: "short" })
                  : (long ? { weekday: "short", day: "numeric", month: "long" } : { day: "numeric", month: "numeric" });
  try { return d.toLocaleDateString(state.settings.uiLang, o); } catch (e) { return String(s); }
}

// Calendrier d'activité (étape 26, repris par Stats → Série à l'étape 28).
// cal = { from, to, days: [{ day, reviewed, sessions }] } ;
// o = { frozen: Set, valid: Set (objectif atteint), store: objet où garder la légende touchée (cap), line: (n, sessions) → texte }.
function fcLevel(n) { return n <= 0 ? 0 : n < 10 ? 1 : n < 30 ? 2 : n < 60 ? 3 : 4; }
function fcCalendar(cal, o) {
  o = o || {};
  const store = o.store || {};
  const box = el("div", "card fc-cal");
  box.appendChild(el("div", "dash-ch-title", t("fc.calendar")));
  const cap = el("div", "dash-ch-cap", store.cap || t("fc.calTap"));
  box.appendChild(cap);
  const from = dashBucketDate(cal.from), to = dashBucketDate(cal.to);
  if (isNaN(from) || isNaN(to)) { box.appendChild(el("p", "muted", "—")); return box; }
  const byDay = new Map(arr(cal.days).map(x => [String(x.day).slice(0, 10), x]));
  const frozen = o.frozen || new Set(), valid = o.valid || new Set();
  const wrap = el("div", "fc-cal-wrap");
  const lab = el("div", "fc-cal-days");
  [0, 2, 4, 6].forEach(i => {     // lun, mer, ven, dim
    const d = new Date(2024, 0, 1 + i);          // 1er janvier 2024 = lundi
    const s = el("span", null, (() => { try { return d.toLocaleDateString(state.settings.uiLang, { weekday: "narrow" }); } catch (e) { return ""; } })());
    s.style.gridRow = String(i + 1);
    lab.appendChild(s);
  });
  wrap.appendChild(lab);
  const grid = el("div", "fc-cal-grid");
  for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
    const k = todayStr(d), x = byDay.get(k), n = x ? dashNum(x.reviewed) : 0, ses = x ? dashNum(x.sessions) : 0;
    const lvl = Math.max(fcLevel(n), ses > 0 ? 1 : 0);
    const c = el("button", "fc-day l" + lvl + (frozen.has(k) ? " frozen" : "") + (valid.has(k) ? " valid" : "") + (k === todayStr() ? " today" : ""));
    c.type = "button";
    c.dataset.day = k;
    const line = lvl ? (o.line ? o.line(n, ses) : t("fc.calLine", { n, s: ses })) : t("fc.calNone");
    const txt = dashBucketLabel(k, false, true) + " : " + (frozen.has(k) ? t("fc.frozen") : line + (valid.has(k) ? " · " + t("sk.calGoal") : ""));
    c.title = txt; c.setAttribute("aria-label", txt);
    c.addEventListener("click", () => { store.cap = txt; cap.textContent = txt; });
    grid.appendChild(c);
  }
  wrap.appendChild(grid);
  box.appendChild(wrap);
  const leg = el("div", "fc-legend");
  leg.appendChild(el("span", "muted", t("fc.less")));
  [0, 1, 2, 3, 4].forEach(l => leg.appendChild(el("span", "fc-day l" + l)));
  leg.appendChild(el("span", "muted", t("fc.more")));
  leg.appendChild(el("span", "fc-day frozen"));
  leg.appendChild(el("span", "muted", t("fc.frozen")));
  leg.appendChild(el("span", "fc-day l1 valid"));
  leg.appendChild(el("span", "muted", t("sk.calGoal")));
  box.appendChild(leg);
  return box;
}
