# 클립보드 건네기

아이패드와 윈도우 PC 사이에서 **복사한 글·사진·파일을 바로** 건네주는 앱이에요. 카톡으로 나에게 보내던 일을 대신해요.

- PC에서 복사하고 **`Alt+Shift+C`** → 아이패드에 크게 떠요
- 아이패드에서 붙여넣으면 → **PC 클립보드에 이미 들어가 있어요** (`Ctrl+V`)
- 사진·파일·폴더(zip)·큰 파일(조각 전송)까지
- **QR 한 번**으로 아이패드 연결
- claude.ai에서 쓰거나, **내 PC에 직접 설치**(로컬 와이파이 안에서만 주고받기)

![PC → 아이패드](docs/media/pc-to-ipad.gif)

---

## 동작 영상

기능 이름을 누르면 그 기능 설명으로 가요. 각 설명 아래 **▶ 동작 영상**을 누르면 움짤이 펼쳐져요.
앱 안에서도 **사용법 → 동작 영상 모음**에서 같은 영상을 골라 볼 수 있어요.

| 기능 | 영상에서 보이는 것 | 길이 |
|---|---|---|
| [QR로 연결](#v-qr-pair) | PC 화면의 QR을 아이패드로 찍어 연결 | 10초 |
| [PC → 아이패드](#v-pc-to-ipad) | 복사하고 Alt+Shift+C → 아이패드에 크게 | 11초 |
| [아이패드 → PC](#v-ipad-to-pc) | 아이패드에서 붙여넣기 → PC 클립보드에 바로 | 10초 |
| [사진 · 파일](#v-files) | 사진·여러 파일·큰 파일 보내고 받기 | 21초 |

---

## 두 가지 방식

| | claude.ai 판 | 로컬 설치판 (이 저장소) |
|---|---|---|
| 연결 | 같은 claude.ai 계정이면 어디서든 | 같은 와이파이 안에서만 |
| 데이터 | claude.ai 계정 저장공간 | **이 PC의 `~/.clip-handoff`** 에만 |
| PC 기능 | Claude 데스크톱 앱에서 **앱으로 설치** | `windows-setup.bat` 실행 |
| 아이패드 | 사파리에서 링크 (홈 화면에 추가) | PC 화면의 **QR**을 찍기 |

---

## 로컬 설치판 시작하기 (윈도우)

1. [Node.js](https://nodejs.org) 18 이상을 설치해요
2. 이 저장소를 받아 풀어요 (`Code → Download ZIP` 또는 `git clone`)
3. **`windows-setup.bat`** 을 두 번 눌러요
   - 로그인할 때 저절로 켜지고, PC용 창이 열려요 (작게 줄여 둬도 돼요)
   - 처음 켤 때 **Windows 보안 경고**가 뜨면 **개인 네트워크**에 체크하고 **허용**해 주세요. 아이패드가 이 PC에 붙으려면 필요해요
4. PC 창의 **아이패드 연결**을 누르고, 뜬 QR을 아이패드 **카메라**로 찍어요
5. 사파리에서 열리면 끝. 공유 → **홈 화면에 추가**를 해 두면 다음부터 앱처럼 열려요

설치 없이 한 번만 켜 보려면 `start.bat` (맥·리눅스는 `node server.js`).

```bash
git clone https://github.com/jhsoo0211/clip-handoff.git
cd clip-handoff
node server.js              # PC 창이 열려요 (http://127.0.0.1:4180)
node server.js --no-open    # 서버만
node server.js --port 4190
```

지우려면 `powershell -ExecutionPolicy Bypass -File windows\uninstall.ps1`. 기록은 `%USERPROFILE%\.clip-handoff` 에 남아 있으니 필요 없으면 지우세요.

---

## 기능

### QR로 아이패드 연결
PC 화면 위쪽 **아이패드 연결** → QR. 아이패드가 붙으면 연결 창이 저절로 닫혀요.
로컬 설치판의 QR은 **10분** 동안 쓸 수 있고, 한 번 붙은 기기는 다시 찍지 않아도 돼요. 붙지 않은 기기는 아무것도 볼 수 없어요.

<a id="v-qr-pair"></a>
<details>
<summary><b>▶ 동작 영상: QR로 연결</b> (10초)</summary>

<img src="docs/media/qr-pair.gif" alt="QR 연결" width="760">

</details>

### PC → 아이패드
PC에서 복사하고 `Alt+Shift+C`(설정에서 바꿀 수 있어요). 글·서식 있는 글·사진·탐색기에서 복사한 파일·폴더까지 보내요.
아이패드에는 받은 것이 크게 뜨고, **복사**를 한 번 누르면 아이패드 클립보드에 들어가요.

<a id="v-pc-to-ipad"></a>
<details>
<summary><b>▶ 동작 영상: PC → 아이패드</b> (11초)</summary>

<img src="docs/media/pc-to-ipad.gif" alt="PC에서 아이패드로" width="760">

</details>

### 아이패드 → PC
아이패드에서 **클립보드 보내기**를 누르고 iOS의 **붙여넣기**를 누르거나, 붙여넣기 칸에 붙여넣어요.
PC는 받는 즉시 **클립보드에 넣고 알림**을 띄워요. 바로 `Ctrl+V` 하면 돼요. 파일은 `다운로드\건네받은 파일` 에 저장되고 탐색기에 붙여넣을 수도 있어요.

<a id="v-ipad-to-pc"></a>
<details>
<summary><b>▶ 동작 영상: 아이패드 → PC</b> (10초)</summary>

<img src="docs/media/ipad-to-pc.gif" alt="아이패드에서 PC로" width="760">

</details>

### 사진 · 파일 · 큰 파일
- 사진은 원본 또는 2560/1600px로 줄여서
- 파일은 14MB 조각으로 나눠 보내요. 한 번에 500MB(설정에서 최대 2GB)
- 20MB 넘는 파일은 받은 기기가 꺼내면 저장공간에서 지워요
- 여러 파일은 하나씩 또는 zip으로 저장

<a id="v-files"></a>
<details>
<summary><b>▶ 동작 영상: 사진 · 파일</b> (21초)</summary>

<img src="docs/media/files.gif" alt="파일" width="760">

</details>

### 기록 · 설정
- 최근 30개·7일(바꿀 수 있어요), **고정**한 것은 지우지 않아요, 검색
- **기록 없이 보내기**: 받은 기기가 꺼내면 바로 지워져요
- 보낸 직후 **되돌리기**, 받는 기기 고르기
- 복사하면 자동으로 보내기(기본 꺼짐, 비밀번호 관리자가 숨긴 내용은 보내지 않아요)

### 사용법 · 따라 해보기 · 동작 영상
오른쪽 위 **사용법**: 실제 화면 스크린샷 설명서 + 화면 위에서 한 단계씩 따라 해보기.
기능마다 **동작 영상 보기** 버튼이 있고, **동작 영상 모음**에서 골라 크게 볼 수 있어요.

---

## 어떻게 만들었나요

- 앱 자체(`index.html` + `app.js`)는 claude.ai 판과 **똑같은 코드**예요.
- 로컬 설치판은 `local/claude-local.js`가 claude.ai의 저장소·파일·실시간·PC 기능 자리를 이 PC의 `server.js`로 바꿔 줘요.
- `server.js`는 Node 표준 모듈만 써요 (설치할 패키지 없음).
  - 기록: JSON 파일, 파일 조각: `~/.clip-handoff/blobs`
  - 실시간: Server-Sent Events
  - PC 기능(클립보드 읽기/쓰기, 단축키, 파일 저장): **이 PC에서 연 창만** 쓸 수 있어요(127.0.0.1 + 비밀 토큰). 윈도우 클립보드는 PowerShell로 다뤄요
  - 아이패드는 QR 연결 때 받은 기기 토큰(쿠키)이 있어야 들어올 수 있어요
  - 브라우저에 열린 다른 사이트가 이 서버로 몰래 글을 넣거나 지우는 요청(CSRF)은 막아요 (같은 주소에서 온 요청만 받아요)

```
index.html, app.js     앱 (claude.ai 판과 같음)
local/claude-local.js  로컬 연결 층
server.js              로컬 서버 (와이파이 안 기기끼리)
windows/               자동 실행·시작 메뉴·단축키 (PowerShell)
lib/, guide/           JSZip, 설명서 스크린샷 · 동작 영상(mp4)
docs/media/            README 움짤
```

## 알아 둘 점

- 로컬 설치판은 주소가 `http`라서 아이패드 브라우저가 클립보드를 직접 읽지 못해요. 아이패드에서는 **붙여넣기 칸에 길게 눌러 붙여넣기**, 받은 사진은 **길게 눌러 복사**하거나 저장해요. 글 복사는 그대로 돼요.
- 아이패드는 설치형 앱이 없어서 사파리(홈 화면에 추가)로 써요.
- PC 기능(PowerShell 클립보드·단축키)은 윈도우 10/11 기준이에요. 올릴 때마다 GitHub의 윈도우 서버에서 설치 → 클립보드 글·서식·사진·파일 넣고 읽기 → 단축키 → 로컬 서버 → 제거를 자동으로 해 봐요(**Actions → 윈도우 검사**). 맥·리눅스 PC에서는 브라우저 기능만 써요.
- 마우스 포인터 넘기기는 들어 있지 않아요.

## 사용한 것들

- [JSZip](https://github.com/Stuk/jszip) (`lib/jszip.min.js`) — MIT 또는 GPLv3 중 선택 (여기서는 MIT)
- 나머지(QR 코드 생성 포함)는 이 저장소에서 직접 작성했어요.
