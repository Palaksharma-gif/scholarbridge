// Deterministic eligibility. No AI and no network. Provider rules are data, never code.
export const RULE_FIELDS = ["marks", "income", "state", "category"];
const OPS = {
  gte: (a, b) => typeof b === "number" && Number(a) >= b,
  lte: (a, b) => typeof b === "number" && Number(a) <= b,
  eq: (a, b) => typeof b === "string" && String(a).trim().toLowerCase() === b.trim().toLowerCase(),
  in: (a, b) => Array.isArray(b) && b.some((v) => OPS.eq(a, String(v))),
};
const LABEL = { marks: "marks", income: "family income", state: "state", category: "category" };
const describe = ({ field, op, value }) => {
  const v = field === "income" ? `₹${Number(value).toLocaleString("en-IN")}` : field === "marks" ? `${value}%` : [value].flat().join(", ");
  return { gte: `${LABEL[field]} of at least ${v}`, lte: `${LABEL[field]} of at most ${v}`,
    eq: `${LABEL[field]}: ${v}`, in: `${LABEL[field]} one of: ${v}` }[op];
};
const unknown = (reason) => ({ status: "cannot-determine", reasons: [reason], used: [] });

export function evaluate(doc, profile, today = new Date().toISOString().slice(0, 10)) {
  if (doc?.version !== 1 || !Array.isArray(doc.rules) || !doc.rules.length || doc.rules.length > 20) return unknown("The rules file is not in a supported format.");
  if (typeof doc.expires !== "string" || doc.expires < today) return unknown("These rules have expired or have no expiry date.");
  const failed = [], passed = [], used = [];
  for (const rule of doc.rules) {
    if (!RULE_FIELDS.includes(rule?.field) || !Object.hasOwn(OPS, rule.op)) return unknown("The rules use a condition this version does not understand.");
    const valid = ["gte", "lte"].includes(rule.op) ? typeof rule.value === "number" : rule.op === "eq" ? typeof rule.value === "string" : Array.isArray(rule.value);
    if (!valid) return unknown("A rule has an invalid value.");
    const mine = profile?.[rule.field];
    if (mine === undefined || mine === null || mine === "") return unknown(`Your Passport has no ${LABEL[rule.field]}.`);
    used.push(rule.field);
    (OPS[rule.op](mine, rule.value) ? passed : failed).push(describe(rule));
  }
  return failed.length
    ? { status: "not-eligible", reasons: failed.map((r) => `Not met: ${r}.`), used }
    : { status: "eligible", reasons: passed.map((r) => `Met: ${r}.`), used };
}
