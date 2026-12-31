"""game-icons.net 그림 중 쓰는 것만 골라 js/icons.js 를 만든다.
사용: python3 tools/build-icons.py <@iconify-json/game-icons 의 icons.json 경로>
그림을 바꾸려면 아래 이름만 고치면 된다. 이름은 https://game-icons.net 에서 찾는다."""
import json, sys
USE = {
    # 속성
    'fire': 'flame', 'water': 'water-drop', 'wind': 'whirlwind', 'earth': 'peaks', 'electric': 'power-lightning',
    # 추가 효과
    'heal': 'recycle', 'draw': 'card-draw', 'weaken': 'broken-axe', 'combo': 'crossed-slashes', 'taunt': 'human-target',
    # 스킬, 동료
    'wild': 'polar-star', 'rainbow': 'rainbow-star', 'boomerang': 'boomerang', 'lucky': 'card-random', 'ally': 'shaking-hands',
    # 합체 공격, 장난꾸러기
    'team': 'sword-clash', 'witch': 'witch-face', 'clown': 'jester-hat', 'thief': 'goblin-head', 'talk': 'talk',
    # 상태
    'heart': 'hearts', 'damage': 'crossed-swords', 'attack': 'claw-slashes', 'defense': 'checked-shield', 'deck': 'stack', 'discard': 'card-burn', 'revive': 'campfire',
    # 직업
    'knight': 'visored-helm', 'guardian': 'swords-emblem', 'cleric': 'holy-grail', 'rogue': 'hood', 'archer': 'high-shot', 'hunter': 'wolf-trap', 'smith': 'anvil',
    'bard': 'lyre', 'mage': 'pointy-hat', 'shaman': 'totem-mask', 'commander': 'rally-the-troops', 'scout': 'spyglass', 'alchemist': 'standing-potion', 'gambler': 'rolling-dices',
    # 원정 길 끝의 마왕 표시 (적 그림은 tools/foes/foes.py)
    'boss': 'crowned-skull',
    # 원정대
    'party-1': 'swordman', 'party-2': 'bowman', 'party-3': 'pikeman', 'party-4': 'swordwoman', 'party-5': 'robe',
}
icons = json.load(open(sys.argv[1]))['icons']
body = {k: icons[v]['body'].replace(' fill="currentColor"', '') for k, v in USE.items()}
with open('js/icons.js', 'w', encoding='utf-8') as f:
    f.write('/* tools/build-icons.py 가 만든 파일. 직접 고치지 마세요.\n * 그림: game-icons.net (Lorc, Delapouite 외), CC BY 3.0 */\n')
    f.write('globalThis.SE_ICONS = ' + json.dumps(body, ensure_ascii=False, indent=1) + ';\n')
print(len(body), 'icons')
