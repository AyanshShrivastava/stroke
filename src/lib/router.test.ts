import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyPromptComplexity,
  effectiveRoutingLabel,
  extractSkillMentions,
  formatAgentBadge,
  parseKeyValueLines,
  validateMcpServerId,
  validateMcpUrl,
} from "./router.ts";

test("classifyPromptComplexity separates simple questions from complex game-dev builds", () => {
  assert.equal(classifyPromptComplexity("What does Vector3.Lerp do in Luau?"), "simple");
  assert.equal(classifyPromptComplexity("Explain closures briefly"), "simple");
  assert.equal(
    classifyPromptComplexity("Build a Roblox combat system with VFX, animation rigging, and datastore inventory"),
    "complex"
  );
  assert.equal(classifyPromptComplexity("x".repeat(260)), "complex");
});

test("extractSkillMentions deduplicates valid @skill tokens", () => {
  assert.deepEqual(
    extractSkillMentions("Use @roblox-vfx and @blender-rigging then check @roblox-vfx again"),
    ["roblox-vfx", "blender-rigging"]
  );
  assert.deepEqual(extractSkillMentions("no mentions here"), []);
});

test("validateMcpServerId and validateMcpUrl catch unsafe or incompatible entries", () => {
  assert.equal(validateMcpServerId("roblox-studio"), null);
  assert.ok(validateMcpServerId("../bad"));
  assert.ok(validateMcpServerId("has spaces"));
  assert.equal(validateMcpUrl("http://127.0.0.1:4310/mcp/freebuff"), null);
  assert.ok(validateMcpUrl("https://example.com/sse"));
  assert.ok(validateMcpUrl("ftp://bad.host/mcp"));
  assert.ok(validateMcpUrl("not-a-url"));
});

test("parseKeyValueLines skips blanks/comments and keeps = in values", () => {
  assert.deepEqual(parseKeyValueLines("# comment\nFOO=bar=baz\n\nTOKEN = abc "), {
    FOO: "bar=baz",
    TOKEN: "abc",
  });
});

test("effectiveRoutingLabel reflects escalation state honestly", () => {
  assert.equal(effectiveRoutingLabel("auto", false), "Auto · Freebuff first");
  assert.equal(effectiveRoutingLabel("auto", true), "A2A Team · 4 Agents");
  assert.equal(effectiveRoutingLabel("solo", false), "Solo · Freebuff");
  assert.equal(effectiveRoutingLabel("team", false), "Team Mode · Freebuff → A2A");
});

test("formatAgentBadge summarizes active agents and A2A state", () => {
  assert.equal(formatAgentBadge(["freebuff"], false), "Freebuff");
  assert.equal(formatAgentBadge(["freebuff", "opencode", "freepi", "kilo"], true), "4 AIs · A2A");
  assert.equal(formatAgentBadge([], true), "4 AIs · A2A");
  assert.equal(formatAgentBadge(["opencode", "kilo"], false), "2 AIs");
});
