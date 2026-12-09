#!/usr/bin/env python3
# 端到端验收 + 性能试验（本机 Chromium，六倍 CPU 降速，9000 条合成压力历史）。
# 用法: python e2e_verify.py [base_url]
import statistics
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5173"
FAILURES = []
CHECKS = 0
LATENCIES = []


def check(cond, msg):
    global CHECKS
    CHECKS += 1
    print(("  PASS " if cond else "  FAIL ") + msg)
    if not cond:
        FAILURES.append(msg)


def make_pressure_rows(n=9000):
    rows = []
    for i in range(1, n + 1):
        rows.append({
            "id": 900000 + i,
            "status": "已确认" if i % 3 else "待确认",
            "pending": i % 3 == 0,
            "abnormal": False,
            "压力数值": f"{(i % 120) / 10 + 2:.1f} MPa",
            "记录桩号": f"K{i:05d}+{(i * 7) % 1000:03d}",
            "记录时刻": f"2026-12-0{(i % 9) + 1} {i % 24:02d}:{(i * 13) % 60:02d}:00",
            "登记编号": f"PRES-STRESS-{i:05d}",
            "负责人": "合成压力历史",
            "生效版本": "stress-v1",
            "附注": "9000条无关合成压力历史",
        })
    return rows


def seed_pressure(page):
    n = page.evaluate("""(rows) => {
      const KEY = 'pipeline-patrol:entries';
      const db = JSON.parse(localStorage.getItem(KEY) || '{}');
      db.pressure = rows;
      localStorage.setItem(KEY, JSON.stringify(db));
      return db.pressure.length;
    }""", make_pressure_rows())
    return n


def hook(page, expr):
    return page.evaluate(f"() => window.__PATROL__ && window.__PATROL__.{expr}")


def set_operator(page, value):
    # 先关掉可能遮挡顶栏选择器的详情弹窗（JS 点击关闭按钮，绕过遮罩命中）。
    page.evaluate("""() => {
      document.querySelectorAll('[data-testid="turnover-detail-close"],[data-testid="drill-detail-close"]')
        .forEach((b) => { if (b.offsetParent !== null) b.click(); });
    }""")
    page.select_option('[data-testid="operator-select"]', value=value)
    page.wait_for_function(f"() => document.querySelector('[data-testid=operator-bar]').dataset.currentOperator === {value!r}")


def arm_latency_probe(page, testid):
    page.evaluate("""([tid]) => {
      window.__lat = null;
      const doc = document;
      if (window.__latListener) doc.removeEventListener('click', window.__latListener, true);
      window.__latListener = (e) => {
        const btn = e.target && e.target.closest && e.target.closest(`[data-testid="${tid}"]`);
        if (!btn) return;
        const t0 = performance.now();
        setTimeout(() => { window.__lat = performance.now() - t0; }, 0);
      };
      doc.addEventListener('click', window.__latListener, true);
    }""", [testid])


