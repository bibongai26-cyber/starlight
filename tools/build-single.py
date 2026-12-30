"""한 파일짜리 HTML을 만든다 (인터넷 없이 열거나 카톡으로 보낼 때).
사용: python3 tools/build-single.py <저장할 경로>"""
import base64, json, os, re, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..') + '/'
MIME = {'woff2': 'font/woff2', 'svg': 'image/svg+xml'}
read = lambda p: open(R + p, encoding='utf-8').read()
def data(m):
    p = m[1]
    return f"url(data:{MIME[p.rsplit('.', 1)[1]]};base64,{base64.b64encode(open(R + p, 'rb').read()).decode()})"
css = re.sub(r'url\(\.\./([^)]+)\)', data, read('css/style.css'))
html = read('index.html').replace('<link rel="stylesheet" href="css/style.css">', '<style>' + css + '</style>')
foes = {n[:-5]: 'data:image/webp;base64,' + base64.b64encode(open(R + 'img/foes/' + n, 'rb').read()).decode() for n in sorted(os.listdir(R + 'img/foes')) if n.endswith('.webp')}
html = html.replace('<script src="js/art.js">', '<script>globalThis.SE_FOES = ' + json.dumps(foes) + ';</script>\n  <script src="js/art.js">')
html = re.sub(r'<script src="([^"]+)"></script>', lambda m: '<script>' + read(m[1]) + '</script>', html)
open(sys.argv[1], 'w', encoding='utf-8').write(html)
