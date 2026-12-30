# 별빛 원정대

가족이 한자리에 모여 의논하며 즐기는 판타지 협동 카드게임입니다. 3~5명, 한 판 20분 이내를 목표로 합니다.

현재 상태: 한 기기에서 도는 게임 + 직업 14종 + 상성과 카드 종류 (한 화면에서 모두의 손패를 번갈아 보는 시험 모드)

## 실행
- `index.html`을 브라우저로 열면 바로 실행됩니다. 설치나 빌드가 필요 없습니다.
- GitHub Pages: 저장소 Settings → Pages → Branch를 `main` / `(root)`로 저장

## 밸런스 바꾸기
`js/config.js`의 숫자만 고치면 됩니다. 새 게임부터 적용됩니다.
- 어려우면 `players`의 `atk`를 1~2씩 낮추세요.
- 카드 구성은 `deck`(일반, 특수, 동료)과 `players`의 `skills`(스킬)에서 바꿉니다.
- 현재 값은 자동 플레이 승률이 3·4·5명 모두 70% 안팎이 되도록 맞췄습니다.

## 파일
| 파일 | 역할 |
|---|---|
| `js/config.js` | 수치와 이름 설정 |
| `js/engine.js` | 규칙 (화면과 분리된 순수 함수) |
| `js/stage.js` | 전장 화면 (나중에 큰 화면) |
| `js/hand.js` | 손패 화면 (나중에 휴대폰) |
| `js/app.js` | 입력, 저장, 되돌리기, 메뉴 |
| `js/art.js`, `js/icons.js` | 그림 조립, 아이콘 |
| `img/` | 산길 배경, 적 전신 그림(`img/foes/`) |
| `tests/engine.test.js` | 규칙 자동 검사: `node --test` |
| `tests/simulate.js` | 자동 플레이로 승률과 시간 확인: `node tests/simulate.js 3000` |
| `tools/` | 그림, 배경, 한 파일 버전을 만드는 도구 (게임 실행에는 필요 없음) |

## 제작 순서
- [x] 1단계 기본 게임
- [x] 2단계 직업 능력, 상성, 카드 종류
- [ ] 3단계 온라인 방과 동기화 (Firebase)
- [ ] 4단계 왁자지껄 규칙
- [ ] 5단계 연출, 효과음, 밸런스

## 출처
- 적 그림: [The Battle for Wesnoth](https://www.wesnoth.org/) (doofus-01, Emilien Rotival 외). 색을 바꾸고 다듬었으며 `img/foes/`의 그림은 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). 파일별 원본과 작가는 `img/foes/CREDITS.md`
- 아이콘: [game-icons.net](https://game-icons.net) (Lorc, Delapouite 외), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). 색과 크기를 바꿔 사용
- 글꼴: [Hahmlet](https://github.com/hyper-type/hahmlet) (SIL Open Font License, `fonts/OFL-Hahmlet.txt`)
