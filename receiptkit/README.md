# ReceiptKit

A dependency-free JavaScript module that keeps privacy receipts in the visitor's browser.

```js
import { createReceiptKit } from "./receiptkit.js";
const receipts = createReceiptKit({ storageKey: "my-site", retentionDays: 90 });
receipts.record({
  recipient: "Partner name", origin: "https://partner.example", purpose: "Express interest",
  requested: ["name", "email"], shared: ["name", "email"], withheld: ["income"],
  decision: "Approved once", outcome: "Delivered",
});
receipts.render(document.querySelector("#receipts"));
```

Also available: `list()`, `clear()`, `exportJSON()`. Record field names only, never values.
Receipts are a convenience record. The device owner or malware can change them.
Apache 2.0.
