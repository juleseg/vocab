"use strict";

// === I18N : 서버가 받는 최소 버전 (88단계) — 한국어 (ko) ===
// « 업데이트 필요 » 화면 (js/version-minimale.js) 과 관리 → 알림 → 버전의 « 허용되는 최소 버전 » 카드
// (js/screens/admin-versionmin.js). connlocal-ko.js 다음에 불러옵니다.
Object.assign(I18N.ko, {
  "vm.title": "업데이트가 필요해요",
  "vm.text": "이 앱 버전({v})은 너무 오래됐어요. 서버는 버전 {n} 이상만 받아요.",
  "vm.textNoMin": "이 앱 버전({v})은 서버에서 쓰기에 너무 오래됐어요.",
  "vm.keep": "데이터는 이 기기에 그대로 있어요. 아무것도 지워지지 않고 로그인도 유지돼요. 지금까지 한 것은 업데이트 후에 전송돼요.",
  "vm.reload": "앱 다시 불러오기",
  "vm.still": "아직 버전 {v}이에요. 새 버전이 아직 준비되지 않았을 수 있어요. 몇 분 뒤에 다시 해 보세요.",
  "vm.back": "버전이 다시 허용됐어요. 동기화를 이어가요.",
  "vm.logoutSure": "확인: 로그아웃"
});
