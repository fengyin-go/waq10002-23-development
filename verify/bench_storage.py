import json, statistics
from playwright.sync_api import sync_playwright

rows = []
for i in range(1, 9001):
    rows.append({
        "id": i, "status": "已确认" if i % 3 else "待确认", "pending": i % 3 == 0, "abnormal": False,
        "压力数值": f"{(i % 120) / 10 + 2:.1f} MPa",
        "记录桩号": f"K{i:05d}+{(i*7)%1000:03d}",
        "记录时刻": f"2026-12-0{(i%9)+1} {i%24:02d}:{(i*13)%60:02d}:00",
        "登记编号": f"PRES-S{i:05d}",
        "负责人": "合成压力历史",
        "生效版本": "v1",
        "附注": "无关合成压力历史行",
    })
blob = json.dumps({"pressure": rows}, ensure_ascii=False)
print("blob KB:", len(blob.encode('utf-8'))//1024, flush=True)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox","--disable-dev-shm-usage"])
    pg = b.new_page()
    cdp = pg.context.new_cdp_session(pg)
    cdp.send("Emulation.setCPUThrottlingRate", {"rate": 6})
    pg.goto("http://127.0.0.1:8901/bench.html")
    pg.evaluate("(blob) => { window.__blob = blob; localStorage.clear(); }", blob)
    pg.evaluate("() => { const s = JSON.stringify({pressure: JSON.parse(window.__blob)}); localStorage.setItem('bench', s); window.__s = s; }")
    for label, expr in [
        ("stringify 9000", "() => { const t=performance.now(); const s=JSON.stringify({pressure: JSON.parse(window.__blob)}); window.__s=s; return performance.now()-t; }"),
        ("localStorage set ~4MB", "() => { const t=performance.now(); localStorage.setItem('bench', window.__s); return performance.now()-t; }"),
        ("parse ~4MB", "() => { const t=performance.now(); JSON.parse(window.__s); return performance.now()-t; }"),
    ]:
        vals = [pg.evaluate(expr) for _ in range(3)]
        print(f"{label}: readings {[round(x,2) for x in vals]} ms", flush=True)
    readings = pg.evaluate("""() => {
      const out=[];
      for (let i=0;i<5;i++){ const t=performance.now(); const s=JSON.stringify({pressure: JSON.parse(window.__blob)}); localStorage.setItem('bench', s); out.push(performance.now()-t); }
      return out;
    }""")
    print("5 combined stringify+set readings:", [round(x,2) for x in readings], "median:", round(statistics.median(readings),2), flush=True)
    # per-module small write cost
    small = pg.evaluate("""() => { const out=[]; for(let i=0;i<5;i++){ const t=performance.now(); localStorage.setItem('pipeline-patrol:module:turnover', JSON.stringify({rows:[{id:1,no:'JJ-Q071'}]})); out.push(performance.now()-t);} return out; }""")
    print("small slice writes:", [round(x,3) for x in small], flush=True)
    b.close()