def read_latency(page):
    page.wait_for_function("() => window.__lat !== null", timeout=10000)
    return page.evaluate("() => window.__lat")


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path="/usr/bin/chromium",
            args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
        )
        context = browser.new_context(viewport={"width": 1440, "height": 1000}, locale="zh-CN")
        page = context.new_page()
        cdp = context.new_cdp_session(page)
        cdp.send("Emulation.setCPUThrottlingRate", {"rate": 6})

        print(f"== 打开 {BASE} 并播种 9000 条压力历史（CPU x6） ==")
        page.goto(BASE + "/drill", wait_until="domcontentloaded")
        page.wait_for_selector('[data-testid="drill-page"]', timeout=15000)
        seeded = seed_pressure(page)
        check(seeded == 9000, f"注入压力历史 9000 条（实际 {seeded}）")
        page.reload(wait_until="domcontentloaded")
        page.wait_for_selector('[data-testid="drill-page"]', timeout=15000)
        check(hook(page, "pressureCount()") == 9000, "刷新后 __PATROL__.pressureCount() === 9000")

        # ---------- Q061：周已签注 -> 收回 -> 周被拒 -> 首次确认挂起 ----------
        print("\n== Q061 北站：初始状态核对 ==")
        page.click('[data-testid="drill-open-YL-Q061"]')
        page.wait_for_selector('[data-testid="drill-detail"]')
        zhou_card = page.locator('[data-testid="endorsement-SIGN-YL-Q061-01"]')
        check(zhou_card.count() == 1 and "周" in zhou_card.inner_text(), "Q061 存在周的正式签注 SIGN-YL-Q061-01")
        check("原签注" in zhou_card.inner_text(), "周的签注标记为「原签注」")
        check("授权有效" in page.locator('[data-testid="grant-GRANT-YL-Q061-1"]').inner_text(), "周的授权初始为有效")
        check("林岸" in page.locator('[data-testid="operator-current"]').inner_text(), "默认经办人为 Q061 原负责人林岸")

        print("\n== 原负责人收回周的代核资格 ==")
        page.click('[data-testid="revoke-proxy-btn"]')
        page.wait_for_selector('[data-testid="revoke-proxy-confirm"]')
        page.click('[data-testid="revoke-proxy-confirm"]')
        page.wait_for_selector('[data-testid="drill-feedback"]:has-text("已收回")')
        check(hook(page, "getDrill('YL-Q061').proxyGrants[0].status") == "revoked", "服务层记录周授权 revoked")
        check("资格已收回" in page.locator('[data-testid="grant-GRANT-YL-Q061-1"]').inner_text(), "界面授权状态显示已收回")
        check(page.locator('[data-testid="endorsement-SIGN-YL-Q061-01"]').count() == 1, "周的签注仍保留（1 份）")

        page.click('[data-testid="drill-detail-close"]')
        set_operator(page, "proxy:YL-Q061:周")
        page.click('[data-testid="drill-open-YL-Q061"]')
        page.wait_for_selector('[data-testid="drill-detail"]')
        check(page.locator('[data-testid="signin-blocked"]').count() == 1, "周（已收回）看到不能再提交/改动的阻断提示")
        check(page.locator('[data-testid="submit-signin"]').count() == 0, "周看不到提交签到核对入口")
        check(page.locator('[data-testid="endorsement-SIGN-YL-Q061-01"]').count() == 1, "周的原签注未被改动")
        r = page.evaluate("""() => window.__PATROL__.submitSignin('YL-Q061', {signInTime:'',signInPlace:'',signInBasis:'再次提交',checkConclusion:''})""")
        check(r["ok"] is False and r["code"] == "FORBIDDEN_NOT_PROXY", f"周再次提交被服务拒绝（{r['code']}）")
        r = page.evaluate("""() => window.__PATROL__.confirm('JJ-Q071')""")
        check(r["ok"] is False and r["code"] == "FORBIDDEN_OWNER_ONLY", "周在 JJ-Q071 无确认权限")
        r = page.evaluate("""() => window.__PATROL__.submitSignin('YL-Q062', {signInTime:'',signInPlace:'',signInBasis:'跨单',checkConclusion:''})""")
        check(r["ok"] is False and r["code"] == "FORBIDDEN_PROXY_SCOPE", "周不能办理南站 YL-Q062 其他原单")

        print("\n== 原负责人从 JJ-Q071 第一次尝试确认（应挂起并给出等待原因） ==")
        page.click('[data-testid="drill-detail-close"]')
        set_operator(page, "owner:YL-Q061")
        page.goto(BASE + "/turnover?open=JJ-Q071", wait_until="domcontentloaded")
        page.wait_for_selector('[data-testid="turnover-detail"]')
        item = page.locator('[data-testid="checklist-item-CHK-YL-Q061-SIGN"]')
        item_text = item.inner_text()
        check("周" in item_text and ("需接替代核补核" in item_text or "待原负责人确认" in item_text),
              "JJ-Q071 清单承接周的签到结果（收回后标记需补核）")
        page.click('[data-testid="confirm-turnover-btn"]')
        page.wait_for_selector('[data-testid="turnover-feedback"]:has-text("仍待确认")')
        check(page.locator('[data-testid="waiting-reason"]').count() == 1, "显示等待原因面板")
        reason_text = page.locator('[data-testid="waiting-reason"]').inner_text()
        check("周" in reason_text and "接替代核员" in reason_text, "等待原因说明周资格收回、需接替人补核")
        check(page.locator('[data-testid="receipt-panel"]').count() == 0, "首次确认未生成回执，交接仍待确认")
        q071 = hook(page, "getTurnover('JJ-Q071')")
        check(q071["status"] == "待确认" and q071["receipt"] is None and bool(q071["waitingReason"]), "服务层 JJ-Q071 仍待确认且有等待原因")

        # ---------- 陆补核链路 ----------
        print("\n== 正式指定陆并由陆提交签到 ==")
        page.goto(BASE + "/drill?open=YL-Q061", wait_until="domcontentloaded")
        page.wait_for_selector('[data-testid="drill-detail"]')
        page.click('[data-testid="grant-proxy-open"]')
        page.fill('[data-testid="grant-proxy-name"]', "陆")
        page.click('[data-testid="grant-proxy-submit"]')
        page.wait_for_selector('[data-testid="drill-feedback"]:has-text("陆")')
        check(page.locator('[data-testid="grant-GRANT-YL-Q061-2"]').count() == 1, "陆的授权记录 GRANT-YL-Q061-2 已建立")
        check("授权有效" in page.locator('[data-testid="grant-GRANT-YL-Q061-2"]').inner_text(), "陆的授权为有效")

        page.click('[data-testid="drill-detail-close"]')
        set_operator(page, "proxy:YL-Q061:陆")
        page.click('[data-testid="drill-open-YL-Q061"]')
        page.wait_for_selector('[data-testid="signin-entry"]')
        check(page.locator('[data-testid="submit-signin"]').count() == 1, "陆看到签到核对提交入口")
        page.fill('[data-testid="signin-basis"]', "接替代核员陆补核：重新核对北站 12 人签到表与北门调压箱、K12+300 阀室点位。")
        page.fill('[data-testid="signin-place"]', "北站站控室签到点（补核）")
        page.click('[data-testid="submit-signin"]')
        page.wait_for_selector('[data-testid="drill-feedback"]:has-text("已正式提交")')
        check(page.locator('[data-testid="endorsement-SIGN-YL-Q061-02"]').count() == 1, "陆的补核签注 SIGN-YL-Q061-02 出现")
        check("接替代核补核签注" in page.locator('[data-testid="endorsement-SIGN-YL-Q061-02"]').inner_text(), "陆签注标记为接替代核补核")
        check(page.locator('[data-testid="endorsement-SIGN-YL-Q061-01"]').count() == 1, "周的原签注仍在")

        print("\n== 原负责人再次确认 JJ-Q071，应采用陆的签注 ==")
        page.click('[data-testid="drill-detail-close"]')
        set_operator(page, "owner:YL-Q061")
        page.goto(BASE + "/turnover?open=JJ-Q071", wait_until="domcontentloaded")
        page.wait_for_selector('[data-testid="turnover-detail"]')
        check("陆" in page.locator('[data-testid="checklist-item-CHK-YL-Q061-SIGN"]').inner_text(), "清单已切换为陆的补核签注")
        page.click('[data-testid="confirm-turnover-btn"]')
        page.wait_for_selector('[data-testid="receipt-panel"]')
        check(page.locator('[data-testid="receipt-drill-no"]').inner_text() == "YL-Q061", "回执采用演练原号 YL-Q061")
        check("陆" in page.locator('[data-testid="receipt-endorser"]').inner_text(), "回执签注人为陆")
        check(page.locator('[data-testid="receipt-confirmer"]').inner_text() == "林岸", "实际确认人为原负责人林岸")
        check(page.locator('[data-testid="receipt-no"]').inner_text() == "RC-JJ-Q071", "回执号 RC-JJ-Q071")

        print("\n== 刷新重开：分清原签注与实际采用签注 ==")
        page.goto(BASE + "/drill?open=YL-Q061", wait_until="domcontentloaded")
        page.reload(wait_until="domcontentloaded")
        page.wait_for_selector('[data-testid="drill-page"]')
        page.wait_for_selector('[data-testid="drill-detail"]')
        zhou_card2 = page.locator('[data-testid="endorsement-SIGN-YL-Q061-01"]')
        lu_card2 = page.locator('[data-testid="endorsement-SIGN-YL-Q061-02"]')
        check(zhou_card2.count() == 1 and "周" in zhou_card2.inner_text(), "刷新后周的原签注仍可查")
        check(zhou_card2.locator('[data-testid="endorsement-adopted"]').count() == 0, "周的原签注未被标记为实际采用")
        check(lu_card2.locator('[data-testid="endorsement-adopted"]').count() == 1, "陆的签注标记为实际采用")
        check("林岸" in lu_card2.locator('[data-testid="endorsement-adoption-line"]').inner_text(), "陆签注回填实际确认人林岸")
        banner = page.locator('[data-testid="adoption-banner"]').inner_text()
        check("YL-Q061" in banner and "陆" in banner and "林岸" in banner, "原单采用横幅显示原号/签注人陆/确认人林岸")

        page.goto(BASE + "/turnover?open=JJ-Q071", wait_until="domcontentloaded")
        page.wait_for_selector('[data-testid="receipt-panel"]')
        check("陆" in page.locator('[data-testid="receipt-endorser"]').inner_text(), "刷新后 JJ-Q071 回执仍采用陆")

        print("\n== 幂等：再次点击确认保留已办回执 ==")
        confirmed_at_before = hook(page, "getTurnover('JJ-Q071').receipt.confirmedAt")
        page.click('[data-testid="confirm-turnover-btn"]')
        page.wait_for_selector('[data-testid="turnover-feedback"]:has-text("保留")')
        q071b = hook(page, "getTurnover('JJ-Q071')")
        check(q071b["receipt"]["receiptNo"] == "RC-JJ-Q071" and q071b["receipt"]["confirmedAt"] == confirmed_at_before, "重复确认未生成新回执、时间不变")

        # ---------- Q062 独立链路 ----------
        print("\n== 南站 YL-Q062 / JJ-Q062 独立授权与签到 ==")
        set_operator(page, "owner:YL-Q062")
        page.goto(BASE + "/turnover?open=JJ-Q062", wait_until="domcontentloaded")
        page.wait_for_selector('[data-testid="turnover-detail"]')
        page.click('[data-testid="confirm-turnover-btn"]')
        page.wait_for_selector('[data-testid="receipt-panel"]')
        check(page.locator('[data-testid="receipt-drill-no"]').inner_text() == "YL-Q062", "Q062 回执演练原号正确")
        check("苏晓" in page.locator('[data-testid="receipt-endorser"]').inner_text(), "Q062 采用苏晓签注")
        check(page.locator('[data-testid="receipt-confirmer"]').inner_text() == "沈渡", "Q062 实际确认人沈渡")
        page.click('[data-testid="turnover-detail-close"]')
        set_operator(page, "proxy:YL-Q062:苏晓")
        page.goto(BASE + "/turnover?open=JJ-Q062", wait_until="domcontentloaded")
        page.wait_for_selector('[data-testid="turnover-detail"]')
        check(page.locator('[data-testid="proxy-readonly-notice"]').count() == 1, "苏晓在交接单为只读代核视图")
        check(page.locator('[data-testid="confirm-turnover-btn"]').count() == 0, "代核员看不到确认按钮")
        r = page.evaluate("""() => window.__PATROL__.confirm('JJ-Q062')""")
        check(r["ok"] is False and r["code"] == "FORBIDDEN_OWNER_ONLY", "苏晓服务层确认被拒")

        # ---------- 五份独立档 + 五读数性能试验 ----------
        print("\n== 性能试验：五份独立有效档，原负责人逐次实际确认（x6 CPU，9000 压力行） ==")
        expected_owners = ["魏桥", "柳青", "方岳", "江晚", "韩石"]
        expected_proxies = ["吴启", "郑和", "王序", "冯安", "褚实"]
        for i in range(1, 6):
            no = f"YL-Q10{i}"
            jj = f"JJ-Q10{i}"
            set_operator(page, f"owner:{no}")
            page.goto(f"{BASE}/turnover?open={jj}", wait_until="domcontentloaded")
            page.wait_for_selector('[data-testid="confirm-turnover-btn"]', timeout=15000)
            # 确保该档尚未确认。
            rec = hook(page, f"getTurnover('{jj}').receipt")
            check(rec is None, f"{jj} 确认前无回执")
            arm_latency_probe(page, "confirm-turnover-btn")
            page.click('[data-testid="confirm-turnover-btn"]')
            page.wait_for_selector('[data-testid="receipt-panel"]', timeout=15000)
            lat = read_latency(page)
            LATENCIES.append(lat)
            receipt = hook(page, f"getTurnover('{jj}').receipt")
            check(receipt is not None and receipt["drillNo"] == no and receipt["endorser"] == expected_proxies[i - 1]
                  and receipt["confirmer"] == expected_owners[i - 1],
                  f"{jj} 确认成功：采用 {no}/{expected_proxies[i-1]}，确认人 {expected_owners[i-1]}，耗时 {lat:.2f} ms")
            print(f"    读数 {i}: {lat:.2f} ms")

        median_lat = statistics.median(LATENCIES)
        print(f"\n  五个读数(ms): {[round(x, 2) for x in LATENCIES]}")
        print(f"  中间值: {median_lat:.2f} ms（上限 75 ms）")
        check(median_lat <= 75, f"点击确认→首次定时回调耗时中间值 {median_lat:.2f} ms ≤ 75 ms")

        print("\n== 刷新后五档签注/确认人可查，压力历史条数不变 ==")
        page.reload(wait_until="domcontentloaded")
        page.wait_for_selector('[data-testid="turnover-page"]', timeout=15000)
        for i in range(1, 6):
            jj = f"JJ-Q10{i}"
            receipt = hook(page, f"getTurnover('{jj}').receipt")
            check(receipt is not None and receipt["endorser"] == expected_proxies[i - 1]
                  and receipt["confirmer"] == expected_owners[i - 1],
                  f"刷新后 {jj} 仍可查到签注人 {expected_proxies[i-1]} 与确认人 {expected_owners[i-1]}")
        pressure_via_hook = hook(page, "pressureCount()")
        pressure_in_monolith = page.evaluate("() => (JSON.parse(localStorage.getItem('pipeline-patrol:entries'))||{}).pressure?.length ?? 0")
        check(pressure_via_hook == 9000, f"刷新后压力记录数 {pressure_via_hook} == 9000")
        check(pressure_in_monolith == 9000, f"文档键 pipeline-patrol:entries 中压力历史 {pressure_in_monolith} 条不变")

        # 截图留证
        page.goto(BASE + "/turnover?open=JJ-Q071", wait_until="domcontentloaded")
        page.wait_for_selector('[data-testid="receipt-panel"]')
        page.screenshot(path="/workspace/verify/q071-final.png", full_page=False)

        browser.close()

    print(f"\n==== 结果：{CHECKS - len(FAILURES)}/{CHECKS} 项通过 ====")
    if FAILURES:
        print("失败项：")
        for f in FAILURES:
            print(" - " + f)
        sys.exit(1)
    print("ALL_E2E_CHECKS_PASSED")


if __name__ == "__main__":
    main()
