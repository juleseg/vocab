"use strict";

// ====================================================================================================
// js/i18n/notifs-ko.js — I18N : 한국어 (ko), notifications (4e morceau de l'ancien ko.js, étape 65)
// Notifications push (étape 32), notifications programmées et automatiques (34).
// ====================================================================================================

// Étape 32 : notifications push (Réglages → Notifications, bandeau, Administration → Notifications, fiche du compte).

Object.assign(I18N.ko, {
  "np.title": "알림", "np.thisDevice": "이 기기", "np.dev.on": "켜짐 ✅", "np.dev.off": "꺼짐", "np.dev.blocked": "브라우저에서 차단됨",
  "np.devices": "이 계정의 알림 기기: {n}",
  "np.enable": "알림 켜기", "np.disable": "이 기기에서 끄기", "np.busy": "잠시만요…",
  "np.askHint": "그다음 브라우저가 허용 여부를 묻습니다.",
  "np.enabled": "알림이 켜졌습니다", "np.disabled": "이 기기에서 알림이 꺼졌습니다", "np.saved": "저장됨", "np.retry": "다시 시도",
  "np.needOnline": "알림은 온라인 계정으로 웹사이트(vocab.nuagepean.fr)나 설치한 앱에서만 사용할 수 있습니다.",
  "np.missing": "알림은 아직 사용할 수 없습니다.",
  "np.missingAdmin": "알림을 켜려면 SQL 스크립트 supabase-etape32.sql을 실행하세요.",
  "np.ios": "iPhone과 iPad에서는 먼저 앱을 설치하세요. Safari에서 공유를 누른 뒤 ‘홈 화면에 추가’를 누르세요. 그다음 홈 화면에서 Vocab을 열고 여기로 돌아오세요 (iOS 16.4 이상).",
  "np.iosOld": "이 iPhone/iPad는 웹 앱 알림을 받을 수 없습니다. iOS 16.4 이상으로 업데이트하세요.",
  "np.unsupported": "이 브라우저는 알림을 지원하지 않습니다. 최신 Chrome, Edge, Firefox, Safari를 사용해 보세요.",
  "np.nosw": "알림은 웹사이트(vocab.nuagepean.fr)나 설치한 앱에서만 사용할 수 있고, 이 미리 보기에서는 안 됩니다.",
  "np.denied": "이 사이트의 알림이 차단되어 있습니다. 브라우저 설정(주소 왼쪽 아이콘 또는 설정 → 알림)에서 허용한 뒤 여기로 돌아오세요.",
  "np.noKey": "서버에서 알림이 아직 준비되지 않았습니다.",
  "np.noKeyAdmin": "VAPID 공개 키가 없습니다. 안내서를 따르세요 (send-push 함수의 비밀값, 그다음 첫 전송 또는 admin_push_set_public_key).",
  "np.err.net": "연결이 없습니다. 나중에 다시 시도하세요.", "np.err.other": "오류. 나중에 다시 시도하세요.",
  "np.err.notAllowed": "허용되지 않았습니다. ‘알림 켜기’를 다시 누르세요.",
  "np.err.subscribe": "이 기기에서 알림을 켤 수 없습니다.", "np.err.save": "설정이 저장되지 않았습니다. 다시 시도하세요.",
  "np.cats": "알림 종류", "np.catsHint": "모든 기기에 적용됩니다.",
  "np.cat.reminders": "알림(복습)", "np.cat.streak": "연속 기록", "np.cat.friends": "친구", "np.cat.announcements": "공지",
  "np.nuHint": "받을 알림은 nuagepean에서 모든 앱을 한곳에서 정해요: 앱 알림, 이메일, 또는 받지 않기.", "np.nuLink": "알림 설정하기", "np.nuOff": "Vocab에서 꺼 둔 알림이에요. 다시 켜기 전까지는 이메일도 오지 않아요:", "np.nuOn": "다시 켜기",
  "np.quiet": "방해 금지 시간", "np.quietOn": "밤에는 알림 없음", "np.quietFrom": "시작", "np.quietTo": "끝",
  "np.quietHint": "이 기기의 시간 기준입니다. 이 시간에 예정된 알림은 끝나는 시간에 도착합니다.",
  "np.offer.title": "연속 기록을 지키세요", "np.offer.text": "알림을 켜면 짧은 알림을 받을 수 있어요. 종류와 방해 금지 시간은 설정에서 고를 수 있어요.",
  "np.offer.later": "나중에",
  "np.step33": "33단계: 예약 및 자동 전송 (아직 사용할 수 없음).",
  "np.testNone": "내 계정에 알림 기기가 없습니다. 먼저 이 기기의 설정 → 알림에서 알림을 켜세요.",
  "np.testDeferred": "방해 금지 시간 때문에 미뤄졌습니다."
});

// 34단계: 예약 알림과 자동 알림, 전송 실패의 실제 이유.

