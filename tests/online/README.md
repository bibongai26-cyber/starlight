# 여러 기기 시험
진짜 Firebase 없이 이 컴퓨터에서 방 만들기부터 한 판 끝까지 확인합니다. 게임 실행에는 필요 없습니다.

```
cd tests/online && npm install
node --test rules.check.js   # 보안 규칙 (손패 비밀, 방장 권한 등)
node server.js &             # Realtime Database 흉내 + 게임 화면, http://localhost:8123/starlight/
python3 play.py 4            # 1, 3, 4, 5명. Playwright와 Chrome 필요. 화면은 /tmp/starlight-shots 에 저장
```
