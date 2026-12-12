# Ulinzipro AI Defender — JavaScript SDK

Official JavaScript/TypeScript SDK for [Ulinzipro AI Defender](https://ai.ulinzipro.com).
Register AI agents, report their activity, enforce governance policies, and stop rogue actions before they execute.

## Installation

```bash
npm install @ulinzipro/ai-defender-sdk
Quickstart
typescript
import { Client } from "@ulinzipro/ai-defender-sdk";

const client = new Client({ apiKey: "aiagt_your_token_here" });

// Register an agent
const { agent, credential } = await client.agents.create({
  name: "my-bot",
  integration_type: "sdk_js",
});

console.log(`Agent ID: ${agent.id}`);
console.log(`Secret (save this): ${credential.secret}`);

// Check if an action is allowed
const { evaluation } = await client.policies.evaluate(
  agent.id,
  "tool.invoke",
  "web.search"
);

if (evaluation.decision !== "allow") {
  throw new Error(`Blocked: ${evaluation.reason}`);
}

// Send a heartbeat
const heartbeat = await client.agents.heartbeat(agent.id);
console.log(`Active today: ${heartbeat.active_seconds_today}s`);
Configuration
Env var	Default	Purpose
ULINZIPRO_AI_API_KEY	(required)	Your agent token, starts with aiagt_
ULINZIPRO_AI_BASE_URL	https://ai.ulinzipro.com/api/ai	API endpoint
The client also accepts apiKey and baseUrl as constructor options, which override env vars.

Error handling
Every error includes the actual message from the API. If a request fails, you'll know why — not just that it failed.

typescript
import {
  AuthenticationError,
  RateLimitError,
  ValidationError,
  NotFoundError,
  UlinziproError,
} from "@ulinzipro/ai-defender-sdk";

try {
  await client.agents.create({ name: "my-agent" });
} catch (err) {
  if (err instanceof AuthenticationError) {
    console.error("Bad API key");
  } else if (err instanceof RateLimitError) {
    console.error("Slow down");
  } else if (err instanceof ValidationError) {
    // err.message includes the API's message, e.g.:
    // "Validation failed — Your Free plan allows 1 active agent(s)..."
    console.error("Bad request:", err.message);
  } else if (err instanceof NotFoundError) {
    console.error("Not found:", err.message);
  } else if (err instanceof UlinziproError) {
    console.error("Unexpected error:", err.message);
  } else {
    throw err;
  }
}
Enforcement (v1.1.0+)
The governed wrapper enforces policy before the function executes. If the policy denies the action, the function never runs.

This is the difference between monitoring and protection. The SDK blocks disallowed actions at the function boundary — even a compromised or careless agent cannot bypass it.

Basic usage
typescript
import { Client, governed, PermissionDenied } from "@ulinzipro/ai-defender-sdk";

const client = new Client({ apiKey: "aiagt_..." });

const searchWeb = governed(
  client,
  { agentId: 42, action: "tool.invoke", target: "web.search" },
  async (query: string) => {
    return fetch(`https://api.search.example?q=${query}`);
  }
);

try {
  const result = await searchWeb("test");
  console.log("Result:", result);
} catch (err) {
  if (err instanceof PermissionDenied) {
    console.error("Blocked:", err.message);
  }
}
What happens:

The SDK evaluates policy before searchWeb runs

If denied → PermissionDenied thrown, the wrapped function never executes

If allowed → the function runs, its duration is measured, and the activity is auto-reported

Approval required
Some actions require human approval. If the policy returns require_approval, the SDK throws ApprovalRequired:

typescript
import { ApprovalRequired } from "@ulinzipro/ai-defender-sdk";

try {
  await deleteAllUsers();
} catch (err) {
  if (err instanceof ApprovalRequired) {
    console.log("Waiting for human approval:", err.evaluationId);
    // Notify ops team with the evaluation ID, retry after approval
  }
}
Batch-wrapping an object
When you have a service class or object with multiple methods that should all be governed under the same action/target, use GovernedProxy:

typescript
import { GovernedProxy } from "@ulinzipro/ai-defender-sdk";

const guard = new GovernedProxy(client, { agentId: 42 });

const users = guard.wrap("db.write", "users", {
  deleteUser: async (id: number) => db.users.delete(id),
  updateUser: async (id: number, data: any) => db.users.update(id, data),
  createUser: async (data: any) => db.users.create(data),
});

// Every method on `users` now enforces policy
await users.deleteUser(123);  // Blocked if policy denies
await users.updateUser(1, {});  // Same policy applied
This is useful when you have a data-access layer and want to govern all its methods under a single policy check.

Automatic audit trail
Every governed call reports:

Action and target (from the wrapper options)

Duration (auto-measured, in milliseconds)

Outcome (success or failure — failure is inferred if the function throws)

Correlation ID (shared across nested calls)

You get a complete audit trail without writing a single line of reporting code. If the wrapped function throws, the SDK reports outcome="failure" and re-throws the original error — nothing is lost.

What this enables
typescript
const deleteUser = governed(
  client,
  { agentId: 42, action: "db.delete", target: "users" },
  async (userId: number) => {
    return db.users.delete(userId);
  }
);

// Even if the agent is compromised and calls deleteUser(123),
// the policy can deny based on time of day, risk score, quota, etc.
// The deletion never happens, and the attempt appears in the dashboard.
Your agents, under your control.

Links
- [Full documentation](https://ai.ulinzipro.com/docs/sdk/python)
- [Issue tracker](https://github.com/ulinzipro/ai-defender-sdks/issues)
- [Ulinzipro AI Defender](https://ai.ulinzipro.com)
<!-- mirror trigger -->
