import { savePassport, unlockPassport, hasPassport, deletePassport } from "./passport.js";
import { evaluate } from "./engine.js";
import { judge, reviewDataRequests, ALL_FIELDS } from "./firewall.js";
import { createReceiptKit } from "./receiptkit.js";
import { AgentNetwork, validateNetwork } from "./runtime/index.js";

export const receipts = createReceiptKit({ storageKey: "scholarbridge-receipts" });
const $ = (s) => document.querySelector(s);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const approved = new Set();              // origins approved in this tab session
const results = new Map();               // provider id -> result (never sent anywhere)
let profile = null, providers = [];

const showReceipts = () => receipts.render($("#receipts"));
const record = (r) => { receipts.record(r); showReceipts(); };
const say = (text) => { $("#status").textContent = text; };

export function currentProfile() { return profile; }
export function listProviders() { return providers.map(({ id, label }) => ({ id, label })); }

// One consent screen for everything. Refusing is the default and as easy as approving.
function ask({ title, body, rows = [], yes, no = "Don't allow", onYes }) {
  return new Promise((resolve) => {
    const d = el("dialog", undefined, "consent");
    d.append(el("h2", title), el("p", body));
    if (rows.length) {
      const dl = el("dl");
      for (const [k, v] of rows) dl.append(el("dt", k), el("dd", v));
      d.append(dl);
    }
    const bar = el("div", undefined, "buttons");
    const n = el("button", no, "secondary"), y = el("button", yes);
    n.onclick = () => { d.close(); d.remove(); resolve(false); };
    y.onclick = () => { onYes?.(); d.close(); d.remove(); resolve(true); };
    d.oncancel = () => { d.remove(); resolve(false); };
    bar.append(n, y); d.append(bar); document.body.append(d); d.showModal(); n.focus();
  });
}

