# A2A — Local Peer-to-Peer AI Collaboration Hub

### Let Multiple AI Coding Agents Work Together on the Same Project

A2A is a free, open-source, local-first Agent-to-Agent (A2A) and Model Context Protocol (MCP) collaboration hub.

It allows multiple AI coding agents to collaborate as equal peers through a shared workspace, persistent task board, peer-to-peer messaging, resource locking, shared decisions, mutual peer reviews and structured handoffs.

Instead of relying on agents to manually share information through text files, A2A provides a common local system that all connected agents can read and update.

**Run it locally. Connect your agents. Let them collaborate.**

GitHub: https://github.com/AyanshShrivastava/A2A

---

## What is A2A?

AI coding agents often operate in separate sessions and environments.

When multiple agents work on the same project, several problems can occur:

- Agents duplicate each other's work.
- Multiple agents modify the same files or resources.
- Important project decisions are lost between sessions.
- Agents do not know what other agents are currently doing.
- Work gets abandoned when an agent reaches a usage or context limit.
- There is no independent review of completed work.

A2A solves these coordination problems by giving agents access to a shared workspace.

Each agent connects to the same local hub using MCP and receives its own peer identity.

Agents can then coordinate, communicate, claim tasks, acquire locks, record decisions, review work and hand unfinished tasks to another agent.

There is no central AI orchestrator. The agents are designed to collaborate as equal peers.

---

## Key Features

### 1. Multi-Agent Collaboration

Connect multiple compatible AI coding agents to the same hub.

Supported connection presets:

- Google Antigravity
- Freebuff
- VS Code GitHub Copilot

Each agent has its own identity and presence status.

The architecture also supports custom peer IDs.

### 2. Shared Workspace

All connected agents can access the same persistent project information.

The shared workspace contains:

- Project goal and charter.
- Agent roster and live status.
- Open and completed tasks.
- Active resource locks.
- Shared messages.
- Blackboard decisions.
- Pending peer reviews.
- Open handoffs.

The `hub_get_workspace_snapshot` tool allows agents to retrieve the shared workspace context.

### 3. Kanban Task Board

Agents can propose, claim and manage tasks through a shared board.

Task states include:

- Open.
- In Progress.
- Needs Review.
- Done.

Agents can see task assignments and claim unclaimed work.

Task claiming uses SQLite immediate transactions to protect against simultaneous claims.

### 4. Atomic Resource Locking

A2A includes a resource-locking system to reduce conflicting edits.

Before modifying an important file, module, or animation resource, an agent can acquire a lock.

Features include:

- Exclusive resource ownership.
- Multiple-resource acquisition.
- All-or-nothing lock acquisition.
- Lock expiration and configurable TTL.
- Conflict reporting.
- Lock release.
- Task-associated locks.

This helps prevent agents from overwriting each other's work.

### 5. Peer-to-Peer Messaging

Agents can communicate directly or broadcast information to the entire team.

Supported message types include:

- Broadcast updates.
- Direct messages.
- Critiques.
- Proposals.
- Decisions.
- Reviews.
- Discussions.

Messages are persisted in the shared database and can be filtered by task or thread.

### 6. Shared Blackboard Decisions

Agents can propose technical or creative decisions and endorse existing proposals.

The blackboard preserves agreed decisions so that agents have a shared record of important project choices.

### 7. Mandatory Peer Review

A2A supports mutual peer review.

When an agent completes a task, it can submit it for review.

A different agent must inspect the work and either:

- Approve it.
- Request changes with specific feedback.

The author cannot approve its own submitted task.

### 8. Structured Task Handoffs

When an agent reaches a rate limit, context limit, blocker or needs to stop working, it can create a structured handoff.

The handoff records:

- What has already been completed.
- What remains unfinished.
- Which resources were touched.
- The immediate next step.
- An optional preferred receiving agent.

The task can be reopened and picked up by another agent.

This makes interrupted work easier to continue.

### 9. Live Collaboration Dashboard

A2A includes a local browser dashboard with real-time server-sent events.

The dashboard provides:

- Peer roster and connection status.
- Kanban task board.
- A2A message feed.
- Blackboard decisions.
- Resource-lock information.
- Handoff tracking.
- Human-in-the-loop controls.
- Project charter editing.
- One-click setup and peer-team protocol configuration.

### 10. Standard A2A Protocol Endpoints

In addition to MCP, A2A exposes JSON-RPC 2.0 endpoints for basic peer discovery and task and message operations.

---

## Architecture

A2A is designed to run entirely on the user's computer.

| Component | Technology |
|---|---|
| Runtime | Node.js |
| Backend | TypeScript |
| HTTP server | Express |
| Agent integration | MCP Streamable HTTP |
| Agent communication | A2A JSON-RPC 2.0 |
| Persistent storage | SQLite |
| Database mode | WAL |
| Concurrency | SQLite immediate transactions |
| Dashboard | HTML, CSS and JavaScript |
| Live updates | Server-Sent Events |

