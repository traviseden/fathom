/**
 * Drives the custom element's demo page in a real browser.
 *
 *   pnpm --filter @fathom-fly/element exec vite --port 5198
 *   node packages/element/test/e2e.ts [http://localhost:5198]
 */
import assert from "node:assert/strict"
import { chromium } from "playwright"

const base = process.argv[2] ?? "http://localhost:5198"
const browser = await chromium.launch()
const page = await browser.newPage()
const errors: string[] = []
page.on("pageerror", (error) => errors.push(error.message))
page.on("console", (message) => {
  if (message.type() === "error" || message.type() === "warning") errors.push(`${message.type()}: ${message.text()}`)
})

try {
  await page.goto(base)
  // Playwright locators pierce open shadow roots.
  const viewer = page.locator("fathom-viewer")
  await viewer.locator(".fathom-content svg").waitFor()
  assert.equal(await page.evaluate(() => document.querySelector(".fathom")), null, "renders inside the shadow root")
  assert.equal(await viewer.locator(".fathom-crumbs").evaluate((el) => getComputedStyle(el).position), "absolute", "styles reach the shadow root")
  assert.equal(await page.title(), "fathom.mmd")

  await viewer.locator('.fathom-node[data-id="b"]').click()
  await viewer.locator(".fathom-content svg.mermaid-sequence").waitFor()
  await page.waitForTimeout(600)
  assert.equal(await page.title(), "fathom.mmd > inner/fathom.mmd")
  assert.deepEqual(await page.evaluate(() => document.querySelector("fathom-viewer")!.trail), ["b"])

  // A new loader refreshes in place: same position, and an unchanged diagram is not redrawn.
  const before = await viewer.locator(".fathom-content svg").getAttribute("id")
  await page.evaluate(() => {
    const el = document.querySelector("fathom-viewer")!
    const load = el.load!
    el.load = (path) => load(path)
  })
  await page.waitForTimeout(500)
  assert.deepEqual(await page.evaluate(() => document.querySelector("fathom-viewer")!.trail), ["b"])
  assert.equal(await viewer.locator(".fathom-content svg").getAttribute("id"), before)

  // A sequence participant is a node too. Click its box: the middle of the group is the thin lifeline.
  assert.equal(await viewer.locator('.fathom-node[data-id="api"]').getAttribute("aria-label"), "API: show note")
  await viewer.locator('.fathom-node[data-id="api"] .actor-top').click()
  assert.match((await viewer.locator(".fathom-popover").textContent()) ?? "", /50 ms/)
  await page.keyboard.press("Escape")
  await page.keyboard.press("Escape")
  await viewer.locator(".fathom-content svg.mermaid-flowchart").waitFor()

  // A new loader keeps a position reached by clicking, even though the trail property was never set to it.
  await viewer.locator('.fathom-node[data-id="b"]').click()
  await viewer.locator(".fathom-content svg.mermaid-sequence").waitFor()
  await page.waitForTimeout(600)
  await page.evaluate(() => {
    const el = document.querySelector("fathom-viewer")!
    const load = el.load!
    el.load = (path) => load(path)
  })
  await page.waitForTimeout(500)
  assert.deepEqual(await page.evaluate(() => document.querySelector("fathom-viewer")!.trail), ["b"])
  await page.keyboard.press("Escape")
  await viewer.locator(".fathom-content svg.mermaid-flowchart").waitFor()

  // Setting the trail property navigates.
  await page.evaluate(() => (document.querySelector("fathom-viewer")!.trail = ["b"]))
  await viewer.locator(".fathom-content svg.mermaid-sequence").waitFor()

  assert.deepEqual(errors, [], "no page errors or console warnings")
  console.log("all passed")
} catch (error) {
  console.error(error)
  if (errors.length) console.error("page errors:", errors)
  process.exitCode = 1
} finally {
  await browser.close()
}
