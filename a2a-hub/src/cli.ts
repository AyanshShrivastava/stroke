#!/usr/bin/env node
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSetupConfigs } from "./charter-template.js";
import { startHubServer } from "./server.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = existsSync(resolve(__dirname, "..", "package.json"))
  ? resolve(__dirname, "..")
  : resolve(__dirname, "..", "..");

function parseCliArgs(argv: string[]) {
  let port = Number(process.env.A2A_HUB_PORT ?? process.env.PORT ?? 4310);
  let host = process.env.A2A_HUB_HOST ?? "127.0.0.1";
  let dbPath =
    process.env.A2A_HUB_DB ?? resolve(projectRoot, "data", "a2a-hub.db");
  let printConfigs = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if ((arg === "--port" || arg === "-p") && argv[i + 1]) {
      port = Number(argv[++i]);
    } else if ((arg === "--host" || arg === "-H") && argv[i + 1]) {
      host = argv[++i];
    } else if ((arg === "--db" || arg === "-d") && argv[i + 1]) {
      dbPath = resolve(argv[++i]);
    } else if (arg === "--print-configs") {
      printConfigs = true;
    } else if (arg === "--help" || arg === "-h") {
      console.log(`a2a-hub — Local Peer-to-Peer A2A + MCP Collaboration Hub

Usage:
  node dist/cli.js [options]

Options:
  -p, --port <number>   HTTP/Dashboard/MCP port (default: 4310; avoids 8501)
  -H, --host <addr>     Bind address (default: 127.0.0.1)
  -d, --db <path>       SQLite database path (default: ./data/a2a-hub.db)
  --print-configs       Print Antigravity, Freebuff, Copilot, OpenCode, and DeepAI Code MCP JSON configs and exit
  -h, --help            Show help
`);
      process.exit(0);
    }
  }

  return { port, host, dbPath, printConfigs };
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));

  if (opts.printConfigs) {
    const setup = buildSetupConfigs(`http://${opts.host}:${opts.port}`);
    console.log(JSON.stringify(setup, null, 2));
    return;
  }

  if (opts.port === 8501) {
    console.warn(
      "[a2a-hub] Warning: Port 8501 is typically used by your Roblox Animation Previewer. Consider --port 4310."
    );
  }

  const running = await startHubServer({
    port: opts.port,
    host: opts.host,
    dbPath: opts.dbPath,
  });

  console.log("");
  console.log("  Peer-to-Peer A2A Collaboration Hub is running!");
  console.log(`  Dashboard UI   : ${running.baseUrl}`);
  console.log(`  A2A Agent Card : ${running.baseUrl}/.well-known/agent-card.json`);
  console.log(`  A2A JSON-RPC   : ${running.baseUrl}/a2a/v1`);
  console.log(`  MCP Antigravity: ${running.baseUrl}/mcp/antigravity`);
  console.log(`  MCP Freebuff   : ${running.baseUrl}/mcp/freebuff`);
  console.log(`  MCP OpenCode   : ${running.baseUrl}/mcp/opencode`);
  console.log(`  MCP Freepi     : ${running.baseUrl}/mcp/freepi`);
  console.log(`  MCP Kilo       : ${running.baseUrl}/mcp/kilo`);
  console.log(`  MCP Copilot    : ${running.baseUrl}/mcp/copilot`);
  console.log(`  MCP DeepAI Code: ${running.baseUrl}/mcp/deepai-code`);
  console.log(`  SQLite Store   : ${opts.dbPath}`);
  console.log("");
  console.log("  Press Ctrl+C to stop cleanly.");

  const shutdown = async () => {
    console.log("\n[a2a-hub] Shutting down...");
    await running.close();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[a2a-hub] Failed to start:", err);
  process.exit(1);
});