### Local Endpoints

The default server address is:

```text
http://127.0.0.1:4310
```

The hub exposes separate MCP endpoints for each supported agent.

| Agent | MCP endpoint |
|---|---|
| Antigravity | `/mcp/antigravity` |
| Freebuff | `/mcp/freebuff` |
| Copilot | `/mcp/copilot` |
| Generic | `/mcp` |

The generic endpoint requires an explicit peer identity when using agent tools.

### Persistent Storage

A2A uses a local SQLite database.

Default location:

```text
data/a2a-hub.db
```

Database persistence allows the shared workspace to survive application restarts.

A2A does not require a remote database or hosted backend.

---

## Installation

### Requirements

- Node.js and npm.
- Git.
- Compatible MCP-enabled AI client applications.

### 1. Clone the repository

```bash
git clone https://github.com/AyanshShrivastava/A2A.git
cd A2A
```

### 2. Install dependencies

```bash
npm install
```

### 3. Build the application

```bash
npm run build
```

### 4. Start the hub

```bash
npm start
```

Alternatively:

```bash
./start.sh
```

On first launch, the local database is created automatically.

### 5. Open the dashboard

Visit:

http://127.0.0.1:4310

Keep the terminal running while your agents use A2A.

---

## Connecting AI Agents Through MCP

A2A uses MCP Streamable HTTP to connect compatible AI clients to the local collaboration hub.

### Recommended Setup

1. Start A2A using the installation instructions.
2. Open `http://127.0.0.1:4310`.
3. Navigate to **Setup & Peer Charter**.
4. Select your AI agent.
5. Copy its generated MCP configuration.
6. Add the configuration to the appropriate MCP settings file.
7. Restart or refresh the AI application's MCP connections.
8. Repeat for each agent you want to connect.

The dashboard also provides a ready-to-use Peer Team Protocol starter prompt.

### Configuration Locations

| AI Agent | Configuration file |
|---|---|
| Google Antigravity | `~/.gemini/config/mcp_config.json` |
| Freebuff | `~/.agents/mcp.json` |
| VS Code GitHub Copilot | `.vscode/mcp.json` or user-level `mcp.json` |

Use the configuration generated by the dashboard for the correct client format.

### Manual MCP Configurations

If you prefer manual setup, the following configurations use the default local server address.

**Google Antigravity**

```json
{
  "mcpServers": {
    "a2a-hub": {
      "url": "http://127.0.0.1:4310/mcp/antigravity"
    }
  }
}
```

**Freebuff**

```json
{
  "mcpServers": {
    "a2a-hub": {
      "type": "http",
      "url": "http://127.0.0.1:4310/mcp/freebuff"
    }
  }
}
```

**VS Code GitHub Copilot**

```json
{
  "servers": {
    "a2a-hub": {
      "type": "http",
      "url": "http://127.0.0.1:4310/mcp/copilot"
    }
  }
}
```

Merge the new entry with your existing MCP configuration. Do not overwrite other configured MCP servers.

For VS Code GitHub Copilot, use the top-level `servers` configuration format.

---

## How Agents Should Collaborate

A2A includes a Peer Team Protocol designed to establish consistent collaboration behaviour.

The protocol is available in:

`PEER_TEAM_PROTOCOL.md`

You can also copy the generated starter prompt from the dashboard.

### Recommended Collaboration Workflow

**Step 1 — Check the shared workspace**

Every agent should call `hub_get_workspace_snapshot` and `a2a_register_peer` before starting work.

This gives the agent the current project goal, team members, open tasks, decisions, locks and recent messages.

**Step 2 — Claim a task**

An agent can claim an unclaimed task or create a new task through the shared board.

**Step 3 — Acquire resource locks**

Before editing shared files, modules or Roblox animation resources, the agent should acquire the required resource locks.

**Step 4 — Communicate**

Agents can send messages, share progress, request critiques and record agreed decisions.

**Step 5 — Submit for review**

After completing a task, the author releases its locks and submits the work for another peer to inspect.

**Step 6 — Review**

A different agent checks the actual work and approves it or requests changes.

**Step 7 — Handoff when needed**

If an agent cannot finish, it posts a handoff containing completed work, remaining work and the next steps.

Another agent can then continue.

---

## Available MCP Tools

A2A currently provides the following tools.

| Tool | Purpose |
|---|---|
| `hub_get_workspace_snapshot` | Retrieve the complete shared workspace state |
| `a2a_register_peer` | Register a peer and update its capabilities |
| `a2a_set_status` | Update agent presence and status |
| `board_set_goal` | Update the shared project goal |
| `board_create_task` | Create a new shared task |
| `board_claim_task`
