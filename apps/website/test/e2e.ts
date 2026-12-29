/**
 * Drives the home page example in a real browser.
 *
 *   pnpm --filter @fathom-fly/website dev -- --port 5199
 *   node apps/website/test/e2e.ts [http://localhost:5199] [screenshot-dir]
 */
import assert from "node:assert/strict"
import { chromium, type Page } from "playwright"
import { GALLERY } from "../src/gallery.ts"

const base = process.argv[2] ?? "http://localhost:5199"
const shots = process.argv[3]
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const errors: string[] = []
page.on("pageerror", (error) => errors.push(error.message))
page.on("console", (message) => {
  if (message.type() === "error" || message.type() === "warning") errors.push(`${message.type()}: ${message.text()}`)
})

const viewer = page.locator(".demo-viewer .fathom")
const crumbs = () => viewer.locator(".fathom-crumbs button").allTextContents()
const node = (id: string) => viewer.locator(`.fathom-node[data-id="${id}"]`)
const scale = async () => Number.parseInt((await viewer.locator('[aria-label="Fit diagram"]').textContent()) ?? "", 10)
const settle = (target: Page = page) => target.waitForTimeout(700)
const shot = async (name: string, target: Page = page) => {
  if (shots) await target.screenshot({ path: `${shots}/${name}.png` })
}
let step = "start"
const check = async (name: string, run: () => Promise<void>) => {
  step = name
  await run()
  console.log(`ok - ${name}`)
}

