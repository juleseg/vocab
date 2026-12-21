"use strict";

// ====================================================================================================
// js/i18n/dico-ko.js — I18N : 한국어 (ko), langues, dictionnaire et blocs courts (5e morceau de l'ancien ko.js, étape 65)
// Profil de langues (étape 35), dictionnaire commun (36), langues étudiées d'une liste (37), invitation à activer
// les notifications (38), À propos (39), noms des réponses ans.* (56), fréquence de passage de Claude (59).
// ====================================================================================================

// --- Étape 35 : profil de langues souple ---
Object.assign(I18N.ko, {
  "auth.targetHint": "배우고 있는 언어예요. 설정에서 다른 언어를 추가할 수 있어요.",
  "prof.title": "언어", "prof.help": "앱 언어: {ui}. 학습 언어마다 도움 언어를 하나 고를 수 있어요(선택). 카드에는 학습 언어가 크게, 그다음 앱 언어, 도움 언어 순서로 보여요.",
  "prof.none": "없음", "prof.support": "도움 언어(선택)", "prof.supportHint": "앱 언어 아래에 번역이 하나 더 보여요 (예: 한국어를 배울 때 영어).",
  "prof.otherLangs": "다른 언어 (프로필에 추가됨)", "prof.shown": "표시되는 언어", "prof.shownHint": "학습 언어, 앱 언어, 그리고 프로필의 도움 언어.",
  "prof.likeProfile": "프로필과 같게 ({lang})", "prof.listSupportHint": "이 목록에서만 프로필의 도움 언어를 바꿉니다.",
  "prof.noSupportWarn": "번역이 표시되지 않습니다: 학습 언어가 앱 언어와 같아요. 도움 언어를 고르세요.",
  "prof.default": "기본", "prof.remove": "빼기", "prof.add": "학습 언어 추가",
  "prof.added": "{lang}을(를) 학습 언어에 추가했어요", "prof.allAdded": "모든 언어가 이미 프로필에 있어요",
  "prof.removeTitle": "빼기: {lang}", "prof.removeText": "목록은 삭제되지 않아요 (이 언어의 목록 {n}개). 언어는 그대로, 도움 언어 없이 남습니다.",
  "card.exampleTr": "예문 번역 ({lang})",
  "bulk.kind.posOf": "품사 ({lang})", "bulk.kind.exOf": "예문 ({lang})", "bulk.kind.exTrOf": "예문 번역 {lang} → {to}",
  "bulk.format": "기본 열: 앱 언어;도움 언어;학습 언어;예문;태그;품사 — 태그는 쉼표로 구분, 빈 열 가능. 머리글 줄(언어 코드나 이름, pos_<코드>, ex_<코드>, ex_<코드>_<코드2>, tags)이 있으면 열이 자동으로 연결됩니다.",
  "upd.cat.example": "예문 또는 예문 번역 없음", "fx.f.example": "예문과 번역 (어휘)",
  "save.migratedV5": "데이터를 업데이트했어요 (버전 5: 언어 프로필, 언어별 예문). 바로 전에 백업을 내보냈어요."
});

// --- Étape 36 : dictionnaire commun (공용 사전) ---
Object.assign(I18N.ko, {
  "card.autoField": "자동으로 채워짐 (공용 사전 또는 Claude): 확인이 필요해요",
  "dict.chooseTitle": "어떤 뜻인가요?",
  "dict.chooseText": "「{w}」({lang})는 공용 사전에 뜻이 여러 개 있어요. 이 카드에 맞는 뜻을 고르세요.",
  "dict.newSense": "새 뜻",
  "dict.newSenseAll": "다음 {n}개 단어 모두 새 뜻으로",
  "dict.filled": "공용 사전에서 {n}칸을 채웠어요",
  "dict.migTitle": "공용 사전",
  "dict.migProgress": "카드를 공용 사전에 연결하는 중: {i} / {n}",
  "dict.pause": "일시 정지",
  "dict.migDone": "카드 {n}개를 공용 사전에 연결했어요",
  "dict.migPaused": "공용 사전 연결이 일시 정지됨: 남은 카드 {n}개.",
  "dict.resume": "다시 시작",
  "dict.later": "나중에",
  "dict.limit": "오늘 공용 사전 사용 한도에 도달했어요. 나머지는 내일 이어서 해요.",
  "dict.edLinked": "📖 공용 사전에 연결됨. 여기서 칸을 고치면 내 카드에 바로 적용되고, 제안으로 보내져요.",
  "dict.edFound": "📖 공용 사전에서 찾았어요: 빈칸을 채웠어요 (확인하세요).",
  "dict.edNone": "📖 아직 공용 사전에 없어요: 새 뜻이 만들어져요.",
  "dict.edMany": "📖 공용 사전에 뜻이 여러 개 있어요. 어떤 뜻인가요?",
  "dict.edSearching": "📖 공용 사전에서 찾는 중…",
  "dict.edChange": "다른 뜻 고르기"
});

