// The only place that decides what may leave. Deny by default. The AI cannot change it.
export const ALL_FIELDS = ["name", "email", "phone", "marks", "income", "state", "category"];
export const POLICY = Object.freeze({
  check: Object.freeze([]),                                        // nothing leaves during a check
  interest: Object.freeze(["name", "email", "eligibility"]),       // only after consent
});

export function judge(purpose, requested) {
  const allowed = Object.hasOwn(POLICY, purpose) ? POLICY[purpose] : [];
  const list = Array.isArray(requested) ? requested.map(String) : ["unreadable request"];
  const refused = list.filter((f) => !allowed.includes(f));
  return { ok: Object.hasOwn(POLICY, purpose) && refused.length === 0, refused, requested: list };
}

export function reviewDataRequests(doc) {
  const wanted = [...(doc?.data_requests ?? []), ...(doc?.interest ? [{ purpose: "interest", fields: doc.interest.fields }] : [])];
  for (const request of wanted) {
    const verdict = judge(request?.purpose, request?.fields);
    if (!verdict.ok) return verdict;
  }
  return { ok: true, refused: [], requested: [] };
}

// A safety net for text sent to another site's agent. It matches exact values only:
// a reworded value ("one and a half lakh") is not caught, so the consent card matters too.
export function leaksPrivateValue(text, profile) {
  const flat = String(text).toLowerCase().replace(/(\d),(?=\d)/g, "$1");
  return ["name", "email", "phone", "income"].filter((f) => {
    const v = String(profile?.[f] ?? "").trim().toLowerCase().replace(/(\d),(?=\d)/g, "$1");
    return v.length >= 3 && flat.includes(v);
  });
}
