"""
《構築者》序章自動遊玩測試（開發用，選用）
用法：
  python3 -m http.server 8765 &
  python3 tools/playtest.py http://localhost:8765/index.html
需要：pip install playwright && playwright install chromium
截圖輸出到 tools/shots/。缺少素材的 404 會被忽略。
"""
import os, sys, time
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8765/index.html'
OUT = os.path.join(os.path.dirname(__file__), 'shots')
os.makedirs(OUT, exist_ok=True)
errors = []

def snap(pg, name):
    pg.screenshot(path=os.path.join(OUT, f'{name}.jpg'), quality=85)

with sync_playwright() as p:
    browser = p.chromium.launch()
    pg = browser.new_page(viewport={'width': 1280, 'height': 720})
    pg.on('console', lambda m: m.type == 'error' and '404' not in m.text and errors.append(m.text))
    pg.on('pageerror', lambda e: errors.append(str(e)))

    pg.goto(URL)
    pg.evaluate('localStorage.clear()')
    pg.reload()
    time.sleep(1.5); snap(pg, '01_intro')
    time.sleep(6);   snap(pg, '02_title')

    pg.click('[data-act="title-start"]')
    t0 = time.time(); lines = 0
    while time.time() - t0 < 200:
        time.sleep(0.25)
        if pg.is_visible('#end.is-on'):
            time.sleep(2.5); snap(pg, '09_end'); break
        if pg.query_selector('.app-card.is-target'):
            time.sleep(0.8); snap(pg, '05_terminal_choice')
            pg.click('.app-card.is-target'); continue
        if pg.query_selector('#dialogue.is-waiting'):
            lines += 1; snap(pg, f'line_{lines:02d}')
            pg.click('#dialogue')
    print(f'序章完成：{round(time.time() - t0, 1)} 秒，{lines} 句台詞')

    # 開始教學前的準備視窗
    pg.click('[data-act="learn"]'); time.sleep(0.4)
    assert pg.is_disabled('#prep-ok'), '未勾選時「開始教學」應該不能按'
    pg.click('.prep-check'); time.sleep(0.2)
    assert pg.is_enabled('#prep-ok'), '勾選後「開始教學」應該可以按'
    snap(pg, '10_prep')
    pg.click('#prep-ok'); time.sleep(0.3)
    print('教學準備視窗：OK')
    browser.close()

print('錯誤：', errors or '無')
sys.exit(1 if errors else 0)
