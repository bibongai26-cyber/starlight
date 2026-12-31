# 여러 기기 시험
이 컴퓨터 안에서 방 만들기부터 한 판 끝까지 확인합니다. 게임 실행에는 필요 없습니다.

```
cd tests/online && npm install
node server.js &             # PeerJS 연결 서버(9000) + 예비 통로 서버(8124, 8125) + 게임 화면, http://localhost:8123/starlight/
python3 layout.py            # 기기 크기와 카드 수(1~9장), 쉼터와 합체 방어 화면마다 카드와 버튼이 겹치지 않는지
python3 play.py 4            # 3, 4, 5명. 새로고침, 나갔다 돌아오기, 기기 교체, 남의 손패가 안 가는지도 확인
python3 play.py 4 relay-4 relay   # 기기끼리의 직접 연결을 막고 예비 통로(js/relay.js)로만. only-mqtt, only-nostr 를 붙이면 한 종류로만
                             # ODD=1 node server.js 로 켜면 Nostr 서버가 말을 5% 잃는다
python3 play.py test4        # 테스트 플레이 (test3, test4, test5)
python3 local.py             # 한 기기로 하기를 여러 판 끝까지
python3 show.py              # 연출과 효과음, 합체 방어, 스킬 카드, 부활. 연출 도중 새로고침·되돌리기·건너뛰기·나가기, 승리 장면
```
파이썬 시험에는 Playwright와 Chrome이 필요합니다. 화면은 /tmp/starlight-shots 에 저장됩니다.
