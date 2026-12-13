import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const html = read("../public/index.html");
const app = read("../public/app.js");
const worker = read("../src/worker.js");
const pagesWorker = read("../public/_worker.js");
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);

assert.equal(new Set(ids).size, ids.length, "HTML contains duplicate IDs");
for (const id of ["discoverView","askView","mineView","previousButton","emptyPreviousButton","skipButton","answerButton","publishButton","myQuestions"]) {
  assert.ok(ids.includes(id), `Missing required UI element: ${id}`);
}
assert.ok(html.includes('id="supportButton"'), "Community support button is missing");
assert.ok(html.includes('id="supportDialog"'), "Donation dialog is missing");
assert.ok(html.includes('class="christmas-sticker"'), "Christmas header sticker is missing");
assert.ok(html.includes('class="christmas-ribbon"'), "Christmas greeting ribbon is missing");
assert.ok(html.includes('data-open-support>Help keep us online'), "Christmas donation CTA is missing");
for (const asset of ["/assets/christmas-tree.svg","/assets/christmas-gift.svg","/assets/christmas-santa.svg"]) {
  assert.ok(html.includes(asset), `Missing self-hosted Christmas SVG: ${asset}`);
}

for (const key of ["bc1qmxgnr9kgmej09e0ydsl9adf5az628eu0a9vfq9","CGbSQPVtiP7FGh2MiX7XW1urGTTTRnxgzzaqfirH5KSK"]) assert.ok(html.includes(key), `Missing donation detail: ${key}`);
assert.ok(html.includes("USDT using the Solana network"), "USDT network warning is missing");
assert.ok(html.includes("Continue to checkout"), "Hosted contribution checkout is missing");
assert.ok(html.includes("https://buymeacoffee.com/ask.a.stranger?new=1"), "Buy Me a Coffee checkout link is missing");
assert.ok(!html.includes("PAYPAL") && !html.includes("Copy email"), "Obsolete PayPal email-copy option remains");
assert.ok(app.includes("[data-copy-donation]"), "Donation copy handlers are missing");
assert.ok(app.includes('api("/questions/next")'), "Question discovery API call is missing");
assert.ok(app.includes('api("/questions/skip"'), "Skip API call is missing");
assert.ok(app.includes('renderQuestion(state.history.pop())'), "Previous-question history is missing");
assert.ok(worker.includes("AND NOT EXISTS(SELECT 1 FROM skips sk WHERE sk.question_id=q.id AND sk.participant_id=?)"), "Permanent skip exclusion is missing");
assert.ok(worker.includes("ORDER BY q.id LIMIT 1"), "Indexed question selection is missing");
assert.ok(worker.includes("payload===id+\"~adult-v1\""), "Signed age-verification session claim is missing");
assert.ok(worker.includes("if(session.fresh)"), "Existing sessions must not repeat participant inserts");
assert.ok(worker.includes("if(!s.ageVerified)"), "Verified sessions must bypass repeated age lookups");
assert.equal(worker, pagesWorker, "Pages and Worker API implementations must stay identical");
assert.ok(html.includes('rel="canonical"'), "Canonical URL is missing");
assert.ok(html.includes('property="og:title"'), "Open Graph title is missing");
console.log("Ask A Stranger checks passed.");

const iconSprite = read("../public/assets/icons.svg");
assert.ok(!html.includes("cdn.simpleicons.org"), "External brand icon CDN must not be used");
assert.ok(html.includes("/assets/icons.svg#bitcoin"), "Bitcoin must use the local SVG sprite");
assert.ok(html.includes("/assets/icons.svg#buymeacoffee"), "Buy Me a Coffee must use the local SVG sprite");
for (const symbol of ["questions","answers","plus","arrow-left","arrow-right","share","send","heart","close","download","copy","refresh","lock","sparkle","shield-check","social-x","social-facebook","social-reddit","social-instagram"]) {
  assert.ok(iconSprite.includes(`id="${symbol}"`), `Missing SVG symbol: ${symbol}`);
}
assert.ok(html.includes("/assets/icons.svg#"), "HTML buttons should use the self-hosted SVG sprite");
assert.ok(app.includes("/assets/icons.svg#arrow-right"), "Dynamic question row arrow must use SVG");

const staticButtons = [...html.matchAll(/<button\\b[\\s\\S]*?<\\/button>/g)].map((match) => match[0]);
assert.ok(staticButtons.length > 0, "Expected static buttons");
for (const button of staticButtons) assert.ok(button.includes("<svg"), `Button is missing an SVG icon: ${button.slice(0,100)}`);
assert.ok(html.includes('href="/assets/icons.svg#external-link"'), "Checkout link must use a local SVG icon");
assert.ok(!/[←→↗↓＋♡◉▤✳⌑×]/u.test(html), "Unicode pictograms must not be used as interface icons");
assert.ok(app.includes('id="askFirstQuestion"><svg'), "Dynamically generated ask button must use SVG");
