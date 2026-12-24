// Full journey in Chrome, with the AI provider replaced by a script. Run: node run.mjs, then node tests/e2e.mjs
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
let chromium;
try { ({ chromium } = await import("playwright")); } catch { ({ chromium } = await import(`${process.env.PLAYWRIGHT_DIR}/index.mjs`)); }
const APP = "http://127.0.0.1:8080/";
mkdirSync("screenshots", { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHANNEL });
const context = await browser.newContext({ viewport: { width: 1200, height: 900 } });
const sent = [], modelBodies = [], errors = [];
context.on("request", (r) => sent.push({ url: r.url(), body: r.postData() ?? "", headers: r.headers() }));
const page = await context.newPage();
page.on("pageerror", (e) => errors.push(e.message));
const click = (name, scope = page) => scope.getByRole("button", { name, exact: true }).click();
const card = (name) => page.locator(".provider", { hasText: name });
await page.goto(APP);
await click("Use demo student"); await click("Save");
await page.getByText("Passport saved and encrypted").waitFor();
await page.screenshot({ path: "screenshots/1-passport.png" });
assert.equal(sent.filter((r) => /:808[123]\//.test(r.url)).length, 0, "no provider contact before consent");

// refuse first
await click("Check eligibility", card("Demo Merit Award")); await click("Don't allow");
assert.equal(sent.filter((r) => r.url.includes(":8081/")).length, 0, "refusal fetches nothing");

for (const [name, badge] of [["Demo Merit Award", "Eligible"], ["Demo Support Grant", "Eligible"], ["QuickCash Demo Grant", "Blocked"]]) {
  await card(name).getByRole("button", { name: /Check/ }).click();
  await click("Allow for this session");
  await card(name).locator(".badge", { hasText: badge }).waitFor();
}
await page.locator("#providers").screenshot({ path: "screenshots/2-results.png" });

await click("Express interest", card("Demo Support Grant"));
await page.screenshot({ path: "screenshots/3-consent.png" });
const [popup] = await Promise.all([context.waitForEvent("page"), click("Share once")]);
await popup.getByText("This is everything that arrived").waitFor();
const arrived = await popup.locator("#got").innerText();
assert.ok(arrived.includes("asha@example.com") && !/150000|9000000000|Rajasthan/.test(arrived));
await popup.screenshot({ path: "screenshots/4-provider-received.png" });
await page.getByText("Received by the demo inbox").waitFor();
await page.locator("#receipts").screenshot({ path: "screenshots/5-receipts.png" });

// assistant: scripted model, real runtime, real peer network on another origin
const chunk = (delta, finish = null) => `data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
await context.route("https://api.otari.ai/**", async (route) => {
  const req = route.request();
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  if (req.method() !== "POST") return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ data: [{ id: "alibaba/qwen3.8-flash" }] }) });
  const body = req.postDataJSON(); modelBodies.push(req.postData());
  const tools = (body.tools ?? []).map((t) => t.function.name);
  const answered = body.messages.at(-1).role === "tool";
  const next = !answered && (tools.includes("explainer") ? "explainer" : tools.find((t) => t === "demo_merit_award") ?? tools.find((t) => t === "rules_reader"));
  const out = next
    ? chunk({ tool_calls: [{ index: 0, id: `call_${modelBodies.length}`, type: "function", function: { name: next, arguments: JSON.stringify({ request: "Who is this award for?" }) } }] }) + chunk({}, "tool_calls")
    : chunk({ content: "The Demo Merit Award is a fictional award for Rajasthan students with 80% marks or more." }) + chunk({}, "stop");
  await route.fulfill({ status: 200, headers: cors, contentType: "text/event-stream", body: out + "data: [DONE]\n\n" });
});
await page.locator("#ns-key").fill("otk_test_not_a_real_key");
await page.locator("#ns-apply").click();
await page.waitForTimeout(2500);
await page.locator("#ns-input").fill("Who is the Demo Merit Award for?");
await page.locator("#ns-input").press("Enter");
await page.locator(".ns-consent").waitFor();
await page.locator("#agent-app").screenshot({ path: "screenshots/6-agent-consent.png" });
await page.locator(".ns-consent").getByRole("button", { name: /^Allow/ }).first().click();
await page.locator("#agent-app").getByText("fictional award for Rajasthan").first().waitFor({ timeout: 20000 });
await page.screenshot({ path: "screenshots/7-full-page.png", fullPage: true });

// nothing private on the network, ever
for (const r of sent) {
  assert.ok(!/asha@example|Asha Demo|9000000000|150000/.test(r.url + r.body), `private value in request to ${r.url}`);
  if (/:808[123]\//.test(r.url)) assert.ok(!r.headers.authorization, "key sent to a provider");
}
for (const b of modelBodies) assert.ok(!/asha@example|Asha Demo|9000000000|150000/.test(b), "private value sent to the model");
assert.ok(modelBodies.length >= 3, "peer network ran");
assert.deepEqual(errors, []);
await browser.close();
console.log(`PASS: ${sent.length} requests inspected, ${modelBodies.length} scripted model calls`);
