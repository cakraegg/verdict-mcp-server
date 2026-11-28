# Verdict MCP Server — Token Safety + Wallet Verdict + Token Verdict v2 (x402, Base)

MCP server (stdio) yang membungkus tiga API berbayar x402 v2 di Base:

| Tool | Endpoint | Isi |
|---|---|---|
| `token-safety` | `GET /v1/token-safety?chain=base&token=0x…` | Verdict keamanan token: `safe` / `caution` / `high-risk`, skor 0–100, harga, volume 24j, likuiditas, market cap, umur pair, flags |
| `wallet-verdict` | `GET /v1/wallet/{address}/verdict` | Verdict risiko wallet: EOA/kontrak, saldo ETH + USDC, holding teratas, jumlah tx, gas runway, skor 0–100 + alasan |
| `token-verdict` | `POST /v1/verdict` (`{tokenAddress, chain?}`) | Grade A–F + satu baris roast + metrik live (harga, volume 24j, likuiditas, market cap, umur pair, konsentrasi top-pair); chain base/solana/robinhood, auto-detect bila chain kosong |

**Harga: token-safety + wallet-verdict $0,005/call, token-verdict $0,02/call,
USDC di Base, via x402 (facilitator PayAI). Tanpa API key.**
Pembayaran otomatis dari wallet yang kuncinya ada di `X402_PRIVATE_KEY`.
Pembayar tidak bayar gas (settlement dikirim facilitator). Bila upstream
mati, Worker tidak men-settle — tidak ada tagihan.

API live:

- Token Safety: https://token-safety-verdict.cakraegg.workers.dev
- Wallet Verdict: https://wallet-verdict.cakraegg.workers.dev
- Token Verdict v2: https://token-verdict-v2.cakraegg.workers.dev

Bukti settle nyata (Basescan): Token Safety
`0xd70bcbe40b8acf8cf3919e794ac838989c2f30347cf7a3a4856ff7e22d63d635`,
Wallet Verdict
`0x34ae566d5d3c38cebe5e50d087d02e800e3b0e79a6033f5f7d0274accf246c5e`,
Token Verdict v2
`0x8518c54a6bc664f9cb6f9d25ce5e586f218f505ef64136270b306d3162996574`.

## Pasang

```sh
cd ~/workspace/circle-api/mcp-server
npm install
```

## Pakai (Claude Desktop / MCP client apa pun)

Tambahkan ke konfigurasi MCP client:

```json
{
  "mcpServers": {
    "verdict": {
      "command": "node",
      "args": ["/home/hatch/workspace/circle-api/mcp-server/server.mjs"],
      "env": {
        "X402_PRIVATE_KEY": "0x..."
      }
    }
  }
}
```

**PENTING — keamanan key:**

- `X402_PRIVATE_KEY` HANYA dibaca dari environment variable. Key tidak pernah
  dicetak ke layar/log oleh server ini (hanya alamat pembayar yang tampil).
- Pakai **burner wallet** berisi sedikit USDC di Base (cukup ~$0,05).
  JANGAN pakai key wallet utama.
- Tanpa key, ketiga tool menolak dengan pesan setup — tidak ada pembayaran
  yang dicoba dan tidak ada panggilan berbayar yang terjadi.

## Tes

```sh
npm test   # 5/5 — tanpa membayar apa pun
```

Tes hanya memeriksa: server start + `tools/list` mengembalikan tiga tool,
panggilan tanpa key ditolak dengan pesan setup, dan alamat tidak valid
ditolak skema. Tidak ada tes berbayar (butuh key + USDC asli).

## File

- `server.mjs` — server MCP (stdio), tiga tool.
- `server.json` — metadata publikasi Official MCP Registry
  (`io.github.cakraegg/verdict-mcp-server`, skema 2025-10-17).
- `package.json` — paket npm `@cakraegg/verdict-mcp-server`.
- `.github/workflows/publish-mcp.yml` — publish otomatis ke Registry via
  GitHub Actions (OIDC, tanpa token manual). **BELUM ter-push 28 Nov 2026:**
  token `gh` di VM tidak punya scope `workflow`, GitHub menolak push file
  workflow ("refusing to allow an OAuth App to create or update workflow
  without `workflow` scope"). File-nya ada di
  `~/workspace/circle-api/mcp-server/.github/workflows/publish-mcp.yml` —
  tambahkan lewat web UI GitHub (Add file → Upload files) atau dengan
  token yang punya scope `workflow`. Tanpa file ini, publish Registry
  tetap bisa lewat `mcp-publisher login github` + `mcp-publisher publish`
  dari mesin lokal.

## Status publikasi — SIAP, BUTUH AKUN (belum terdaftar)

Server + `server.json` sudah lengkap dan dites. Yang belum bisa dilakukan
dari VM ini (butuh login interaktif / akun yang belum ada):

1. **Official MCP Registry (https://registry.modelcontextprotocol.io)** —
   publish HANYA via CLI `mcp-publisher` dari repo proyek sendiri
   (bukan via PR). Butuh salah satu:
   - `mcp-publisher login github` (OAuth GitHub interaktif di browser), lalu
     `mcp-publisher publish`, atau
   - repo GitHub publik `cakraegg/verdict-mcp-server` + workflow
     `.github/workflows/publish-mcp.yml` di bawah (auth OIDC dari Actions).
   Tambahan: paket npm `@cakraegg/verdict-mcp-server` harus sudah terbit —
   `npm login` di VM ini belum login (`npm whoami` → `ENEEDAUTH`).
   Langkah lengkap setelah repo dibuat:
   ```sh
   git init && git add . && git commit -m "Verdict MCP server v1.1.0"
   gh repo create cakraegg/verdict-mcp-server --public --source=. --push
   npm publish --access public   # butuh npm login sebagai cakraegg
   # workflow publish-mcp.yml jalan otomatis saat release/tag dibuat,
   # atau jalankan manual dari tab Actions.
   ```
2. **Glama (https://glama.ai)** — klaim server butuh sign-in GitHub di
   browser (akun cakraegg sudah ada, tapi klaimnya interaktif).
   Setelah Registry terbit, klaim di Glama dengan URL Registry.
3. **Smithery (https://smithery.ai)** — submit server butuh sign-in GitHub
   di browser. Setelah Registry terbit, submit dari repo GitHub.

Tidak ada biaya pendaftaran di ketiganya; yang kurang hanya langkah login
interaktif di atas.
