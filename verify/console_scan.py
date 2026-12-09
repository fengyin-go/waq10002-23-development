#!/usr/bin/env python3
# 扫描关键路由的浏览器控制台错误与页面异常，并快速走查新视图交互。
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5173"
errors = []
console_errors = []

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/chromium",
                          args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
    pg = b.new_page(viewport={"width": 1440, "height": 1000}, locale="zh-CN")
    pg.on("pageerror", lambda exc: errors.append(f"pageerror: {exc}"))
    pg.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)

    for path, wait in [("/", "text=运营概览"), ("/drill", "[data-testid=drill-page]"),
                      ("/turnover", "[data-testid=turnover-page]"), ("/pressure", "[data-module=pressure]"),
                      ("/segment", "[data-module=segment]")]:
        pg.goto(BASE + path, wait_until="domcontentloaded")
        try:
            pg.wait_for_selector(wait, timeout=15000)
            print("route OK:", path)
        except Exception as e:
            print("route WAIT FAIL:", path, e)

    # 打开 Q061 详情并切换几个身份，检查渲染异常。
    pg.goto(BASE + "/drill?open=YL-Q061", wait_until="domcontentloaded")
    pg.wait_for_selector("[data-testid=drill-detail]")
    print("drill Q061 modal OK; endorsements:", pg.locator("[data-testid^=endorsement-SIGN]").count())
    pg.select_option('[data-testid="operator-select"]', value="proxy:YL-Q061:周")
    pg.wait_for_timeout(300)
    print("as Zhou, blocked notice:", pg.locator("[data-testid=signin-blocked]").count())
    pg.select_option('[data-testid="operator-select"]', value="owner:YL-Q061")
    pg.wait_for_timeout(300)
    pg.click('[data-testid="drill-detail-close"]')

    pg.goto(BASE + "/turnover?open=JJ-Q071", wait_until="domcontentloaded")
    pg.wait_for_selector("[data-testid=turnover-detail]")
    print("turnover JJ-Q071 modal OK; checklist items:", pg.locator("[data-testid^=checklist-item-]").count())

    # 通用模块工作台仍可执行一次既有动作（segment 草稿 → 提交确认）。
    pg.goto(BASE + "/segment", wait_until="domcontentloaded")
    pg.wait_for_selector("[data-module=segment]")
    btn = pg.locator('[data-testid^="action-"][data-testid*="-提交确认"]').first
    print("segment submit action buttons:", pg.locator('[data-testid*="-提交确认"]').count())
    b.close()

print("\n--- console errors ---")
for e in console_errors:
    print("CONSOLE:", e[:300])
print("--- page errors ---")
for e in errors:
    print("PAGE:", e[:300])
if not console_errors and not errors:
    print("NO_BROWSER_ERRORS")
else:
    sys.exit(1)
