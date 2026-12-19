// js/demenagement.js — DÉMÉNAGEMENT DE VOCAB SUR LE SERVEUR PERSONNEL (vocab.nuagepean.fr)
// Chargé TOUT EN HAUT de index.html, sans defer : agit avant que l'appli ne démarre.
// Ne fait rien sur la nouvelle adresse ni en local. Sur l'ancienne (juleseg.github.io) :
//   MODE "maintenance" : page « maintenance en cours », l'appli ne démarre pas (aucune écriture dans l'ancienne base).
//   MODE "moved"       : page « Vocab a déménagé » + redirection automatique vers la nouvelle adresse.
(function () {
  var MODE = "maintenance"; // "off" | "maintenance" | "moved"
  var NEW_URL = "https://vocab.nuagepean.fr/";
  if (MODE === "off" || !/github\.io$/.test(location.hostname)) return;

  var lang = (navigator.language || "fr").slice(0, 2);
  var T = {
    fr: {
      maintenance: ["Maintenance en cours", "Vocab déménage sur un nouveau serveur. L'appli revient dans quelques heures à une nouvelle adresse : vocab.nuagepean.fr. Tes cartes et ta progression sont gardées ; il faudra seulement te reconnecter (identifiant + code) à la nouvelle adresse."],
      moved: ["Vocab a déménagé", "La nouvelle adresse est vocab.nuagepean.fr. Tes cartes et ta progression y sont ; reconnecte-toi avec ton identifiant et ton code. Si l'appli est installée sur ton téléphone, installe-la de nouveau depuis la nouvelle adresse."],
      go: "Aller sur vocab.nuagepean.fr"
    },
    ko: {
      maintenance: ["점검 중", "Vocab이 새 서버로 이사하고 있어요. 몇 시간 후 새 주소 vocab.nuagepean.fr 에서 다시 열립니다. 카드와 학습 기록은 그대로 있고, 새 주소에서 아이디와 비밀번호(PIN)로 다시 로그인하기만 하면 돼요."],
      moved: ["Vocab이 이사했어요", "새 주소는 vocab.nuagepean.fr 입니다. 카드와 학습 기록이 모두 있어요. 아이디와 비밀번호(PIN)로 다시 로그인하세요. 휴대폰에 앱을 설치했다면 새 주소에서 다시 설치해 주세요."],
      go: "vocab.nuagepean.fr 로 가기"
    },
    en: {
      maintenance: ["Maintenance in progress", "Vocab is moving to a new server. The app will be back in a few hours at a new address: vocab.nuagepean.fr. Your cards and progress are kept; you will just need to sign in again (username + PIN) at the new address."],
      moved: ["Vocab has moved", "The new address is vocab.nuagepean.fr. Your cards and progress are there; sign in again with your username and PIN. If the app is installed on your phone, install it again from the new address."],
      go: "Go to vocab.nuagepean.fr"
    }
  };
  var t = T[lang] || T.fr;
  var m = t[MODE] || t.maintenance;
  var btn = MODE === "moved" ? '<p><a href="' + NEW_URL + '" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#2f5bd3;color:#fff;text-decoration:none;font-weight:600">' + t.go + "</a></p>" : "";
  document.write(
    '<style>body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:#f4f6fb;color:#1c2333}' +
    "@media (prefers-color-scheme:dark){body{background:#12151c;color:#e6e9f0}}" +
    ".dm{max-width:520px;margin:12vh auto;padding:28px;text-align:center;line-height:1.5}" +
    ".dm .ban{background:#ffb020;color:#1c2333;font-weight:700;padding:10px;border-radius:10px;margin-bottom:22px}</style>" +
    '<div class="dm"><div class="ban">⚠ ' + m[0] + "</div><h1 style=\"font-size:1.6em\">Vocab</h1><p>" + m[1] + "</p>" + btn + "</div>" +
    '<plaintext style="display:none">'
  );
  if (MODE === "moved") setTimeout(function () { location.replace(NEW_URL); }, 4000);
})();
