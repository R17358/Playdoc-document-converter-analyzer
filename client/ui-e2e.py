"""Browser end-to-end test of the real UI against the real backend. Run via scripts/run-e2e.sh style harness."""
import sys, re
from playwright.sync_api import sync_playwright, expect

BASE = "http://localhost:4173"; FIX = "/tmp/pl-fixtures"; SHOTS = "/tmp/shots"
fails, passed = [], 0

def step(name):
    def deco(fn):
        global passed
        try: fn(); passed += 1; print("  ok  ", name)
        except Exception as e: fails.append(name); print("  FAIL", name, "\n       ", str(e).split("\n")[0][:300])
    return deco

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1280, "height": 900}, accept_downloads=True)
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))

    @step("home page renders hero, popular tools and categories")
    def _():
        page.goto(BASE); expect(page.locator("h1")).to_contain_text("Every document")
        expect(page.get_by_role("heading", name="Popular tools")).to_be_visible()
        expect(page.get_by_text("Merge PDF").first).to_be_visible()
        page.screenshot(path=f"{SHOTS}/home.png", full_page=True)

    @step("natural-language search pre-fills the target size")
    def _():
        page.goto(BASE); box = page.get_by_role("combobox")
        box.fill("Compress PDF to 2 MB")
        page.get_by_role("option").first.click()
        page.wait_for_url(re.compile(r"/tools/compress-pdf\?targetKB=2048"))
        expect(page.get_by_role("heading", level=1)).to_contain_text("Compress PDF")  # wait until the tool page (not Home's own file input) is on screen
        page.set_input_files("input[type=file]", f"{FIX}/a.pdf")
        v = page.locator("#opt-targetKB").input_value(); assert v == "2048", f"value={v!r}"

    @step("search finds QR generator for 'qr code for my website'")
    def _():
        page.goto(BASE); page.get_by_role("combobox").fill("Create a QR code for my website")
        expect(page.get_by_role("option").first).to_contain_text("QR code generator")

    @step("merge two PDFs through the UI and download a real PDF")
    def _():
        page.goto(f"{BASE}/tools/merge-pdf")
        page.set_input_files("input[type=file]", [f"{FIX}/a.pdf", f"{FIX}/b.pdf"])
        expect(page.get_by_text("a.pdf").first).to_be_visible()
        page.get_by_role("button", name="Merge PDFs").click()
        expect(page.get_by_role("heading", name="Your file is ready")).to_be_visible(timeout=60000)
        with page.expect_download() as d: page.get_by_role("link", name="Download", exact=True).click()
        path = d.value.path(); assert open(path, "rb").read(5) == b"%PDF-"
        page.screenshot(path=f"{SHOTS}/merge-done.png")

    @step("reordering files moves them (button)")
    def _():
        page.goto(f"{BASE}/tools/merge-pdf")
        page.set_input_files("input[type=file]", [f"{FIX}/a.pdf", f"{FIX}/b.pdf"])
        page.get_by_role("button", name="Move a.pdf down").click()
        items = page.locator("ul[aria-label='Selected files'] li p.font-medium").all_inner_texts()
        assert items == ["b.pdf", "a.pdf"], items

    @step("merge with one file shows a clear message (no request sent)")
    def _():
        page.goto(f"{BASE}/tools/merge-pdf"); page.set_input_files("input[type=file]", f"{FIX}/a.pdf")
        page.get_by_role("button", name="Merge PDFs").click()
        expect(page.get_by_text("Add at least 2 files.")).to_be_visible()

    @step("wrong file type is rejected client-side with a readable message")
    def _():
        page.goto(f"{BASE}/tools/merge-pdf"); page.set_input_files("input[type=file]", f"{FIX}/photo.jpg")
        expect(page.get_by_role("alert")).to_contain_text("not a supported type")

    @step("server-side rejection of a disguised file is shown nicely")
    def _():
        page.goto(f"{BASE}/tools/merge-pdf")
        page.set_input_files("input[type=file]", [f"{FIX}/fake.pdf", f"{FIX}/a.pdf"])
        page.get_by_role("button", name="Merge PDFs").click()
        expect(page.get_by_role("alert")).to_contain_text("contents do not match", timeout=20000)

    @step("failed job shows the reason and lets you try again")
    def _():
        page.goto(f"{BASE}/tools/extract-pdf-pages"); page.set_input_files("input[type=file]", f"{FIX}/a.pdf")
        page.get_by_label("Pages to keep").fill("99")
        page.get_by_role("button", name="Extract pages").click()
        expect(page.get_by_role("alert")).to_contain_text("out of range", timeout=60000)
        page.get_by_label("Pages to keep").fill("1")
        page.get_by_role("button", name="Extract pages").click()
        expect(page.get_by_role("heading", name="Your file is ready")).to_be_visible(timeout=60000)

    @step("required option blocks submit with an inline message")
    def _():
        page.goto(f"{BASE}/tools/extract-pdf-pages"); page.set_input_files("input[type=file]", f"{FIX}/a.pdf")
        page.get_by_role("button", name="Extract pages").click()
        expect(page.get_by_text("Pages to keep is required")).to_be_visible()

    @step("image compress to 80 KB shows before/after and a preview")
    def _():
        page.goto(f"{BASE}/tools/compress-image"); page.set_input_files("input[type=file]", f"{FIX}/photo.jpg")
        page.get_by_label("Target size (KB), optional").fill("80")
        page.get_by_role("button", name="Compress").click()
        expect(page.get_by_role("heading", name="Your file is ready")).to_be_visible(timeout=60000)
        expect(page.get_by_text(re.compile(r"\d+% smaller"))).to_be_visible()
        expect(page.get_by_alt_text("Preview of the result")).to_be_visible()
        page.screenshot(path=f"{SHOTS}/compress-done.png")

    @step("QR generator: no file needed, options switch with type, result previews")
    def _():
        page.goto(f"{BASE}/tools/qr-code-generator")
        expect(page.get_by_label("Content")).to_be_visible()
        page.get_by_label("QR code type").select_option("wifi")
        expect(page.get_by_label("Network name (SSID)")).to_be_visible(); expect(page.get_by_label("Content")).to_have_count(0)
        page.get_by_label("QR code type").select_option("url")
        page.get_by_label("Content").fill("https://example.com/hello")
        page.locator("summary", has_text="Appearance").click()
        page.get_by_label("Foreground colour").fill("#0b3d91")
        page.get_by_role("button", name="Create QR code").click()
        expect(page.get_by_role("heading", name="Your file is ready")).to_be_visible(timeout=60000)
        expect(page.get_by_alt_text("Preview of the result")).to_be_visible()
        page.screenshot(path=f"{SHOTS}/qr-done.png")

    @step("QR scan: link shown as text with Open link button, never opened automatically")
    def _():
        # make a QR with the API-backed UI, then download and scan it through the UI
        page.goto(f"{BASE}/tools/qr-code-generator"); page.get_by_label("Content").fill("https://example.com/scan-me")
        page.get_by_role("button", name="Create QR code").click()
        expect(page.get_by_role("heading", name="Your file is ready")).to_be_visible(timeout=60000)
        with page.expect_download() as d: page.get_by_role("link", name="Download", exact=True).click()
        png = "/tmp/shots/downloaded-qr.png"; d.value.save_as(png)
        page.goto(f"{BASE}/tools/qr-code-scanner"); page.set_input_files("input[type=file]", png)
        popups = []; ctx.on("page", lambda pg: popups.append(pg))
        page.get_by_role("button", name="Scan", exact=True).click()
        expect(page.get_by_text("https://example.com/scan-me").first).to_be_visible(timeout=60000)
        expect(page.get_by_role("link", name="Open link")).to_have_attribute("rel", re.compile("noopener"))
        assert not popups, "a page was opened automatically"
        page.screenshot(path=f"{SHOTS}/scan-done.png")

    @step("barcode generator shows the added check digit")
    def _():
        page.goto(f"{BASE}/tools/barcode-generator"); page.get_by_label("Barcode type").select_option("ean13")
        page.get_by_label("Data").fill("590123412345"); page.get_by_role("button", name="Create barcode").click()
        expect(page.get_by_text("5901234123457")).to_be_visible(timeout=60000)
        expect(page.get_by_text(re.compile("GS1")).first).to_be_visible()

    @step("coming-soon tool is clearly marked, has no uploader, and is noindex")
    def _():
        page.goto(f"{BASE}/tools/image-remove-background")
        expect(page.get_by_text("is not available yet")).to_be_visible(); expect(page.locator("input[type=file]")).to_have_count(0)
        assert page.locator("meta[name=robots]").get_attribute("content").startswith("noindex")

    @step("available tool pages set title, canonical and JSON-LD")
    def _():
        page.goto(f"{BASE}/tools/merge-pdf"); expect(page).to_have_title(re.compile("Merge PDF online"))
        assert page.locator("link[rel=canonical]").get_attribute("href").endswith("/tools/merge-pdf")
        assert '"WebApplication"' in page.locator("#ld-json").inner_text()
        assert page.locator("meta[name=robots]").get_attribute("content").startswith("index")

    @step("home drop zone suggests tools and hands the file over")
    def _():
        page.goto(BASE); page.set_input_files("#home-file", f"{FIX}/photo.jpg")
        page.get_by_role("button", name="Compress image").click()
        page.wait_for_url(re.compile("/tools/compress-image")); expect(page.get_by_text("photo.jpg")).to_be_visible()

    @step("all-tools and category pages list tools; unknown routes show 404")
    def _():
        page.goto(f"{BASE}/tools"); expect(page.get_by_role("heading", name="PDF tools")).to_be_visible()
        page.goto(f"{BASE}/category/qr"); expect(page.get_by_text("QR code generator")).to_be_visible()
        page.goto(f"{BASE}/category/nope"); expect(page.get_by_text("We can’t find that page")).to_be_visible()
        page.goto(f"{BASE}/tools/does-not-exist"); expect(page.get_by_text("We can’t find that page")).to_be_visible()

    @step("delete my files now removes the job on the server")
    def _():
        page.goto(f"{BASE}/tools/reverse-pdf-pages"); page.set_input_files("input[type=file]", f"{FIX}/b.pdf")
        page.get_by_role("button", name="Reverse pages").click()
        expect(page.get_by_role("heading", name="Your file is ready")).to_be_visible(timeout=60000)
        href = page.get_by_role("link", name="Download", exact=True).get_attribute("href")
        page.get_by_role("button", name="Delete my files now").click()
        expect(page.get_by_role("heading", name="Your file is ready")).to_have_count(0, timeout=10000)  # reset happens after the DELETE completes
        st = ctx.request.get(BASE + href).status; assert st == 404, f"download after delete gave {st}"

    @step("keyboard: search combobox works with arrow keys and Enter")
    def _():
        page.goto(BASE); box = page.get_by_role("combobox"); box.fill("merge pdf"); box.press("ArrowDown"); box.press("Enter")
        page.wait_for_url(re.compile("/tools/"))

    @step("mobile layout: no horizontal scroll, menu opens")
    def _():
        m = b.new_context(viewport={"width": 390, "height": 800}); mp = m.new_page()
        for path in ["/", "/tools/merge-pdf", "/tools/qr-code-generator", "/tools"]:
            mp.goto(BASE + path); mp.wait_for_load_state("networkidle")
            sw = mp.evaluate("document.documentElement.scrollWidth"); assert sw <= 392, f"{path} scrollWidth={sw}"
        mp.goto(BASE); mp.get_by_role("button", name="Open menu").click(); expect(mp.get_by_role("navigation", name="Mobile")).to_be_visible()
        mp.screenshot(path=f"{SHOTS}/mobile-home.png"); mp.goto(BASE + "/tools/compress-image"); mp.screenshot(path=f"{SHOTS}/mobile-tool.png")
        m.close()

    @step("no console errors anywhere during the run")
    def _():
        real = [e for e in errors if "favicon" not in e and "Failed to load resource" not in e]
        assert not real, real[:3]

    b.close()
print(f"\n{passed} passed, {len(fails)} failed"); 
if fails: print("Failed:", "; ".join(fails)); sys.exit(1)
