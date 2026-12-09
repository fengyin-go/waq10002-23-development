from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox","--disable-dev-shm-usage"])
    pg = b.new_page(viewport={"width": 1440, "height": 1000}, locale="zh-CN")
    pg.goto("http://127.0.0.1:4173/drill", wait_until="domcontentloaded")
    pg.wait_for_selector("[data-testid=drill-page]")
    pg.wait_for_timeout(400)
    pg.screenshot(path="/workspace/verify/drill-list.png")
    pg.goto("http://127.0.0.1:4173/turnover", wait_until="domcontentloaded")
    pg.wait_for_selector("[data-testid=turnover-page]")
    pg.wait_for_timeout(400)
    pg.screenshot(path="/workspace/verify/turnover-list.png")
    print("shots done; operator value:", pg.evaluate("() => document.querySelector('[data-testid=operator-bar]').dataset.currentOperator"))
    b.close()
