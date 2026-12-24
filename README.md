# ScholarBridge: Scholarships Come to You

A prototype open agentic website. A student's browser loads each scholarship provider's
agents and rules, checks eligibility on the student's own device, and keeps a receipt of
every request and disclosure. All providers, scholarships and students are fictional.

## Live demo

- ScholarBridge: https://keen-croquembouche-354936.netlify.app
- Demo Merit Award: https://incandescent-stardust-40e03d.netlify.app
- Demo Support Grant: https://euphonious-blini-73e77a.netlify.app
- QuickCash Demo Grant (rogue): https://glistening-lebkuchen-5866e2.netlify.app

## Run it on your computer (needs Node.js 22+)

    node run.mjs

Open http://127.0.0.1:8080/ in Chrome. Choose "Use demo student", "Save", then
"Check eligibility" on each card. No AI key is needed for eligibility checks.

For the assistant, open "AI model settings" and add your own key (Otari, OpenRouter and
others work). Saving a key reloads the page, so add it first and unlock the Passport after.

## Put it online (four sites, four addresses)

1. Go to https://app.netlify.com/drop and drag in `sites/scholarbridge`, then `sites/merit`,
   `sites/grant` and `sites/rogue`, one at a time. Note the four https addresses.
2. Rebuild with them, in this order (app, merit, grant, rogue):

       node configure.mjs https://APP https://MERIT https://GRANT https://ROGUE

3. Drag each rebuilt folder onto its own Netlify site again (Deploys tab).
4. Run the official check from the challenge repository:

       node conformance/check_site.mjs https://APP/

Do not use four folders on one GitHub Pages account: they share one origin.

## Layout

| Folder | What it is |
| --- | --- |
| `src/app` | Passport, eligibility engine, Privacy Firewall, page |
| `src/provider` | Provider page and demo inbox |
| `receiptkit` | The reusable receipt module |
| `configure.mjs` | Generates the four sites |
| `sites` | Ready-to-host output |
| `tools` | Copy of the challenge's runtime and build scripts (Apache 2.0, from cognizant-ai-labs/agentic-web) |

## Tests

    node --test tests/core.test.mjs       # rules, firewall, receipts
    node run.mjs                          # in one terminal
    node tests/e2e.mjs                    # in another; needs: npm i playwright, npx playwright install chromium

The browser test replaces the AI model with a script.

## Before you submit

- [ ] Try the assistant with a real model and key
- [ ] Deploy and run the official check on the public address
- [ ] Publish the code in a public repository
- [ ] Record your own video, under 2 minutes, on YouTube
- [ ] Add screenshots and a description on Devpost
- [ ] If you use Otari, give your account email and one problem you faced with it

## Limits

Not security reviewed. Do not enter real personal details. The check for private values
in agent questions matches exact text only. Receipts can be edited by the device owner.
The demo inbox shows what arrives and stores nothing.
