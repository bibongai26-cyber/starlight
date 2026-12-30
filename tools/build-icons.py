"""game-icons.net 그림 중 쓰는 것만 골라 js/icons.js 를 만든다.
사용: python3 tools/build-icons.py <@iconify-json/game-icons 의 icons.json 경로>
그림을 바꾸려면 아래 이름만 고치면 된다. 이름은 https://game-icons.net 에서 찾는다."""
import json, sys
USE = {
    # 속성
    'fire': 'flame', 'water': 'water-drop', 'wind': 'whirlwind', 'earth': 'peaks', 'electric': 'power-lightning',
    # 특수 카드의 추가 효과
    'fx-fire': 'spiky-explosion', 'fx-water': 'water-recycling', 'fx-wind': 'card-draw', 'fx-earth': 'stone-wall', 'fx-electric': 'lightning-arc',
    # 스킬, 동료
    'wild': 'polar-star', 'ally': 'shaking-hands',
    # 상태
    'heart': 'hearts', 'damage': 'crossed-swords', 'attack': 'claw-slashes', 'defense': 'checked-shield', 'deck': 'stack', 'discard': 'card-burn', 'revive': 'campfire',
    # 직업
    'knight': 'visored-helm', 'guardian': 'swords-emblem', 'cleric': 'holy-grail', 'rogue': 'hood', 'archer': 'high-shot', 'hunter': 'wolf-trap', 'smith': 'anvil',
    'bard': 'lyre', 'mage': 'pointy-hat', 'shaman': 'totem-mask', 'commander': 'rally-the-troops', 'scout': 'spyglass', 'alchemist': 'standing-potion', 'gambler': 'rolling-dices',
    # 적
    'minion-fire': 'spark-spirit', 'minion-water': 'fish-monster', 'minion-wind': 'harpy', 'minion-earth': 'scorpion', 'minion-electric': 'wolf-head',
    'general-fire': 'wyvern', 'general-water': 'sea-dragon', 'general-wind': 'griffin-symbol', 'general-earth': 'rock-golem', 'general-electric': 'gargoyle',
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
