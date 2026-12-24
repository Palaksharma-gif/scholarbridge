import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluate } from "../src/app/engine.js";
import { judge, reviewDataRequests, leaksPrivateValue } from "../src/app/firewall.js";
import { createReceiptKit } from "../receiptkit/receiptkit.js";

const doc = (rules, extra = {}) => ({ version: 1, expires: "2099-01-01", rules, ...extra });
const asha = { name: "Asha Demo", email: "asha@example.com", phone: "9000000000", marks: "88", income: "150000", state: "Rajasthan" };

test("rules: boundaries", () => {
  const merit = doc([{ field: "marks", op: "gte", value: 80 }]);
  for (const [marks, want] of [["80", "eligible"], ["79.99", "not-eligible"], ["0", "not-eligible"]]) assert.equal(evaluate(merit, { marks }).status, want);
  const grant = doc([{ field: "income", op: "lte", value: 200000 }]);
  assert.equal(evaluate(grant, { income: "200000" }).status, "eligible");
  assert.equal(evaluate(grant, { income: "200001" }).status, "not-eligible");
  assert.equal(evaluate(doc([{ field: "state", op: "eq", value: "Rajasthan" }]), { state: " rajasthan " }).status, "eligible");
});
test("rules: unsure is never 'not eligible'", () => {
  const rule = { field: "marks", op: "gte", value: 80 };
  for (const d of [doc([{ ...rule, op: "script" }]), doc([{ ...rule, field: "phone" }]), doc([{ ...rule, value: "80" }]), doc([]), doc([rule], { expires: "2000-01-01" })])
    assert.equal(evaluate(d, asha).status, "cannot-determine");
  assert.equal(evaluate(doc([rule]), {}).status, "cannot-determine");
});
test("firewall denies by default", () => {
  assert.equal(judge("check", []).ok, true);
  assert.equal(judge("check", ["marks"]).ok, false);
  assert.equal(judge("interest", ["name", "email", "eligibility"]).ok, true);
  assert.deepEqual(judge("interest", ["name", "phone"]).refused, ["phone"]);
  assert.equal(judge("marketing", []).ok, false);
  assert.equal(judge("check", "phone").ok, false);
  assert.deepEqual(reviewDataRequests({ data_requests: [{ purpose: "check", fields: ["phone", "income"] }] }).refused, ["phone", "income"]);
});
test("private values are caught in outgoing questions", () => {
  assert.deepEqual(leaksPrivateValue("income 1,50,000 ok?", asha), ["income"]);
  assert.deepEqual(leaksPrivateValue("Who is this award for?", asha), []);
});
test("receipts record and clear", () => {
  const data = new Map();
  const kit = createReceiptKit({ storage: { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) } });
  kit.record({ recipient: "x", origin: "y", purpose: "z", decision: "Refused", outcome: "Nothing was sent" });
  assert.equal(kit.list().length, 1);
  kit.clear();
  assert.equal(kit.list().length, 0);
});
