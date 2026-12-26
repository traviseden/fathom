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

  // With a diff, the viewer colors what changed and can flip to the earlier version.
  await page.goto(`${base}/?diff`)
  await viewer.locator(".fathom-content svg .fathom-diff").first().waitFor()
  const marks = () =>
    viewer.locator(".fathom-content svg").evaluate((svg) =>
      [...svg.querySelectorAll("[data-ast].fathom-diff")].map((el) => `${el.getAttribute("data-ast")} ${[...el.classList].find((name) => /^fathom-diff-(added|removed|changed)$/.test(name))}`).sort(),
    )
  assert.deepEqual(await marks(), ["e:a>b fathom-diff-changed", "e:b>fresh fathom-diff-added", "n:a fathom-diff-changed", "n:b fathom-diff-changed", "n:fresh fathom-diff-added"])
  assert.equal(await viewer.locator(".fathom-halo").count(), 3)
  assert.equal(await viewer.locator('.fathom-node[data-id="b"].fathom-dirty').count(), 1, "the dive node leads to a change")
  assert.equal(await viewer.locator(".fathom-crumbs .fathom-dot").count(), 1)
  assert.equal(await viewer.locator(".fathom-tally").textContent(), "+2−2~3")
  assert.equal(await viewer.locator(".fathom-changes-list").count(), 0, "the list starts closed")
  await viewer.locator(".fathom-tally").click()
  const lines = await viewer.locator(".fathom-changes-list li").allTextContents()
  assert.deepEqual(lines.slice(0, 2), ["+ node fresh", "- node gone"])
  assert.equal(await viewer.locator(".fathom-changes-list .fathom-line-removed").count(), 2)

  // The menu offers other comparisons, and tells the host which one was picked.
  assert.deepEqual(await viewer.locator(".fathom-changes select optgroup").evaluateAll((groups) => groups.map((group) => (group as HTMLOptGroupElement).label)), ["Working tree", "One commit"])
  await viewer.locator(".fathom-changes select").selectOption("commit=abc")
  assert.equal(await viewer.getAttribute("data-chosen"), "commit=abc")

  // Before: the earlier drawing, with what was removed.
  await viewer.locator(".fathom-changes-bar button", { hasText: "Before" }).click()
  await viewer.locator(".fathom-content svg .fathom-diff-removed").first().waitFor()
  assert.deepEqual(await marks(), ["e:a>b fathom-diff-changed", "e:a>gone fathom-diff-removed", "n:a fathom-diff-changed", "n:b fathom-diff-changed", "n:gone fathom-diff-removed"])
  await viewer.locator(".fathom-stage").focus()
  await page.keyboard.press("b")
  await viewer.locator(".fathom-content svg .fathom-diff-added").first().waitFor()

  // Diving keeps the mode: the inner diagram gained a message.
  await viewer.locator('.fathom-node[data-id="b"]').click()
  await viewer.locator(".fathom-content svg.mermaid-sequence .fathom-diff-added").first().waitFor()
  assert.deepEqual(await marks(), ["m:api>web fathom-diff-added", "p:api fathom-diff-changed"])
  await page.waitForTimeout(600)

  // d turns the marks off and on.
  await viewer.locator(".fathom-stage").focus()
  await page.keyboard.press("d")
  await viewer.locator(".fathom-content svg .fathom-diff").first().waitFor({ state: "detached" })
  assert.equal(await viewer.locator(".fathom-changes-list").count(), 0)
  assert.equal(await viewer.locator(".fathom-changes-bar button").first().getAttribute("aria-pressed"), "false")
  await page.keyboard.press("d")
  await viewer.locator(".fathom-content svg .fathom-diff").first().waitFor()

  // Without changes there is no changes panel.
  await page.evaluate(() => (document.querySelector("fathom-viewer")!.diff = undefined))
  await viewer.locator(".fathom-changes").waitFor({ state: "detached" })
  await viewer.locator(".fathom-content svg .fathom-diff").first().waitFor({ state: "detached" })

  assert.deepEqual(errors, [], "no page errors or console warnings")
  console.log("all passed")
} catch (error) {
  console.error(error)
  if (errors.length) console.error("page errors:", errors)
  process.exitCode = 1
} finally {
  await browser.close()
}
