"use strict";

// === I18N : CLAUDE PROPOSE UNE CORRECTION POUR CHAQUE SIGNALEMENT (ÉTAPE 85) — 한국어 (ko) ===
// Clés sgc.* (propriétaire d'une carte personnelle, js/signalements-claude.js ; sgc.meta et queue.kind.report : type de
// demande « report » de la file d'attente), asg.ai.* (propositions et « Appliquer » de l'écran Signalements, interrupteur
// de Administration → Demandes à Claude : js/screens/admin-signalements.js). Fichier à part, chargé après signal-ko.js.
Object.assign(I18N.ko, {
  "sgc.reason": "신고 후 Claude가 제안한 수정",
  "sgc.got1": "신고한 카드에 Claude가 수정을 제안했어요",
  "sgc.gotN": "신고한 카드에 Claude가 수정 {n}개를 제안했어요",
  "sgc.meta": "신고 {n}건",
  "queue.kind.report": "신고"
});
