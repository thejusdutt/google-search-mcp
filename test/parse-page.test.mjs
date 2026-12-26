import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePage } from "../dist/parse-page.js";

test("reads the title and the article text", async () => {
  const words = "Real article text, with commas. ".repeat(40).trim();
  const page = await parsePage(
    `<title> A title </title><nav>menu</nav><article><h1>Head</h1><p>${words}</p></article>`,
    "https://example.com/"
  );
  assert.equal(page.title, "A title");
  assert.ok(page.text.includes(words));
  assert.ok(!page.text.includes("menu"));
});

test("falls back to the body text", async () => {
  const page = await parsePage("<script>x()</script><p>short</p>", "https://example.com/");
  assert.equal(page.text, "short");
});

test("a page that takes too long is dropped and the main thread stays free", async () => {
  let ticks = 0;
  const timer = setInterval(() => ticks++, 50);
  await assert.rejects(
    parsePage("<div>".repeat(8000), "https://example.com/", 1500),
    /too long to parse/
  );
  clearInterval(timer);
  assert.ok(ticks > 10, `${ticks} ticks`);
});
