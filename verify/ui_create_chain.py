#!/usr/bin/env python3
# 验证任意新建档也能走完整链路：UI 登记演练原单 + 带「关联演练原号」的交接单，
# 再指定代核员 -> 代核提交 -> 原负责人确认。
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173"
bad = []


def check(cond, msg):
    print(("PASS " if cond else "FAIL ") + msg)
    if not cond:
        bad.append(msg)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/chromium",
                          args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
    pg = b.new_page(viewport={"width": 1440, "height": 1000}, locale="zh-CN")

    # 1) 登记演练原单 YL-UI-01
    pg.goto(BASE + "/drill", wait_until="domcontentloaded")
    pg.wait_for_selector("[data-testid=drill-page]")
    pg.click('[data-testid="open-create"]')
    pg.wait_for_selector('[data-testid="create-modal"]')
    pg.fill('[data-testid="create-演练主题"]', "UI 自建管线应急演练")
    pg.fill('[data-testid="create-参与班组"]', "UI 测试班组")
    pg.fill('[data-testid="create-演练日期"]', "2026-12-09")
    pg.fill('[data-testid="create-登记编号"]', "YL-UI-01")
    pg.fill('[data-testid="create-负责人"]', "闻笛")
    pg.click('[data-testid="submit-create"]')
    pg.wait_for_timeout(600)
    check(pg.evaluate("() => !!window.__PATROL__.getDrill('YL-UI-01')"), "UI 登记的 YL-UI-01 已落盘")
    check(pg.evaluate("() => window.__PATROL__.getDrill('YL-UI-01')['负责人']") == "闻笛", "新单负责人为闻笛")

    # 2) 登记交接单 JJ-UI-01 并关联 YL-UI-01（新字段）
    pg.goto(BASE + "/turnover", wait_until="domcontentloaded")
    pg.wait_for_selector("[data-testid=turnover-page]")
    pg.click('[data-testid="open-create"]')
    pg.wait_for_selector('[data-testid="create-modal"]')
    pg.fill('[data-testid="create-交班人员"]', "UI 交班组")
    pg.fill('[data-testid="create-接班人员"]', "UI 接班组")
    pg.fill('[data-testid="create-交接地点"]', "UI 站控室")
    pg.fill('[data-testid="create-登记编号"]', "JJ-UI-01")
    pg.fill('[data-testid="create-关联演练原号"]', "YL-UI-01")
    pg.fill('[data-testid="create-负责人"]', "闻笛")
    pg.click('[data-testid="submit-create"]')
    pg.wait_for_timeout(600)
    t = pg.evaluate("() => window.__PATROL__.getTurnover('JJ-UI-01')")
    check(t is not None and (t.get("drillNo") == "YL-UI-01" or t.get("关联演练原号") == "YL-UI-01"),
          f"UI 登记的 JJ-UI-01 关联 YL-UI-01（drillNo={t.get('drillNo') if t else None}, 中文键={t.get('关联演练原号') if t else None}）")

    # 3) 切换为 YL-UI-01 原负责人闻笛，指定代核员「池」
    pg.goto(BASE + "/drill", wait_until="domcontentloaded")
    pg.wait_for_selector("[data-testid=drill-page]")
    pg.select_option('[data-testid="operator-select"]', value="owner:YL-UI-01")
    pg.goto(BASE + "/drill?open=YL-UI-01", wait_until="domcontentloaded")
    pg.wait_for_selector("[data-testid=drill-detail]")
    check(pg.locator('[data-testid="owner-grant-actions"]').count() == 1, "闻笛视角出现原负责人授权操作区")
    pg.click('[data-testid="grant-proxy-open"]')
    pg.fill('[data-testid="grant-proxy-name"]', "池")
    pg.click('[data-testid="grant-proxy-submit"]')
    pg.wait_for_selector('[data-testid="drill-feedback"]:has-text("池")')
    check(pg.evaluate("() => window.__PATROL__.getDrill('YL-UI-01').proxyGrants.some(g=>g.proxyName==='池'&&g.status==='active')"),
          "闻笛在 YL-UI-01 指定代核员池")

    # 4) 切换到池并提交签到（用钩子切换身份，等价于选择经办人）
    pg.evaluate("() => window.__PATROL__.setOperator('proxy:YL-UI-01:池')")
    pg.goto(BASE + "/drill?open=YL-UI-01", wait_until="domcontentloaded")
    pg.wait_for_selector("[data-testid=signin-entry]")
    check(pg.locator('[data-testid="signin-entry"]').count() == 1, "池看到本单签到提交入口")
    pg.fill('[data-testid="signin-basis"]', "UI 自建档签到依据：3 人全部到场。")
    pg.click('[data-testid="submit-signin"]')
    pg.wait_for_selector('[data-testid="drill-feedback"]:has-text("已正式提交")')
    check(pg.evaluate("() => window.__PATROL__.getDrill('YL-UI-01').endorsements.length") == 1, "池提交了 1 份签注")
    check(pg.evaluate("() => window.__PATROL__.getTurnover('JJ-UI-01').checklist[0].endorser") == "池",
          "签到结果落入 JJ-UI-01 待确认清单")

    # 5) 切回原负责人确认交接
    pg.evaluate("() => window.__PATROL__.setOperator('owner:YL-UI-01')")
    pg.goto(BASE + "/turnover?open=JJ-UI-01", wait_until="domcontentloaded")
    pg.wait_for_selector('[data-testid="turnover-detail"]')
    check(pg.locator('[data-testid="confirm-turnover-btn"]').count() == 1, "闻笛视角出现确认交接按钮")
    pg.click('[data-testid="confirm-turnover-btn"]')
    pg.wait_for_selector('[data-testid="receipt-panel"]')
    r = pg.evaluate("() => window.__PATROL__.getTurnover('JJ-UI-01').receipt")
    check(r and r["drillNo"] == "YL-UI-01" and r["endorser"] == "池" and r["confirmer"] == "闻笛",
          f"UI 自建链路确认成功：{r}")
    b.close()

print(f"\n{'ALL_UI_CHAIN_PASSED' if not bad else str(len(bad)) + ' FAILED'}")
sys.exit(1 if bad else 0)
