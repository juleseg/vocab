"use strict";

// === I18N : LIEN D'AJOUT D'AMI (ÉTAPE 97) — CORÉEN (ko) ===
// Carte « Mon lien d'ajout » (écran Amis, À propos), QR code, ajouts en attente (js/ami-lien.js, clés al.*).
Object.assign(I18N.ko, {
  "aml.title": "친구 추가 링크",
  "aml.help": "이 링크를 열거나 QR 코드를 스캔한 사람은 바로 친구가 돼요. 인터넷이 없어도 돼요.",
  "aml.share": "공유",
  "aml.copy": "링크 복사",
  "aml.copied": "링크를 복사했어요",
  "aml.qr": "QR 코드",
  "aml.qrTitle": "스캔해서 친구 추가",
  "aml.qrAlt": "{id}님의 친구 추가 링크 QR 코드",
  "aml.qrHelp": "상대방이 휴대폰 카메라로 이 코드를 비추면 돼요. 두 사람 모두 인터넷이 없어도 돼요. 다음에 연결될 때 친구로 추가돼요.",
  "aml.close": "닫기",
  "aml.shareText": "Vocab에서 저를 친구로 추가하세요 ({id}):",
  "aml.notReg": "이 링크는 이미 쓸 수 있어요. 다음에 연결될 때 온라인에 저장돼요.",
  "aml.resetPending": "새 링크예요. 예전 링크는 다음에 연결될 때 더 이상 쓸 수 없게 돼요.",
  "aml.reset": "링크 바꾸기",
  "aml.resetAsk": "새 링크와 새 QR 코드가 만들어져요. 예전 링크로는 더 이상 바로 친구가 될 수 없어요 (일반 친구 요청만 보내져요). 지금 친구들은 그대로예요.",
  "aml.resetDone": "새 링크를 만들었어요",
  "aml.resetOff": "새 링크를 만들었어요. 예전 링크는 다음에 연결될 때 막혀요.",
  "aml.pendOff": "연결 대기 중: 인터넷이 연결되면 바로 추가돼요",
  "aml.pendSending": "추가하는 중…",
  "aml.pendCancel": "이 추가 취소",
  "aml.opened": "{id}님의 링크를 열었어요. 추가하는 중…",
  "aml.openedOff": "{id}님의 링크를 저장했어요. 인터넷이 연결되면 바로 추가돼요.",
  "aml.res.accepted": "이제 {id}님과 친구예요 🎉",
  "aml.res.already": "이미 {id}님과 친구예요.",
  "aml.res.waiting": "{id}님에게 요청을 보냈어요. {id}님이 접속하면 자동으로 수락돼요.",
  "aml.res.sent": "이 링크는 바뀌었어요. {id}님에게 일반 친구 요청을 보냈어요.",
  "aml.autoAccepted": "내 링크로 추가된 친구: {ids}",
  "aml.missing": "친구 추가 링크에는 97단계 SQL 스크립트가 필요해요.",
  "aml.inst": "친구 링크를 열었어요. 앱에서 기다리고 있어요. 아이콘으로 Vocab을 열면 자동으로 추가돼요."
});
