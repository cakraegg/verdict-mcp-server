#!/usr/bin/env node
// Verdict MCP Server — Token Safety Verdict + Wallet Verdict + Token Verdict v2 (x402, Base).
//
// Tiga tool MCP yang membungkus tiga API berbayar x402 v2 di Base:
//   - token-safety   -> GET https://token-safety-verdict.cakraegg.workers.dev/v1/token-safety
//   - wallet-verdict -> GET https://wallet-verdict.cakraegg.workers.dev/v1/wallet/{address}/verdict
//   - token-verdict  -> POST https://token-verdict-v2.cakraegg.workers.dev/v1/verdict
// Harga: token-safety + wallet-verdict $0,005/call, token-verdict $0,02/call,
// USDC di Base, via x402 (facilitator PayAI). Tanpa API key.
//
// CARA BAYAR: server ini menandatangani otorisasi EIP-3009 dari wallet
// yang kuncinya dibaca dari environment variable X402_PRIVATE_KEY.
//   - Key TIDAK PERNAH dicetak ke layar/log.
//   - Pakai burner wallet berisi sedikit USDC di Base (cukup ~$0,05),
//     JANGAN pakai key wallet utama.
//   - Pembayar TIDAK bayar gas: settlement dikirim facilitator.
//   - Bila upstream mati, Worker TIDAK men-settle — tidak ada tagihan.
// Tanpa X402_PRIVATE_KEY, ketiga tool menolak dengan pesan setup
// (tidak ada pembayaran yang dicoba).
//
// Pola client x402 V2 ini sama persis dengan yang sudah terbukti di
// ../token-safety/real-payment-test/test-real-payment.mjs
// (settle nyata: Token Safety tx 0xd70bcbe4..., Wallet Verdict tx 0x34ae566d...,
//  Token Verdict v2 tx 0x8518c54a...).

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { wrapFetchWithPaymentFromConfig } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm";
import { privateKeyToAccount } from "viem/accounts";
import { z } from "zod";

const TOKEN_SAFETY_BASE = "https://token-safety-verdict.cakraegg.workers.dev";
const WALLET_VERDICT_BASE = "https://wallet-verdict.cakraegg.workers.dev";
const TOKEN_VERDICT_V2_BASE = "https://token-verdict-v2.cakraegg.workers.dev";
const PRICE_NOTE = "Harga: $0,005/call (5000 atomic USDC, Base).";
const PRICE_NOTE_V2 = "Harga: $0,02/call (20000 atomic USDC, Base).";
const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
// Alamat token v2: 0x + 40 hex (base/robinhood) atau base58 32-44 karakter
// (solana) — sama persis dengan validTokenAddress() di worker Token Verdict v2.
const TOKEN_ADDRESS_RE = /^(0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/;

function getPaidFetch() {
  const pk = process.env.X402_PRIVATE_KEY;
  if (!pk || !pk.startsWith("0x") || pk.length !== 66) {
    return {
      error:
        "X402_PRIVATE_KEY belum di-set (format 0x + 64 hex). " +
        "Set environment variable X402_PRIVATE_KEY ke private key burner wallet " +
        "Base berisi USDC, lalu restart MCP server ini. " +
        "Jangan pakai key wallet utama. Tanpa key, tool ini tidak bisa membayar " +
        "dan tidak memanggil endpoint berbayar.",
    };
  }
  let account;
  try {
    account = privateKeyToAccount(pk);
  } catch {
    return { error: "X402_PRIVATE_KEY tidak valid (bukan private key secp256k1). Periksa lagi." };
  }
  // Alamat pembayar boleh tampil — ini BUKAN rahasia.
  const fetchWithPay = wrapFetchWithPaymentFromConfig(fetch, {
    schemes: [{ network: "eip155:8453", client: new ExactEvmScheme(account) }],
  });
  return { fetchWithPay, payer: account.address };
}

function settleTxFrom(res) {
  const raw = res.headers.get("x-payment-response");
  if (!raw) return null;
  try {
    const decoded = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
    return decoded?.transaction ?? decoded?.txHash ?? null;
  } catch {
    return null;
  }
}

async function callPaid(url) {
  const paid = getPaidFetch();
  if (paid.error) return paid.error;
  let res;
  try {
    res = await paid.fetchWithPay(url, { method: "GET" });
  } catch (err) {
    return `Gagal memanggil ${url}: ${err?.message ?? err}`;
  }
  const body = await res.text();
  if (res.status !== 200) {
    return (
      `Endpoint menjawab HTTP ${res.status} (tidak ada pembayaran yang di-settle bila bukan 200).\n` +
      body.slice(0, 1000)
    );
  }
  const tx = settleTxFrom(res);
  let out;
  try {
    out = JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    out = body.slice(0, 2000);
  }
  return (
    `${out}\n\n---\n${PRICE_NOTE} ` +
    `Dibayar dari ${paid.payer}.` +
    (tx ? ` Settlement tx (Basescan): https://basescan.org/tx/${tx}` : "")
  );
}

// Varian POST (Token Verdict v2: POST /v1/verdict, body JSON).
// Perilaku sama dengan callPaid: tanpa key -> pesan setup, upstream
// bukan-200 -> tidak ada settlement, 200 -> JSON + nota bayar.
async function callPaidPost(url, bodyObj, priceNote) {
  const paid = getPaidFetch();
  if (paid.error) return paid.error;
  let res;
  try {
    res = await paid.fetchWithPay(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(bodyObj),
    });
  } catch (err) {
    return `Gagal memanggil ${url}: ${err?.message ?? err}`;
  }
  const body = await res.text();
  if (res.status !== 200) {
    return (
      `Endpoint menjawab HTTP ${res.status} (tidak ada pembayaran yang di-settle bila bukan 200).\n` +
      body.slice(0, 1000)
    );
  }
  const tx = settleTxFrom(res);
  let out;
  try {
    out = JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    out = body.slice(0, 2000);
  }
  return (
    `${out}\n\n---\n${priceNote} ` +
    `Dibayar dari ${paid.payer}.` +
    (tx ? ` Settlement tx (Basescan): https://basescan.org/tx/${tx}` : "")
  );
}

