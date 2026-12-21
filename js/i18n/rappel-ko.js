"use strict";

// === I18N : 알림 켜기 정기 안내 (ÉTAPE 74) — 한국어 (ko) ===
// 홈 화면 배너 (js/rappel-notifs.js)와 관리 → 알림 → '켜기 권유'의 '정기 안내' 카드 (js/screens/admin-rappel.js). 키 nrp.*
// (+ 활동 기록용 np.al.reminder_set). 별도 파일, simple-ko.js 뒤에 불러옵니다. 버튼은 38단계의 ni.enable, ni.later, ni.ok,
// '차단됨' 안내는 ni.denied.ios / android / desktop을 그대로 씁니다.

Object.assign(I18N.ko, {
  "nrp.def": "알림을 켜면 복습 알림을 받고 연속 기록을 지킬 수 있어요.",
  "nrp.denied": "이 기기에서 Vocab 알림이 차단되어 있어요. 다시 켜려면:"
});
