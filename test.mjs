// Tes MCP server — TANPA membayar apa pun.
// 1. Server start via stdio, tools/list mengembalikan token-safety + wallet-verdict + token-verdict.
// 2. Memanggil token-safety TANPA X402_PRIVATE_KEY -> pesan setup (bukan 402, bukan bayar).
// 3. Memanggil token-verdict TANPA X402_PRIVATE_KEY -> pesan setup (bukan 402, bukan bayar).
// Tes berbayar sengaja TIDAK ada di sini (butuh key + USDC asli).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

test("tools/list: tiga tool tersedia", async () => {
  const transport = new StdioClientTransport({
    command: "node",
    args: ["server.mjs"],
    env: { ...process.env },
    stderr: "ignore",
  });
  const client = new Client({ name: "verdict-test-client", version: "1.0.0" }, { capabilities: {} });
  await client.connect(transport);
  try {
    const res = await client.listTools();
    const names = res.tools.map((t) => t.name).sort();
    assert.deepEqual(names, ["token-safety", "token-verdict", "wallet-verdict"]);
    const ts = res.tools.find((t) => t.name === "token-safety");
    assert.ok(ts.inputSchema.properties.token, "token-safety punya param token");
    assert.ok(ts.inputSchema.properties.chain, "token-safety punya param chain");
    const wv = res.tools.find((t) => t.name === "wallet-verdict");
    assert.ok(wv.inputSchema.properties.address, "wallet-verdict punya param address");
    const tv = res.tools.find((t) => t.name === "token-verdict");
    assert.ok(tv.inputSchema.properties.token, "token-verdict punya param token");
    assert.ok(tv.inputSchema.properties.chain, "token-verdict punya param chain");
  } finally {
    await client.close();
  }
});

test("tanpa X402_PRIVATE_KEY: tool menolak dengan pesan setup, tanpa bayar", async () => {
  const transport = new StdioClientTransport({
    command: "node",
    args: ["server.mjs"],
    env: { ...process.env, X402_PRIVATE_KEY: "" },
    stderr: "ignore",
  });
  const client = new Client({ name: "verdict-test-client", version: "1.0.0" }, { capabilities: {} });
  await client.connect(transport);
  try {
    const res = await client.callTool({
      name: "token-safety",
      arguments: { chain: "base", token: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" },
    });
    const text = res.content.map((c) => c.text).join("\n");
    assert.match(text, /X402_PRIVATE_KEY belum di-set/);
  } finally {
    await client.close();
  }
});

test("alamat token tidak valid ditolak skema (tanpa memanggil API)", async () => {
  const transport = new StdioClientTransport({
    command: "node",
    args: ["server.mjs"],
    env: { ...process.env },
    stderr: "ignore",
  });
  const client = new Client({ name: "verdict-test-client", version: "1.0.0" }, { capabilities: {} });
  await client.connect(transport);
  try {
    const res = await client.callTool({
      name: "token-safety",
      arguments: { chain: "base", token: "bukan-alamat" },
    });
    assert.equal(res.isError, true);
    const text = res.content.map((c) => c.text).join("\n");
    assert.match(text, /Alamat token harus 0x \+ 40 karakter hex/);
  } finally {
    await client.close();
  }
});

test("token-verdict tanpa X402_PRIVATE_KEY: menolak dengan pesan setup, tanpa bayar", async () => {
  const transport = new StdioClientTransport({
    command: "node",
    args: ["server.mjs"],
    env: { ...process.env, X402_PRIVATE_KEY: "" },
    stderr: "ignore",
  });
  const client = new Client({ name: "verdict-test-client", version: "1.0.0" }, { capabilities: {} });
  await client.connect(transport);
  try {
    const res = await client.callTool({
      name: "token-verdict",
      arguments: { token: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", chain: "base" },
    });
    const text = res.content.map((c) => c.text).join("\n");
    assert.match(text, /X402_PRIVATE_KEY belum di-set/);
  } finally {
    await client.close();
  }
});

test("token-verdict: alamat token tidak valid ditolak skema (tanpa memanggil API)", async () => {
  const transport = new StdioClientTransport({
    command: "node",
    args: ["server.mjs"],
    env: { ...process.env },
    stderr: "ignore",
  });
  const client = new Client({ name: "verdict-test-client", version: "1.0.0" }, { capabilities: {} });
  await client.connect(transport);
  try {
    const res = await client.callTool({
      name: "token-verdict",
      arguments: { token: "bukan-alamat", chain: "base" },
    });
    assert.equal(res.isError, true);
    const text = res.content.map((c) => c.text).join("\n");
    assert.match(text, /Alamat token harus 0x \+ 40 karakter hex/);
  } finally {
    await client.close();
  }
});
