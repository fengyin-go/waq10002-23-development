import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox","--disable-dev-shm-usage"])
    page = browser.new_page()
    page.goto("about:blank")
    print("UA:", page.evaluate("() => navigator.userAgent"))
    print("now:", page.evaluate("() => performance.now()"))
    browser.close()
print("PLAYWRIGHT_OK")