// Étape 37 : langues étudiées d'une liste, progression par langue
Object.assign(I18N.ko, {
  "save.migratedV6": "데이터를 업데이트했어요 (버전 6: 목록별 학습 언어, 언어별 진도). 바로 전에 백업을 내보냈어요.",
  "study.add": "목록에 학습 언어 추가",
  "study.title": "학습 언어 — {name}",
  "study.intro": "한 목록에 학습 언어를 여러 개 둘 수 있어요. 카드는 같고, 진도는 언어마다 따로예요.",
  "study.folderNote": "폴더의 모든 목록({n}개)에 적용돼요.",
  "study.current": "학습 언어",
  "study.main": "기본",
  "study.mainHint": "목록의 기본 언어예요 (« 언어 »에서 바꿀 수 있어요).",
  "study.listsN": "목록 {n}개",
  "study.langDue": "복습 {n}",
  "study.langGaps": "채울 것 {n}",
  "study.langDueShort": "{l} {n}",
  "study.pick": "추가할 언어",
  "study.fromProfile": "내 학습 언어",
  "study.otherLangs": "다른 언어 (내 프로필에 추가)",
  "study.zeroHint": "새 언어의 진도는 0부터 시작해요. 다른 언어는 그대로예요.",
  "study.addBtn": "추가",
  "study.already": "{lang}은(는) 이미 이 목록의 학습 언어예요.",
  "study.addedN": "{lang} 추가 (목록 {n}개).",
  "study.filling": "공용 사전에서 찾는 중…",
  "study.bilanBtn": "현황",
  "study.bilanTitle": "{lang} — {name}",
  "study.bilanFilled": "공용 사전에서 {n}칸을 바로 채웠어요.",
  "study.bilanComplete": "{lang}로 다 채워진 카드",
  "study.bilanToFill": "채울 카드",
  "study.bilanWords": "단어 없음",
  "study.bilanPos": "품사 없음",
  "study.bilanEx": "예문(또는 번역) 없음",
  "study.zero": "{lang} 진도는 0부터 시작해요. 다른 언어는 그대로예요.",
  "study.genHint": "활용, 빈칸, 틀린 곳 찾기, 규칙 카드는 자기 언어가 있어요. {lang}로 새로 만들 수 있어요.",
  "study.genHintHas": "활용·빈칸·틀린 곳 찾기·규칙 카드 {n}장은 원래 언어 그대로예요. {lang}로 새로 만들 수 있어요.",
  "study.genBtn": "{lang} 카드 만들기",
  "study.completeBtn": "Claude로 채우기",
  "study.howHint": "{lang}로 채울 카드 {n}장 (단어, 품사, 예문). 모두 « 확인 대기 »로 가고, 받아들인 값은 공용 사전에도 들어가요.",
  "study.how.queue": "Claude에게 요청",
  "study.how.paste": "복사-붙여넣기",
  "study.how.file": "Claude용 파일",
  "study.nothing": "{lang}는 이미 다 채워져 있어요.",
  "study.remove": "빼기",
  "study.removeTitle": "{lang}을(를) 뺄까요?",
  "study.removeText": "이 목록에서 {lang}를 더 이상 학습 언어로 쓰지 않아요. {lang} 진도는 (숨겨진 채로) 남아 있어서 다시 추가하면 돌아와요. 단어는 지워지지 않아요.",
  "study.removed": "{lang}을(를) 뺐어요.",
  "study.readOnly": "읽기 전용 공유 목록: 언어는 나에게만 추가되지만 빈칸은 채울 수 없어요. 이 언어로 이미 채워진 카드만 복습해요.",
  "study.sharedNote": "공유 목록: 언어는 나에게만 추가돼요 (내 언어, 내 진도). 추가한 단어는 공유 카드에 저장되고, 이 언어를 공부하지 않는 멤버에게는 보이지 않아요.",
  "study.reviewLangs": "언어",
  "study.reviewLangsHint": "선택 안 함 = 전부. 카드마다 한 언어로만 나와요.",
  "study.dirFor": "방향 — {lang}",
  "study.updCat": "학습 언어: {lang}",
  "study.updCatHint": "이 언어의 단어, 품사, 예문",
  "study.exField": "예문 ({lang})",
  "study.exTrField": "예문 {lang} → {to}",
  "study.genLang": "카드 언어",
  "study.byLang": "학습 언어별",
  "study.statLine": "카드 {n} · 복습 {d} · 정답률 {r}",
  "study.statDays": "7일: 복습 {r}번, {p}% 정답 · {s}일 연속"
});

