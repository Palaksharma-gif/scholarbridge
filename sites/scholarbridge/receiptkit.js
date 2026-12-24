// ReceiptKit: a small local log of privacy events for agent websites. No dependencies.
export function createReceiptKit({ storageKey = "receiptkit", retentionDays = 90, storage } = {}) {
  let memory = [];
  const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
  const read = () => {
    try { return JSON.parse(store.getItem(storageKey)) ?? memory; } catch { return memory; }
  };
  const write = (items) => {
    memory = items;
    try { store.setItem(storageKey, JSON.stringify(items)); } catch { /* keep in memory */ }
  };
  const fresh = (items) => items.filter((r) => Date.now() - Date.parse(r.time) < retentionDays * 864e5);
  return {
    // Record field NAMES only. Never pass personal values to this function.
    record({ recipient, origin, purpose, requested = [], shared = [], withheld = [], decision, outcome }) {
      const receipt = { id: crypto.randomUUID(), time: new Date().toISOString(), recipient, origin, purpose,
        requested, shared, withheld, decision, outcome };
      write([receipt, ...fresh(read())]);
      return receipt;
    },
    list: () => fresh(read()),
    clear: () => write([]),
    exportJSON: () => JSON.stringify({ version: 1, receipts: fresh(read()) }, null, 2),
    render(container) {
      const items = fresh(read());
      container.replaceChildren();
      if (!items.length) { container.textContent = "No receipts yet."; return; }
      for (const r of items) {
        const card = document.createElement("article");
        card.className = "receipt";
        const title = document.createElement("h3");
        title.textContent = `${r.decision}: ${r.recipient}`;
        const list = document.createElement("dl");
        const rows = { When: new Date(r.time).toLocaleString(undefined, { timeZoneName: "short" }),
          Address: r.origin, Purpose: r.purpose, Requested: r.requested.join(", ") || "nothing",
          Shared: r.shared.join(", ") || "nothing", "Not shared": r.withheld.join(", ") || "none listed",
          Outcome: r.outcome };
        for (const [k, v] of Object.entries(rows)) {
          const dt = document.createElement("dt"); dt.textContent = k;
          const dd = document.createElement("dd"); dd.textContent = v;
          list.append(dt, dd);
        }
        card.append(title, list);
        container.append(card);
      }
    },
  };
}