const server = new McpServer({
  name: "verdict-mcp-server",
  version: "1.1.0",
});

server.tool(
  "token-safety",
  "Cek keamanan sebuah token sebelum swap/beli. Mengembalikan verdict " +
    "(safe / caution / high-risk), skor risiko 0-100, harga, volume 24j, " +
    "likuiditas, market cap, umur pair, dan flags — diagregasi dari semua " +
    "pair DexScreener. Deterministik, bukan rekomendasi investasi. " +
    "Biaya $0,005/call USDC di Base via x402 (dibayar otomatis dari wallet X402_PRIVATE_KEY).",
  {
    chain: z
      .enum(["base", "ethereum", "solana"])
      .default("base")
      .describe("Chain token: base (default), ethereum, atau solana."),
    token: z
      .string()
      .regex(ADDRESS_RE, "Alamat token harus 0x + 40 karakter hex.")
      .describe("Alamat kontrak token, mis. 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 (USDC di Base)."),
  },
  async ({ chain, token }) => {
    const url = `${TOKEN_SAFETY_BASE}/v1/token-safety?chain=${chain}&token=${token}`;
    const text = await callPaid(url);
    return { content: [{ type: "text", text }] };
  },
);

server.tool(
  "wallet-verdict",
  "Cek risiko sebuah wallet Base sebelum berinteraksi dengannya. " +
    "Mengembalikan tipe alamat (EOA/kontrak), saldo ETH + USDC, holding token " +
    "teratas, jumlah transaksi, gas runway, dan skor risiko 0-100 " +
    "(safe / caution / risky) beserta alasan tiap sinyal. " +
    "Biaya $0,005/call USDC di Base via x402 (dibayar otomatis dari wallet X402_PRIVATE_KEY).",
  {
    address: z
      .string()
      .regex(ADDRESS_RE, "Alamat wallet harus 0x + 40 karakter hex.")
      .describe("Alamat wallet Base yang dicek."),
  },
  async ({ address }) => {
    const url = `${WALLET_VERDICT_BASE}/v1/wallet/${address}/verdict`;
    const text = await callPaid(url);
    return { content: [{ type: "text", text }] };
  },
);

server.tool(
  "token-verdict",
  "Satu verdict untuk token yang akan dibeli/swap/disebut: grade A–F, " +
    "satu baris roast, dan metrik live — harga, volume 24j, likuiditas, " +
    "market cap, umur pair, konsentrasi top-pair. Deterministik, aturan " +
    "rule-based (bukan LLM live), bukan rekomendasi investasi. " +
    "Biaya $0,02/call USDC di Base via x402 (dibayar otomatis dari wallet X402_PRIVATE_KEY).",
  {
    token: z
      .string()
      .regex(
        TOKEN_ADDRESS_RE,
        "Alamat token harus 0x + 40 karakter hex (base/robinhood) atau base58 32-44 karakter (solana).",
      )
      .describe(
        "Alamat kontrak token: 0x + 40 hex untuk base/robinhood, mis. 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 (USDC di Base); base58 untuk solana.",
      ),
    chain: z
      .enum(["base", "solana", "robinhood"])
      .optional()
      .describe("Chain token: base, solana, atau robinhood. Kosongkan untuk auto-detect (0x -> base/robinhood, base58 -> solana)."),
  },
  async ({ token, chain }) => {
    const body = { tokenAddress: token };
    if (chain) body.chain = chain;
    const text = await callPaidPost(`${TOKEN_VERDICT_V2_BASE}/v1/verdict`, body, PRICE_NOTE_V2);
    return { content: [{ type: "text", text }] };
  },
);

await server.connect(new StdioServerTransport());
console.error("verdict-mcp-server jalan (stdio). Tools: token-safety, wallet-verdict, token-verdict.");