// --- Étape 38 : invitation à activer les notifications ---
Object.assign(I18N.ko, {
  "ni.title": "알림 켜기",
  "ni.text": "오늘의 목표, 연속 기록이 위험할 때, 친구 소식을 알림으로 받아 보세요.",
  "ni.hint": "설정 → 알림에서 언제든지 끌 수 있어요.",
  "ni.enable": "켜기",
  "ni.later": "나중에",
  "ni.ok": "확인",
  "ni.ios.title": "먼저 앱을 설치하세요",
  "ni.ios.text": "iPhone과 iPad에서는 홈 화면에 설치한 앱에서만 알림을 받을 수 있어요 (iOS 16.4 이상).",
  "ni.ios.s1": "Safari에서 공유 버튼(화살표가 있는 네모)을 누르세요.",
  "ni.ios.s2": "'홈 화면에 추가'를 고른 뒤 '추가'를 누르세요.",
  "ni.ios.s3": "홈 화면에서 Vocab을 열면 알림 켜기 안내가 나타나요.",
  "ni.denied.title": "알림이 차단되어 있어요",
  "ni.denied.text": "브라우저에서 이 사이트의 알림이 거부되었어요. 앱이 다시 물어볼 수 없으니 설정에서 직접 허용해야 해요.",
  "ni.denied.ios": "iPhone / iPad: 설정 → 알림 → Vocab → 알림 허용.",
  "ni.denied.android": "Android (Chrome): ⋮ → 설정 → 사이트 설정 → 알림에서 vocab.nuagepean.fr를 허용하세요 (또는 Vocab 아이콘을 길게 눌러 앱 정보 → 알림).",
  "ni.denied.desktop": "컴퓨터: 주소 왼쪽의 아이콘을 클릭 → 알림 → 허용.",
  "ni.denied.after": "그다음 앱을 다시 열고 설정 → 알림 → 켜기를 누르세요.",
  "ni.al.help": "다시 켜는 방법 안내"
});

// === 39단계: 앱 정보, 앱 공유, 새로운 기능 ===
Object.assign(I18N.ko, {
  "about.title": "앱 정보",
  "about.open": "앱 정보 보기",
  "about.version": "버전 {v}",
  "about.desc": "언어 복습 앱: 단어, 동사 활용, 문법.",
  "about.tutorial": "사용법 다시 보기",
  "about.shareTitle": "앱 공유하기",
  "about.shareHelp": "앱을 다른 사람에게 보내거나 QR 코드를 보여 주세요.",
  "about.share": "공유",
  "about.copy": "링크 복사",
  "about.shareText": "Vocab이라는 무료 앱으로 언어를 공부하고 있어요. 한번 써 보세요:",
  "about.copied": "링크를 복사했어요",
  "about.copyFail": "복사할 수 없어요. 주소: {url}",
  "about.qrAlt": "앱 주소 QR 코드",
  "about.qrHelp": "휴대폰 카메라로 스캔하세요.",
  "about.news": "새로운 기능",
  "wn.title": "새로운 기능 (버전 {v})",
  "wn.all": "모두 보기",
  "wn.ok": "확인"
});

// === ÉTAPE 56 : NOMS DES RÉPONSES ===
// Boutons de réponse (tous les modes, swipe, fin de session) : ans.known / ans.review / ans.unknown.
// Les catégories gardent les clés cat.known / cat.review / cat.unknown (Acquis / En cours / À apprendre).
Object.assign(I18N.ko, {
  "ans.known": "알아요",
  "ans.review": "애매해요",
  "ans.unknown": "몰라요"
});

// === 59단계: CLAUDE 확인 주기 ===
Object.assign(I18N.ko, {
  "queue.cad.h1": "Claude는 약 1시간마다 확인합니다. 요청은 다음 확인 때 처리돼요. 바로 처리되지 않아도 정상이에요.",
  "queue.cad.h": "Claude는 약 {n}시간마다 확인합니다. 요청은 다음 확인 때 처리돼요. 바로 처리되지 않아도 정상이에요.",
  "queue.cad.m1": "Claude는 약 1분마다 확인합니다. 요청은 다음 확인 때 처리돼요. 바로 처리되지 않아도 정상이에요.",
  "queue.cad.m": "Claude는 약 {n}분마다 확인합니다. 요청은 다음 확인 때 처리돼요. 바로 처리되지 않아도 정상이에요.",
  "queue.cad.none": "Claude는 일정한 간격으로 확인합니다. 요청은 다음 확인 때 처리돼요. 바로 처리되지 않아도 정상이에요."
});