try {
  await page.goto(base)
  await viewer.locator("svg").waitFor()
  await settle()

  await check("renders the root with marked nodes", async () => {
    assert.deepEqual(await crumbs(), ["Infrastructure"])
    assert.equal(await viewer.locator(".fathom-node").count(), 4)
    assert.equal(await viewer.locator(".fathom-badge-dive").count(), 2)
    assert.equal(await viewer.locator(".fathom-badge-info").count(), 2)
    // Nodes are colored by kind: the visitor is the one plain node.
    assert.equal(await viewer.locator(".fathom-kind-dive").count(), 2)
    assert.equal(await viewer.locator(".fathom-kind-info").count(), 2)
    assert.equal(await viewer.locator(".fathom-kind-plain").count(), 1)
    const fills = await viewer.locator(".fathom-content").evaluate((el) =>
      ["web", "api", "visitor"].map((id) => getComputedStyle(el.querySelector(`[data-id="${id}"] .fathom-fill`)!).fill),
    )
    assert.equal(new Set(fills).size, 3, `dive, info and plain nodes have different fills (${fills.join(" ")})`)
    await shot("1-root")
  })

  await check("an info node opens a note with rendered markdown", async () => {
    await node("api").click()
    const popover = viewer.locator(".fathom-popover")
    await popover.waitFor()
    assert.equal(await popover.locator("li").count(), 2)
    assert.equal(await popover.locator("code").textContent(), "db")
    await shot("2-info")
    await page.keyboard.press("Escape")
    await popover.waitFor({ state: "detached" })
    assert.deepEqual(await crumbs(), ["Infrastructure"])
  })

  await check("clicking a dive node opens the nested diagram", async () => {
    await node("db").click()
    await viewer.locator('.fathom-content svg[aria-roledescription="er"]').waitFor()
    await settle()
    assert.deepEqual(await crumbs(), ["Infrastructure", "Database schema"])
    assert.equal(await page.locator(".demo-source figcaption").textContent(), "db/fathom.mmd")
    await shot("3-db")
  })

  await check("Escape surfaces and returns focus to the node", async () => {
    await page.keyboard.press("Escape")
    await viewer.locator(".fathom-content svg.mermaid-flowchart").waitFor()
    await settle()
    assert.deepEqual(await crumbs(), ["Infrastructure"])
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("data-id")), "db")
  })

  await check("keyboard: Tab to a node, Enter dives, two levels deep", async () => {
    await viewer.locator(".fathom-stage").focus()
    await page.keyboard.press("Tab")
    const first = await page.evaluate(() => document.activeElement?.getAttribute("data-id"))
    assert.ok(first, "Tab should focus a node")
    await node("web").focus()
    await page.keyboard.press("Enter")
    await viewer.locator('.fathom-node[data-id="checkout"]').waitFor()
    await settle()
    assert.deepEqual(await crumbs(), ["Infrastructure", "Page map"])
    await node("checkout").focus()
    await page.keyboard.press("Enter")
    await viewer.locator(".fathom-content svg.statediagram").waitFor()
    await settle()
    assert.deepEqual(await crumbs(), ["Infrastructure", "Page map", "Checkout page"])
    await shot("4-state")
  })

  await check("a breadcrumb jumps straight back to the root", async () => {
    await viewer.locator(".fathom-crumbs button", { hasText: "Infrastructure" }).click()
    await viewer.locator(".fathom-content svg.mermaid-flowchart").waitFor()
    await settle()
    assert.deepEqual(await crumbs(), ["Infrastructure"])
  })

  await check("keys and wheel zoom and pan", async () => {
    await viewer.locator(".fathom-stage").focus()
    const fit = await scale()
    await page.keyboard.press("+")
    await settle()
    assert.ok((await scale()) > fit, "+ zooms in")
    const before = await viewer.locator(".fathom-content").evaluate((el) => el.style.transform)
    await page.keyboard.press("ArrowRight")
    await settle()
    assert.notEqual(await viewer.locator(".fathom-content").evaluate((el) => el.style.transform), before)
    await page.keyboard.press("0")
    await settle()
    assert.equal(await scale(), fit)
    const box = (await viewer.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(0, -240)
    await settle()
    assert.ok((await scale()) > fit, "wheel zooms in")
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2 + 40, { steps: 4 })
    await page.mouse.up()
    assert.deepEqual(await crumbs(), ["Infrastructure"], "a drag is not a click")
    await page.keyboard.press("?")
    await viewer.locator(".fathom-help").waitFor()
    await page.keyboard.press("Escape")
    await viewer.locator(".fathom-help").waitFor({ state: "detached" })
  })

  await check("a badge sits on the outline, at the right-hand point of a diamond", async () => {
    const repo = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    await repo.goto(`${base}/fathom/#opencode/http`)
    await repo.locator(".fathom[data-status=ready] .fathom-node").first().waitFor()
    await settle(repo)
    const offset = await repo.evaluate(() => {
      const node = document.querySelector('.fathom-node[data-id="host"]')!
      const shape = node.querySelector(".fathom-fill")!.getBoundingClientRect()
      const badge = node.querySelector(".fathom-badge circle")!.getBoundingClientRect()
      return { x: badge.left + badge.width / 2 - shape.right, y: badge.top + badge.height / 2 - (shape.top + shape.height / 2) }
    })
    assert.ok(Math.abs(offset.x) < 2 && Math.abs(offset.y) < 2, `badge is ${offset.x}, ${offset.y} from the right-hand point`)
    await repo.close()
  })

  await check("the second example is not software, and switching returns to the top", async () => {
    await page.goto(base)
    await node("db").click()
    await viewer.locator('.fathom-content svg[aria-roledescription="er"]').waitFor()
    await settle()
    await page.locator(".demo-tabs button", { hasText: "A bakery" }).click()
    await node("oven").waitFor()
    await settle()
    assert.deepEqual(await crumbs(), ["A bakery"])
    assert.equal(await page.locator(".demo-source figcaption").textContent(), "fathom.mmd")
    assert.match((await page.locator(".demo-source code").textContent()) ?? "", /Proofing room/)
    await node("oven").click()
    await viewer.locator(".fathom-content svg.mermaid-state").waitFor()
    await settle()
    assert.deepEqual(await crumbs(), ["A bakery", "The deck oven"])
    await shot("bakery-oven")
    await page.keyboard.press("Escape")
    await node("shop").waitFor()
    await settle()
    await shot("bakery")
    await page.locator(".demo-tabs button", { hasText: "A web app" }).click()
    await node("db").waitFor()
    assert.deepEqual(await crumbs(), ["Infrastructure"])
  })

  await check("the repo page deep-links through the URL hash", async () => {
    const repo = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    repo.on("pageerror", (error) => errors.push(error.message))
    await repo.goto(`${base}/fathom/`)
    await repo.locator(".fathom-content svg").waitFor()
    await settle(repo)
    assert.equal(await repo.locator(".fathom-crumbs button").count(), 1)
    const size = (await repo.locator(".fathom").boundingBox())!
    assert.ok(size.width > 1000 && size.height > 600, `the viewer fills the page (${size.width}x${size.height})`)
    await shot("5-repo", repo)
    const dive = repo.locator(".fathom-node:has(.fathom-badge-dive)").first()
    assert.ok(await dive.count(), "the repo's root diagram has somewhere to dive")
    {
      const id = await dive.getAttribute("data-id")
      await dive.click()
      await repo.waitForFunction(() => document.querySelectorAll(".fathom-crumbs button").length === 2)
      assert.equal(new URL(repo.url()).hash, `#${id}`)
      await repo.reload()
      await repo.waitForFunction(() => document.querySelectorAll(".fathom-crumbs button").length === 2)
      await repo.goBack()
      await repo.waitForFunction(() => document.querySelectorAll(".fathom-crumbs button").length === 1)
    }
    await repo.close()
  })

  await check("the examples page lists every example, and each place to start exists", async () => {
    const list = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    list.on("pageerror", (error) => errors.push(error.message))
    list.on("console", (message) => {
      if (message.type() === "error" || message.type() === "warning") errors.push(`${message.type()}: ${message.text()}`)
    })
    await list.goto(`${base}/examples/`)
    assert.deepEqual(await list.locator(".example h2").allTextContents(), Object.values(GALLERY).map((example) => example.name))
    const unreviewed = Object.values(GALLERY).filter((example) => !example.reviewed)
    assert.equal(await list.locator(".example", { hasText: "have not been reviewed by the maintainers" }).count(), unreviewed.length)
    await shot("6-examples", list)
    const links = await list.locator(".example li a").evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href))
    assert.equal(links.length, Object.values(GALLERY).flatMap((example) => example.starts).length)
    for (const link of links) {
      const depth = new URL(link).hash.split("/").length + 1
      // A page of its own, since going between two hashes on one page does not load it again.
      const target = await browser.newPage({ viewport: { width: 1280, height: 800 } })
      target.on("pageerror", (error) => errors.push(error.message))
      await target.goto(link)
      await target.locator(".fathom[data-status=ready] .fathom-content svg").waitFor()
      // The viewer stops at the first id that is not a dive, so a stale link would be shallower.
      assert.equal(await target.locator(".fathom-crumbs button").count(), depth, `${link} opens ${depth} levels deep`)
      await target.close()
    }
    await list.locator(".example .cta").first().click()
    await list.locator('.fathom-node[data-id="pager"]').waitFor()
    assert.deepEqual(await list.locator(".fathom-crumbs button").allTextContents(), ["SQLite"])
    await list.close()
  })

  assert.deepEqual(errors, [], "no page errors or console warnings")
  console.log("all passed")
} catch (error) {
  await shot("failure")
  console.error(`FAILED at: ${step}`)
  console.error(error)
  if (errors.length) console.error("page errors:", errors)
  process.exitCode = 1
} finally {
  await browser.close()
}
