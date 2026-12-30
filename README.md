# 별빛 원정대

가족이 한자리에 모여 의논하며 즐기는 판타지 협동 카드게임입니다. 혼자 또는 3~5명, 한 판 20분 이내를 목표로 합니다.

**하러 가기: https://bibongai26-cyber.github.io/starlight/**

## 여러 기기로 하기
노트북은 큰 화면(적과 전장), 휴대폰과 태블릿은 각자의 손패가 됩니다. 처음 한 번만 Firebase를 연결하면 됩니다.

### 처음 한 번: Firebase 연결
1. [Firebase 콘솔](https://console.firebase.google.com/)에서 프로젝트를 만듭니다. (애널리틱스는 꺼도 됩니다)
2. **Authentication → 로그인 방법**에서 **익명**을 켭니다.
3. **Realtime Database → 데이터베이스 만들기**: 위치는 싱가포르(asia-southeast1), **잠금 모드**로 시작합니다.
4. 만든 데이터베이스의 **규칙** 탭에 [`database.rules.json`](database.rules.json) 내용을 모두 붙여 넣고 **게시**합니다.
5. **프로젝트 설정 → 일반 → 내 앱**에서 웹 앱(`</>`)을 등록하고, 나오는 `const firebaseConfig = { ... };`를 복사합니다. `databaseURL`이 들어 있어야 합니다.
6. 이 저장소의 [`js/firebase-config.js`](js/firebase-config.js)를 열어 연필 버튼을 누르고 `const firebaseConfig = null;` 줄을 복사한 것으로 바꾼 뒤 저장(Commit)합니다. 1~2분 뒤 적용됩니다.

### 할 때마다
1. 노트북에서 **큰 화면** → 인원 → **방 만들기**
2. 휴대폰·태블릿에서 QR을 찍거나, 같은 주소에서 **내 손패** → 방 번호 네 자리
3. 모두 들어오면 노트북에서 **출발!**

- 혼자 할 때는 인원을 1명으로 고르면 됩니다. 노트북에는 적이, 휴대폰에는 내 손패가 나옵니다.
- 새로고침하거나 휴대폰 화면이 꺼져도 이어집니다. 기기가 바뀌면 같은 방 번호로 들어와 이름을 고르면 됩니다.
- 큰 화면이 게임을 진행하므로 노트북의 창은 닫지 마세요. 닫았다면 같은 노트북에서 **원정 이어하기**를 누릅니다.

## 한 기기로 하기
첫 화면의 **한 기기로 하기**를 누르면 Firebase 없이 한 화면에서 할 수 있습니다.

## 밸런스 바꾸기
`js/config.js`의 숫자만 고치면 됩니다. 새 게임부터 적용됩니다.
- 어려우면 `players`의 `atk`를 1~2씩 낮추세요.
- 카드 구성은 `deck`(일반, 특수, 동료)과 `players`의 `skills`(스킬)에서 바꿉니다.
- 현재 값은 자동 플레이 승률이 1·3·4·5명 모두 70% 안팎이 되도록 맞췄습니다.

## 파일
| 파일 | 역할 |
|---|---|
| `js/config.js` | 수치와 이름 설정 |
| `js/engine.js` | 규칙 (화면과 분리된 순수 함수) |
| `js/stage.js`, `js/hand.js` | 전장 화면, 손패 화면 그리기 |
| `js/handctl.js` | 손패에서 카드를 고르고 행동으로 바꾸기 |
| `js/ui.js` | 창(규칙, 직업, 기록, 결과)과 공용 도구 |
| `js/main.js` | 첫 화면, 화면 전환 |
| `js/local.js` | 한 기기로 하기 |
| `js/host.js` | 큰 화면: 방, 규칙 실행, 저장 |
| `js/player.js` | 손패 기기 |
| `js/sync.js` | 누구에게 무엇을 보여 줄지 (공개 정보와 손패 나누기) |
| `js/net.js`, `js/firebase-config.js`, `database.rules.json` | Firebase 연결, 설정, 보안 규칙 |
| `js/art.js`, `js/icons.js`, `img/` | 그림 |
| `js/vendor/` | Firebase와 QR 라이브러리 |
| `tests/engine.test.js` | 규칙 자동 검사: `node --test` |
| `tests/simulate.js` | 자동 플레이로 승률과 시간 확인: `node tests/simulate.js 3000` |
| `tools/` | 아이콘, 배경, 적 캐릭터(`tools/foes/`)를 만드는 도구 (게임 실행에는 필요 없음) |

## 제작 순서
- [x] 1단계 기본 게임
- [x] 2단계 직업 능력, 상성, 카드 종류
- [x] 3단계 여러 기기로 하기, 솔로플레이
- [ ] 4단계 왁자지껄 규칙
- [ ] 5단계 연출, 효과음, 밸런스

## 출처
- 적 캐릭터와 배경: 이 프로젝트에서 직접 그림
- 아이콘: [game-icons.net](https://game-icons.net) (Lorc, Delapouite 외), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). 색과 크기를 바꿔 사용
- 글꼴: [Hahmlet](https://github.com/hyper-type/hahmlet) (SIL Open Font License, `fonts/OFL-Hahmlet.txt`)
- 라이브러리: `js/vendor/README.md`
