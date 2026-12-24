import { ready, receipts, currentProfile } from "./app.js";
import { leaksPrivateValue, ALL_FIELDS } from "./firewall.js";

const status = document.querySelector("#assistant-status");
try {
  await ready;
  const { boot } = await import("./runtime/index.js");
  const base = new URL("./", import.meta.url).href;
  const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
  const runtimeConsent = engine.onConsent;
  engine.onConsent = async (info) => {
    const leaked = leaksPrivateValue(info.requestText, currentProfile());
    const common = { recipient: info.peerLabel, origin: info.peerOrigin, purpose: "Ask a provider's agent", requested: ["typed question"] };
    let answer = "decline";
    if (!leaked.length) answer = await runtimeConsent(info);
    receipts.record({ ...common, shared: answer === "decline" ? [] : ["question text"], withheld: ALL_FIELDS,
      decision: leaked.length ? "Blocked" : answer === "decline" ? "Refused" : answer === "always" ? "Approved for this page" : "Approved once",
      outcome: leaked.length ? `The question contained your ${leaked.join(", ")}` : answer === "decline" ? "Nothing was sent" : "The provider's agent runs in this browser" });
    receipts.render(document.querySelector("#receipts"));
    // "Always" would skip the check above on later questions, so allow one call at a time.
    return answer === "always" ? "allow" : answer;
  };
  status.textContent = "The assistant needs your own AI provider key (AI model settings below). Eligibility checks work without it.";
} catch (error) {
  status.textContent = "The assistant could not load. Eligibility checks still work.";
  console.error(error);
}
