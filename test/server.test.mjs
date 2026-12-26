import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));

async function withClient(env, run) {
  const client = new Client({ name: "test", version: "0" });
  const errors = [];
  client.onerror = (error) => errors.push(error);
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["--import", new URL("./stub-search-api.mjs", import.meta.url).href, path("../dist/index.js")],
      env,
      stderr: "ignore",
    })
  );
  try {
    await run(client);
  } finally {
    await client.close();
  }
  assert.deepEqual(errors, [], "stdout carried something other than MCP messages");
}

const textOf = (result) => result.content[0].text;

const env = { GOOGLE_API_KEY: "FAKEKEY", GOOGLE_CX: "cx" };

test("lists the tools", async () => {
  await withClient({}, async (client) => {
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((tool) => tool.name), ["google_search", "deep_search", "deep_search_news"]);
  });
});

test("image search returns the image and page URLs", async () => {
  await withClient(env, async (client) => {
    const text = textOf(
      await client.callTool({ name: "deep_search", arguments: { query: "q", search_type: "images" } })
    );
    assert.match(text, /https:\/\/img\.example\/a\.png/);
    assert.match(text, /https:\/\/page\.example\//);
  });
});

test("the API key does not end up in an error", async () => {
  await withClient(env, async (client) => {
    const text = textOf(await client.callTool({ name: "deep_search", arguments: { query: "fail" } }));
    assert.match(text, /Bad request/);
    assert.doesNotMatch(text, /FAKEKEY/);
  });
});

test("a result that points to a private address is not fetched", async () => {
  await withClient(env, async (client) => {
    const result = await client.callTool({ name: "deep_search", arguments: { query: "q" } });
    assert.match(textOf(result), /Could not fetch content: Blocked: address is not public/);
  });
});
