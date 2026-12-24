// What the agents may do on this page. Neither action can read the Passport or a result.
import { checkProvider, listProviders } from "./app.js";
export function registerActions(actions) {
  actions.register({ name: "list_scholarships", effect: "read",
    description: "List the demo scholarship providers on this page, with their ids.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => ({ providers: listProviders() }) });
  actions.register({ name: "check_eligibility", effect: "write",
    description: "Call only when the visitor asks to check one provider. Opens the page's own consent screen and shows the result to the visitor only. You never receive the result.",
    inputSchema: { type: "object", additionalProperties: false, required: ["id"], properties: { id: { type: "string", enum: ["merit", "grant", "quickcash"] } } },
    execute: ({ id }) => { checkProvider(id); return { ok: true, note: "The check continues on the page. Tell the visitor to look there." }; } });
}
