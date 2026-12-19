// js/demenagement.js — DÉMÉNAGEMENT DE VOCAB SUR LE SERVEUR PERSONNEL (vocab.nuagepean.fr)
// Chargé TOUT EN HAUT de index.html, sans defer : agit avant que l'appli ne démarre.
// Ne fait rien sur la nouvelle adresse ni en local. Sur l'ancienne (juleseg.github.io) :
//   MODE "off"         : rien, l'appli marche normalement.
//   MODE "maintenance" : page « maintenance en cours », l'appli ne démarre pas (aucune écriture dans l'ancienne base).
//   MODE "moved"       : page « nouvelle version en ligne » + bouton vers la nouvelle adresse + tuto d'installation
//                        avec Chrome. L'appli ne démarre pas (plus aucune écriture dans l'ancienne base).
(function () {
  var MODE = "moved"; // "off" | "maintenance" | "moved"
  var NEW_URL = "https://vocab.nuagepean.fr/";
  if (MODE === "off" || !/github\.io$/.test(location.hostname)) return;

  // Langue : ?lang=fr|en|ko (sélecteur en haut de la page), sinon celle du navigateur.
  var qm = /[?&]lang=(fr|en|ko)/.exec(location.search);
  var lang = qm ? qm[1] : (navigator.language || "fr").slice(0, 2);
  var T = {
    fr: {
      maintenance: ["Maintenance en cours", "Vocab déménage sur un nouveau serveur. L'appli revient dans quelques heures à une nouvelle adresse : vocab.nuagepean.fr. Tes cartes et ta progression sont gardées ; il faudra seulement te reconnecter (identifiant + code) à la nouvelle adresse."],
      badge: "Nouvelle version en ligne",
      title: "Vocab a une nouvelle adresse",
      intro: "Vocab tourne maintenant sur son propre serveur. Tes cartes, ta progression, tes amis et tes images y sont déjà : rien n'est perdu.",
      go: "Ouvrir le nouveau Vocab",
      howTitle: "Installer l'appli (avec Google Chrome)",
      chrome: "Utilise Google Chrome : c'est le navigateur qui installe Vocab comme une vraie appli (icône, plein écran, notifications).",
      android: ["Sur Android", [
        "Ouvre <b>vocab.nuagepean.fr</b> dans <b>Chrome</b> (bouton ci-dessus).",
        "Touche le menu <b>⋮</b> en haut à droite.",
        "Choisis <b>Installer l'application</b> (ou <b>Ajouter à l'écran d'accueil</b> → <b>Installer</b>).",
        "Ouvre Vocab depuis la nouvelle icône et connecte-toi avec ton <b>identifiant</b> et ton <b>code PIN</b>."]],
      pc: ["Sur ordinateur", [
        "Ouvre <b>vocab.nuagepean.fr</b> dans <b>Chrome</b>.",
        "Clique sur l'icône <b>Installer</b> (écran avec une flèche) à droite de la barre d'adresse, ou menu <b>⋮</b> → <b>Caster, enregistrer et partager</b> → <b>Installer la page en tant qu'application</b>.",
        "Connecte-toi avec ton identifiant et ton code PIN."]],
      iphone: ["Sur iPhone / iPad", [
        "Ouvre <b>vocab.nuagepean.fr</b> dans Chrome (ou Safari).",
        "Touche le bouton <b>Partager</b> <b>⬆</b>, puis <b>Sur l'écran d'accueil</b>.",
        "Connecte-toi avec ton identifiant et ton code PIN."]],
      after: "Après l'installation : supprime l'ancienne icône Vocab, et réactive les notifications dans le nouveau Vocab si tu les utilisais.",
      old: "Cette ancienne adresse ne sert plus."
    },
    ko: {
      maintenance: ["점검 중", "Vocab이 새 서버로 이사하고 있어요. 몇 시간 후 새 주소 vocab.nuagepean.fr 에서 다시 열립니다. 카드와 학습 기록은 그대로 있고, 새 주소에서 아이디와 비밀번호(PIN)로 다시 로그인하기만 하면 돼요."],
      badge: "새 버전 오픈",
      title: "Vocab 주소가 바뀌었어요",
      intro: "이제 Vocab은 자체 서버에서 운영돼요. 카드, 학습 기록, 친구, 이미지가 모두 그대로 있어요. 잃어버린 건 없어요.",
      go: "새 Vocab 열기",
      howTitle: "앱 설치하기 (Google Chrome 사용)",
      chrome: "Google Chrome을 사용하세요. Chrome에서 설치해야 진짜 앱처럼 쓸 수 있어요 (아이콘, 전체 화면, 알림).",
      android: ["안드로이드", [
        "<b>Chrome</b>에서 <b>vocab.nuagepean.fr</b> 을 여세요 (위 버튼).",
        "오른쪽 위 <b>⋮</b> 메뉴를 누르세요.",
        "<b>앱 설치</b> (또는 <b>홈 화면에 추가</b> → <b>설치</b>)를 누르세요.",
        "새 아이콘으로 Vocab을 열고 <b>아이디</b>와 <b>비밀번호(PIN)</b>로 로그인하세요."]],
      pc: ["컴퓨터", [
        "<b>Chrome</b>에서 <b>vocab.nuagepean.fr</b> 을 여세요.",
        "주소창 오른쪽의 <b>설치</b> 아이콘(화살표가 있는 화면)을 누르거나, <b>⋮</b> 메뉴 → <b>전송, 저장, 공유</b> → <b>페이지를 앱으로 설치</b>를 누르세요.",
        "아이디와 비밀번호(PIN)로 로그인하세요."]],
      iphone: ["아이폰 / 아이패드", [
        "Chrome(또는 Safari)에서 <b>vocab.nuagepean.fr</b> 을 여세요.",
        "<b>공유</b> 버튼 <b>⬆</b> → <b>홈 화면에 추가</b>를 누르세요.",
        "아이디와 비밀번호(PIN)로 로그인하세요."]],
      after: "설치한 뒤에는 예전 Vocab 아이콘을 지우고, 알림을 쓰던 분은 새 Vocab에서 알림을 다시 켜 주세요.",
      old: "이 예전 주소는 더 이상 사용하지 않아요."
    },
    en: {
      maintenance: ["Maintenance in progress", "Vocab is moving to a new server. The app will be back in a few hours at a new address: vocab.nuagepean.fr. Your cards and progress are kept; you will just need to sign in again (username + PIN) at the new address."],
      badge: "New version online",
      title: "Vocab has a new address",
      intro: "Vocab now runs on its own server. Your cards, progress, friends and images are already there: nothing is lost.",
      go: "Open the new Vocab",
      howTitle: "Install the app (with Google Chrome)",
      chrome: "Use Google Chrome: it installs Vocab like a real app (icon, full screen, notifications).",
      android: ["On Android", [
        "Open <b>vocab.nuagepean.fr</b> in <b>Chrome</b> (button above).",
        "Tap the <b>⋮</b> menu at the top right.",
        "Choose <b>Install app</b> (or <b>Add to Home screen</b> → <b>Install</b>).",
        "Open Vocab from the new icon and sign in with your <b>username</b> and <b>PIN</b>."]],
      pc: ["On a computer", [
        "Open <b>vocab.nuagepean.fr</b> in <b>Chrome</b>.",
        "Click the <b>Install</b> icon (screen with an arrow) at the right of the address bar, or menu <b>⋮</b> → <b>Cast, save and share</b> → <b>Install page as app</b>.",
        "Sign in with your username and PIN."]],
      iphone: ["On iPhone / iPad", [
        "Open <b>vocab.nuagepean.fr</b> in Chrome (or Safari).",
        "Tap <b>Share</b> <b>⬆</b>, then <b>Add to Home Screen</b>.",
        "Sign in with your username and PIN."]],
      after: "After installing: delete the old Vocab icon, and turn notifications back on in the new Vocab if you used them.",
      old: "This old address is no longer used."
    }
  };
  if (!T[lang]) lang = "fr";
  var t = T[lang];
  var NAMES = { fr: "Français", en: "English", ko: "한국어" };
  var langBar = '<nav class="langs">' + ["fr", "en", "ko"].map(function (l) {
    return '<a href="?lang=' + l + '" lang="' + l + '"' + (l === lang ? ' class="on" aria-current="true"' : "") + ">" + NAMES[l] + "</a>";
  }).join("") + "</nav>";

  var css =
    "<style>body{margin:0;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;background:#f4f6fb;color:#1c2333;line-height:1.5}" +
    "@media (prefers-color-scheme:dark){body{background:#12151c;color:#e6e9f0}.dm .card{background:#1c212c!important;border-color:#2c3342!important}}" +
    ".dm{max-width:560px;margin:0 auto;padding:24px 18px 40px}" +
    ".dm .badge{display:inline-block;background:#1f9d55;color:#fff;font-weight:700;font-size:.85em;padding:5px 12px;border-radius:999px}" +
    ".dm h1{font-size:1.6em;margin:14px 0 8px}.dm h2{font-size:1.15em;margin:0 0 8px}.dm h3{font-size:1em;margin:14px 0 6px}" +
    ".dm .go{display:block;text-align:center;margin:20px 0;padding:16px;border-radius:14px;background:#2f5bd3;color:#fff;text-decoration:none;font-weight:700;font-size:1.15em}" +
    ".dm .url{text-align:center;font-size:.9em;opacity:.75;margin-top:-12px}" +
    ".dm .card{background:#fff;border:1px solid #dde3ef;border-radius:14px;padding:16px 18px;margin-top:16px}" +
    ".dm ol{margin:0;padding-left:1.3em}.dm li{margin:4px 0}" +
    ".dm .tip{background:#fff6dc;color:#5a4300;border-radius:10px;padding:10px 12px;font-size:.95em}" +
    ".dm .langs{display:flex;justify-content:flex-end;gap:6px;margin-bottom:14px}" +
    ".dm .langs a{padding:6px 12px;border-radius:999px;border:1px solid #c9d2e3;color:inherit;text-decoration:none;font-size:.9em}" +
    ".dm .langs a.on{background:#2f5bd3;border-color:#2f5bd3;color:#fff;font-weight:700}" +
    ".dm .foot{text-align:center;font-size:.85em;opacity:.6;margin-top:22px}</style>";

  var html;
  if (MODE === "maintenance") {
    var m = t.maintenance;
    html = '<div class="dm" style="text-align:center;margin-top:10vh">' + langBar + '<div class="tip" style="font-weight:700">⚠ ' + m[0] +
      '</div><h1>Vocab</h1><p>' + m[1] + "</p></div>";
  } else {
    var steps = function (s) {
      return "<h3>" + s[0] + "</h3><ol>" + s[1].map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ol>";
    };
    html = '<div class="dm">' + langBar +
      '<span class="badge">✨ ' + t.badge + "</span>" +
      "<h1>" + t.title + "</h1><p>" + t.intro + "</p>" +
      '<a class="go" href="' + NEW_URL + '">' + t.go + " →</a>" +
      '<div class="url">vocab.nuagepean.fr</div>' +
      '<div class="card"><h2>📲 ' + t.howTitle + '</h2><p class="tip">' + t.chrome + "</p>" +
      steps(t.android) + steps(t.pc) + steps(t.iphone) + "</div>" +
      '<div class="card"><p style="margin:0">✅ ' + t.after + "</p></div>" +
      '<div class="foot">' + t.old + "</div></div>";
  }
  document.documentElement.lang = lang;
  document.write(css + html + '<plaintext style="display:none">');
})();
