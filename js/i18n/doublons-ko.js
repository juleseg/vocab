"use strict";

// === TEXTES : FAUX DOUBLONS DU DICTIONNAIRE (ÉTAPE 63), coréen ===
// Côté utilisateur (dcf.*, js/doublons.js) et administration (adc.*, js/screens/admin-doublons.js) ;
// + dict.act.conflict (historique d'un sens). Chargé après les fichiers principaux.
Object.assign(I18N.ko, {
  "dcf.tag": "사전에 다른 뜻으로 있음",
  "dcf.note": "이 단어는 사전에 이미 다른 뜻으로 있어요.",
  "dcf.propose": "제안하기",
  "dcf.proposeAgain": "제안 수정하기",
  "dcf.pending": "제안을 보냈어요. 관리자의 결정을 기다리는 중이에요.",
  "dcf.edHint": "📖 이 단어는 공용 사전에 이미 뜻이 여러 개 있어요. 카드는 내가 쓴 내용을 그대로 지키고, 나중에 제안할 수 있어요.",
  "dcf.added": "이 단어는 사전에 이미 다른 뜻으로 있어요. 카드는 내 내용을 그대로 지키고, 관리자가 결정할 거예요.",
  "dcf.addedN": "단어 {n}개가 사전에 이미 다른 뜻으로 있어요. 카드는 내 내용을 그대로 지키고, 관리자가 결정할 거예요.",
  "dcf.title": "제안하기",
  "dcf.intro": "「{w}」({lang})는 공용 사전에 이미 뜻이 여러 개 있어요. 어떻게 하면 좋을까요?",
  "dcf.introHint": "관리자가 결정해요. 그동안 카드는 그대로이고 사전도 바뀌지 않아요.",
  "dcf.optExisting": "뜻 {n} 그대로 두기",
  "dcf.optMine": "내 것으로 하기",
  "dcf.optBoth": "둘을 합치기",
  "dcf.comment": "코멘트 (선택)",
  "dcf.commentPh": "예: 두 뜻이 같은 의미예요",
  "dcf.commentHint": "글자만, 최대 200자. 관리자만 볼 수 있어요. 개인 정보는 쓰지 마세요.",
  "dcf.send": "보내기",
  "dcf.sent": "관리자에게 제안을 보냈어요.",
  "dcf.err.pick": "하나를 골라 주세요.",
  "dcf.err.long": "코멘트가 너무 길어요 (최대 {n}자).",
  "dcf.err.done": "관리자가 방금 이 경우를 결정했어요.",
  "dcf.err.gone": "이 경우는 더 이상 없어요.",
  "dcf.err.net": "지금은 보낼 수 없어요 (연결 확인). 나중에 다시 해 보세요."
});