const getJSON = async (url) => {
  const r = await fetch(url, { credentials: "omit", redirect: "error", referrerPolicy: "origin", signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  const text = await r.text();
  if (text.length > 200000) throw new Error("File is too large.");
  return JSON.parse(text);
};

// Load an exact named network and its rules from another origin, then validate both.
async function loadProvider(provider) {
  const url = new URL(provider.url);
  const name = decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() ?? "");
  const base = new URL("./", url).href;
  const manifest = await getJSON(new URL("agent-manifest.json", base).href);
  const entry = manifest.networks?.find((n) => n.name === name);
  if (!entry) throw new Error(`No network named "${name}" on that site.`);
  const file = new URL(entry.hocon, base);
  if (file.origin !== url.origin) throw new Error("The network file is on a different site.");
  const config = await getJSON(file.href);
  const checked = validateNetwork(new AgentNetwork(config, name));
  if (checked.errors.length) throw new Error(`Invalid agent network: ${checked.errors[0]}`);
  const rules = await getJSON(new URL("scholarship-rules.json", base).href);
  return { rules, agents: config.tools.length };
}

export async function checkProvider(id) {
  const provider = providers.find((p) => p.id === id);
  if (!provider) return;
  if (!profile) { say("Save or unlock your Passport first."); $("#passport").scrollIntoView(); return; }
  const origin = new URL(provider.url).origin;
  const who = { recipient: provider.label, origin };
  if (!approved.has(origin)) {
    const ok = await ask({ title: `Contact ${provider.label}?`, yes: "Allow for this session",
      body: "Your browser will download this site's public agent files and rules. None of your Passport is sent. The site will see an ordinary web request, such as your IP address.",
      rows: [["Address", origin], ["Purpose", "Check eligibility"]] });
    if (!ok) {
      record({ ...who, purpose: "Contact provider", withheld: ALL_FIELDS, decision: "Refused", outcome: "Nothing was fetched" });
      return;
    }
    approved.add(origin);
  }
  say(`Checking ${provider.label}…`);
  try {
    const { rules, agents } = await loadProvider(provider);
    const review = reviewDataRequests(rules);
    if (!review.ok) {
      results.set(id, { status: "blocked", reasons: [`This site asked for ${review.refused.join(", ")}. The policy does not allow that, so it was not evaluated.`] });
      record({ ...who, purpose: "Provider data request", requested: review.requested, withheld: ALL_FIELDS, decision: "Blocked", outcome: "Refused by the Privacy Firewall" });
    } else {
      const result = evaluate(rules, profile);
      results.set(id, { ...result, rules, agents });
      record({ ...who, purpose: "Check eligibility", withheld: ALL_FIELDS, decision: "Checked on this device", outcome: "Public files downloaded; result not sent" });
    }
    say(`${provider.label} checked.`);
  } catch (error) {
    results.set(id, { status: "error", reasons: [`Could not check this provider: ${error.message}`] });
    record({ ...who, purpose: "Check eligibility", withheld: ALL_FIELDS, decision: "Stopped", outcome: "Provider files could not be loaded or were invalid" });
    say("The check stopped with an error.");
  }
  renderProviders();
}

// Sends to the provider's inbox page with postMessage, targeted at exactly that origin.
function deliver(popup, origin, payload) {
  return new Promise((resolve) => {
    let sent = false;
    const done = (outcome) => { clearTimeout(timer); removeEventListener("message", onMessage); resolve(outcome); };
    const onMessage = (event) => {
      if (event.source !== popup || event.origin !== origin) return;
      if (event.data?.type === "sb-ready" && !sent) { sent = true; popup.postMessage({ type: "sb-interest", payload }, origin); }
      if (event.data?.type === "sb-received" && sent) done("received");
    };
    const timer = setTimeout(() => done(sent ? "unknown" : "not-sent"), 10000);
    addEventListener("message", onMessage);
  });
}

async function expressInterest(id) {
  const provider = providers.find((p) => p.id === id);
  const result = results.get(id);
  if (!profile || result?.status !== "eligible") return;
  if (!profile.name || !profile.email) { say("Add your name and email to the Passport first."); return; }
  const origin = new URL(provider.url).origin;
  const payload = { name: profile.name, email: profile.email, eligibility: `Says they meet the published criteria for ${result.rules.name}` };
  const fields = Object.keys(payload);
  if (!judge("interest", fields).ok) return;
  let popup = null;
  const ok = await ask({ title: `Share these with ${provider.label}?`, yes: "Share once",
    body: "Saying you meet the criteria also reveals something, for example that your income is within a limit. You cannot take this back after it is sent.",
    rows: [["Name", payload.name], ["Email", payload.email], ["Statement", payload.eligibility], ["Goes to", origin], ["Stays private", "marks, income, category, state, phone"]],
    onYes: () => { popup = window.open(new URL("inbox.html", new URL("./", provider.url)).href, "_blank", "popup,width=480,height=520"); } });
  const base = { recipient: provider.label, origin, purpose: "Express interest", requested: fields, withheld: ["marks", "income", "category", "state", "phone"] };
  if (!ok) { record({ ...base, withheld: ALL_FIELDS, decision: "Refused", outcome: "Nothing was sent" }); return; }
  if (!popup) { record({ ...base, decision: "Approved once", outcome: "Not sent: the browser blocked the window" }); say("Allow pop-ups and try again."); return; }
  const outcome = await deliver(popup, origin, payload);
  record({ ...base, shared: outcome === "received" ? fields : [], decision: "Approved once",
    outcome: { received: "Received by the demo inbox", unknown: "Outcome unknown. Do not resend without checking", "not-sent": "Not sent: the inbox did not open" }[outcome] });
  say(outcome === "received" ? "Sent. The other window shows exactly what arrived." : "Delivery did not complete. See the receipt.");
}

const BADGE = { eligible: "Eligible", "not-eligible": "Not eligible", blocked: "Blocked", "cannot-determine": "Cannot determine", error: "Error" };
function renderProviders() {
  $("#providers").replaceChildren(...providers.map((p) => {
    const card = el("article", undefined, "provider");
    const result = results.get(p.id);
    card.append(el("h3", p.label), el("p", new URL(p.url).origin, "origin"));
    if (result) {
      card.append(el("span", BADGE[result.status], `badge ${result.status}`));
      for (const reason of result.reasons) card.append(el("p", reason));
      if (result.rules) card.append(el("p", `${result.rules.amountText} · Rules updated ${result.rules.updated} · ${result.agents} agents loaded`, "origin"));
    }
    const check = el("button", result ? "Check again" : "Check eligibility");
    check.onclick = () => checkProvider(p.id);
    card.append(check);
    if (result?.status === "eligible") {
      const interest = el("button", "Express interest", "secondary");
      interest.onclick = () => expressInterest(p.id);
      card.append(interest);
    }
    return card;
  }));
}

function fill(data) { for (const [k, v] of Object.entries(data)) { const f = $(`#passport-form [name="${k}"]`); if (f) f.value = v; } }
function lock() { profile = null; results.clear(); approved.clear(); $("#passport-form").reset(); renderProviders(); say("Passport locked."); }

async function start() {
  providers = (await getJSON(new URL("providers.json", location.href).href)).providers;
  renderProviders(); showReceipts();
  if (await hasPassport()) say("You have a saved Passport. Enter your passphrase and choose Unlock.");
  const form = $("#passport-form"), pass = $("#passphrase");
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (pass.value.length < 8) { say("Use a passphrase of at least 8 characters."); return; }
    const data = Object.fromEntries(new FormData(form));
    await savePassport(data, pass.value);
    profile = data; results.clear(); pass.value = ""; renderProviders();
    say("Passport saved and encrypted on this device.");
  };
  $("#unlock").onclick = async () => {
    try {
      const data = await unlockPassport(pass.value);
      if (!data) { say("No saved Passport on this device."); return; }
      profile = data; fill(data); pass.value = ""; say("Passport unlocked.");
    } catch { say("That passphrase did not work."); }
  };
  $("#lock").onclick = lock;
  $("#delete").onclick = async () => {
    if (!(await ask({ title: "Delete your Passport?", body: "This removes it from this browser. Receipts are kept until you clear them.", yes: "Delete", no: "Keep it" }))) return;
    await deletePassport(); lock(); say("Passport deleted.");
  };
  $("#demo").onclick = () => { fill({ name: "Asha Demo", email: "asha@example.com", phone: "9000000000", marks: 88, income: 150000, state: "Rajasthan", category: "General" }); pass.value = "demo-passphrase"; say("Fictional student filled in. Choose Save."); };
  $("#revoke").onclick = () => { approved.clear(); say("Site approvals cleared. You will be asked again."); };
  $("#export").onclick = () => {
    const a = el("a"); a.href = URL.createObjectURL(new Blob([receipts.exportJSON()], { type: "application/json" }));
    a.download = "scholarbridge-receipts.json"; a.click(); URL.revokeObjectURL(a.href);
  };
  $("#clear").onclick = () => { receipts.clear(); showReceipts(); };
}
export const ready = start().catch((e) => { say(`The page could not start: ${e.message}`); throw e; });
