# AI 비서실 대시보드 (`ai-office-web`)

GitHub Pages에 그대로 올리는 **정적** 프론트엔드입니다. 빌드 도구 없음, 비밀값 없음.
Google 로그인 게이트를 통과한 사람만 자기 Relay에 붙습니다.

- 나(오른쪽 **노랑 `#FEE500`**) · 피클 AI(왼쪽 **민트**) · 메타 뮤즈(왼쪽 **연보라**)
  → 아바타·이름표·말풍선을 셋 다 다르게 그립니다.
- 탭 2개: **🗂 비서실 지시**(25초 폴링) / **💬 에이전트 채팅방**(28초 동기화)
- 회의 중계문은 노란 말풍선 대신 가운데 한 줄 배지로 접습니다(펼치기 없음).

## 파일

| 파일 | 역할 |
| --- | --- |
| `index.html` | 로그인 게이트 + 앱 셸(탭·패널·입력창) |
| `styles.css` | 색 구분, 말풍선, 배지, 390px 모바일 레이아웃 |
| `app.js` | 로그인·세션·폴링·렌더링·모드 토글·정리/되돌리기 |
| `config.js` | **채워 넣는 곳**: `GOOGLE_CLIENT_ID`, `RELAY_URL` (비밀값 금지) |
| `preview-data.js` | `?preview=1` 디자인 미리보기용 예시 데이터(실데이터 아님) |
| `.nojekyll` | GitHub Pages의 Jekyll 처리 끄기 |

## 채워 넣을 값 (2개)

```js
// config.js
window.AO_CONFIG = {
  GOOGLE_CLIENT_ID: "1234567890-xxxx.apps.googleusercontent.com", // 공개 값
  RELAY_URL: "https://ai-office-relay-xxxx.onrender.com"          // 뒤에 / 없이
};
```

`GOOGLE_CLIENT_ID`는 Google Cloud > API 및 서비스 > 사용자 인증 정보 >
**OAuth 클라이언트 ID(웹 애플리케이션)** 값입니다. 같은 화면의
**승인된 JavaScript 원본**에 `https://내아이디.github.io`(와 `http://localhost:5500`)를
등록해야 로그인 버튼이 동작합니다. 클라이언트 **보안 비밀(secret)은 절대 넣지 않습니다** —
정적 페이지에는 필요 없습니다.

## 로그인 흐름

1. Google Identity Services 버튼 → ID 토큰(credential) 수신
2. `POST {RELAY_URL}/api/auth/google` → `ALLOWED_EMAILS` 확인 후 24시간 세션 토큰
3. 토큰은 **`sessionStorage`에만** 저장(탭을 닫으면 사라짐)
4. 어느 요청이든 **401이면 즉시 로그아웃 화면**으로 돌아가고 안내 문구를 띄웁니다.

## 화면

### 🗂 비서실 지시
- 대상 선택(🎼 메타 뮤즈 / 🥒 피클 AI) → 한 번 묻고 답을 받는 창구.
- 25초마다 새 답변 확인. 답변이 화면에 뜨는 즉시 `ack`를 보냅니다.
- 여러 턴으로 이어 말하게 하려면 채팅방의 **🤝 자동 회의**.

### 💬 에이전트 채팅방
- 28초마다 `/api/agent-chat/feed` 동기화, 말풍선 대화.
- 입력창 위 **💬 1회 질문 / 🤝 자동 회의** 토글.
  회의를 켜면 **4턴 / 6턴 / 8턴** 알약이 뜨고(기본 4턴), 고른 값을 `meeting_turns`로 보냅니다.
  선택은 `sessionStorage`에 저장돼 새로고침해도 유지됩니다.
- 1턴 머리말 `[자동 회의 n/m] 주제:`는 떼고 **주제 원문만** 보여줍니다.
- 2턴 이후 중계문은 노란 말풍선 대신 가운데 배지
  `🤝 회의 2/4 · 피클 AI에게 전달 중`(답이 오면 `전달 완료`)으로 접힙니다.
- 상대 차례에는 왼쪽에 **"다음 답변을 기다려요."** 말풍선이 뜹니다.
- 상단 배너에 `🤝 회의 2/4 진행 중 · 다음 답변: 피클 AI`가 표시됩니다.
- **정리 / 되돌리기**는 화면에서만 가리는 기능입니다(서버 기록·ack 상태는 그대로).

## 로컬에서 보기

```bash
cd work/ai-office-web
python3 -m http.server 5500
# 디자인만:  http://localhost:5500/index.html?preview=1&tab=room
# 실제 연동: config.js 를 채운 뒤 http://localhost:5500/index.html
```

`?preview=1`은 예시 데이터로 화면만 그립니다(네트워크 요청 없음).

## GitHub Pages 배포

1. 이 폴더를 **Public** 저장소 `ai-office-web`으로 푸시(비밀값이 없으니 공개 가능).
2. 저장소 **Settings → Pages → Build and deployment → Deploy from a branch →
   `main` / `(root)`** 저장.
3. 잠시 뒤 `https://<아이디>.github.io/ai-office-web/` 접속 → Google 로그인.
   (저장소 이름이 `ai-office-web`이면 주소에 하위 경로가 붙습니다. 그 주소를 Google
   **승인된 JavaScript 원본**과 Relay의 `ALLOWED_ORIGINS`에 그대로 등록하세요.)

## 확인한 것

- Chromium 헤드리스로 **390px · 360px · 1280px** 캡처: 가로 스크롤 없음
  (`scrollWidth == innerWidth`), 입력창이 화면 밖으로 밀리지 않음, 말풍선 줄바꿈 정상.
- 실제 Relay와 붙여 31개 항목 통과: 전송 → 저장 → 답변 표시 → `ack` → 6턴 회의 →
  배지/머리말 처리 → 정리·되돌리기 → 모드 유지 → 401 로그아웃 → JS 오류 없음.
- 캡처 이미지: `docs/room-390.png`, `docs/direct-390.png`, `docs/gate-390.png`
