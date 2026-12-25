#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  CallToolRequestSchema,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

function parseArgs(argv: string[]): { url: string; agent?: string } {
  let url = process.env.A2A_HUB_URL || "http://127.0.0.1:4310/mcp";
  let agent = process.env.A2A_AGENT_ID;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--url" && argv[i + 1]) {
      url = argv[++i];
    } else if (argv[i] === "--agent" && argv[i + 1]) {
      agent = argv[++i];
    }
  }
  if (agent && !url.endsWith(`/${agent}`)) {
    url = `${url.replace(/\/+$/, "")}/${agent}`;
  }
  return { url, agent };
}

async function main() {
  const { url, agent } = parseArgs(process.argv.slice(2));
  const remoteClient = new Client({
    name: `a2a-stdio-bridge${agent ? `-${agent}` : ""}`,
    version: "1.0.0",
  });

  const remoteTransport = new StreamableHTTPClientTransport(new URL(url));
  await remoteClient.connect(remoteTransport);

  const localServer = new McpServer(
    {
      name: "a2a-peer-hub-stdio-bridge",
      version: "1.0.0",
    },
    {
      capabilities: {
        tools: {},
        resources: {},
        prompts: {},
      },
    }
  );

  localServer.server.setRequestHandler(ListToolsRequestSchema, async (req) => {
    return await remoteClient.listTools(req.params);
  });

  localServer.server.setRequestHandler(CallToolRequestSchema, async (req) => {
    return await remoteClient.callTool(req.params);
  });

  localServer.server.setRequestHandler(
    ListResourcesRequestSchema,
    async (req) => {
      return await remoteClient.listResources(req.params);
    }
  );

  localServer.server.setRequestHandler(
    ReadResourceRequestSchema,
    async (req) => {
      return await remoteClient.readResource(req.params);
    }
  );

  localServer.server.setRequestHandler(
    ListPromptsRequestSchema,
    async (req) => {
      return await remoteClient.listPrompts(req.params);
    }
  );

  localServer.server.setRequestHandler(
    GetPromptRequestSchema,
    async (req) => {
      return await remoteClient.getPrompt(req.params);
    }
  );

  const stdioTransport = new StdioServerTransport();
  await localServer.connect(stdioTransport);

  const shutdown = async () => {
    await localServer.close().catch(() => {});
    await remoteClient.close().catch(() => {});
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("a2a-hub stdio bridge failed:", err);
  process.exit(1);
});
