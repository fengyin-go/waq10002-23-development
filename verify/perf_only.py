#!/usr/bin/env python3
# 仅性能试验：9000 条压力历史 + Chromium 6x CPU 降速 + 五份独立档逐次确认，
# 测量「点击确认 -> 浏览器首次定时回调」耗时，输出五个读数与中间值。
import statistics
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173"
OWNERS = ["魏桥", "柳青", "方岳", "江晚", "韩石"]
PROXIES = ["吴启", "郑和", "王序", "冯安", "褚实"]


def pressure_rows(n=9000):
    return [{
        "id": 900000 + i, "status": "已确认" if i % 3 else "待确认", "pending": i % 3 == 0,
        "abnormal": False, "压力数值": f"{(i % 120) / 10 + 2:.1f} MPa", "记录桩号": f"K{i:05d}",
        "记录时刻": f"2026-12-09 {i % 24:02d}:00:00", "登记编号": f"PRES-STRESS-{i:05d}",
        "负责人": "合成压力历史", "生效版本": "stress-v1", "附注": "无关合成压力历史",
    } for i in range(1, n + 1)]


with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/chromium",
                          args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
    ctx = b.new_context(viewport={"width": 1440, "height": 1000}, locale="zh-CN")
    pg = ctx.new_page()
    cdp = ctx.new_cdp_session(pg)
    cdp.send("Emulation.setCPUThrottlingRate", {"rate": 6})

    pg.goto(BASE + "/drill", wait_until="domcontentloaded")
    pg.wait_for_selector("[data-testid=drill-page]")
    n = pg.evaluate("""(rows) => {
      const KEY='pipeline-patrol:entries';
      const db = JSON.parse(localStorage.getItem(KEY)||'{}');
      db.pressure = rows; localStorage.setItem(KEY, JSON.stringify(db));
      return db.pressure.length;
    }""", pressure_rows())
    assert n == 9000, n
    pg.reload(wait_until="domcontentloaded")
    pg.wait_for_selector("[data-testid=drill-page]")
    assert pg.evaluate("() => window.__PATROL__.pressureCount()") == 9000

    readings = []
    for i in range(1, 6):
        no, jj = f"YL-Q10{i}", f"JJ-Q10{i}"
        pg.evaluate("""() => document.querySelectorAll('[data-testid="turnover-detail-close"]')
          .forEach((b) => { if (b.offsetParent !== null) b.click(); })""")
        pg.select_option('[data-testid="operator-select"]', value=f"owner:{no}")
        pg.goto(f"{BASE}/turnover?open={jj}", wait_until="domcontentloaded")
        pg.wait_for_selector('[data-testid="confirm-turnover-btn"]')
        pg.evaluate("""() => {
          window.__lat = null;
          document.addEventListener('click', (e) => {
            const btn = e.target.closest && e.target.closest('[data-testid="confirm-turnover-btn"]');
            if (!btn) return;
            const t0 = performance.now();
            setTimeout(() => { window.__lat = performance.now() - t0; }, 0);
          }, true);
        }""")
        pg.click('[data-testid="confirm-turnover-btn"]')
        pg.wait_for_selector('[data-testid=receipt-panel]')
        pg.wait_for_function("() => window.__lat !== null")
        lat = pg.evaluate("() => window.__lat")
        readings.append(lat)
        rec = pg.evaluate(f"() => window.__PATROL__.getTurnover('{jj}').receipt")
        assert rec and rec["endorser"] == PROXIES[i-1] and rec["confirmer"] == OWNERS[i-1], rec
        print(f"  读数{i}: {lat:.2f} ms  receipt={rec['receiptNo']} {rec['endorser']}/{rec['confirmer']}")
    med = statistics.median(readings)
    print(f"READINGS={[round(x,2) for x in readings]} MEDIAN={med:.2f} LIMIT=75 PASS={med <= 75}")
    b.close()
    sys.exit(0 if med <= 75 else 2)
