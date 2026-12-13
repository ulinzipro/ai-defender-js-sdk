# Ulinzipro AI Defender — JavaScript SDK

Official JavaScript/TypeScript SDK for [Ulinzipro AI Defender](https://ai.ulinzipro.com).

Register AI agents, report their activity, enforce governance policies, and stop rogue actions before they execute.

## Installation

```bash
npm install @ulinzipro/ai-defender-sdk
```

## Quickstart

```typescript
import { Client } from "@ulinzipro/ai-defender-sdk";

const client = new Client({ apiKey: "aiagt_your_token_here" });

const { agent, credential } = await client.agents.create({
  name: "my-bot",
  integration_type: "sdk_js",
});

console.log(`Agent ID: ${agent.id}`);
console.log(`Secret (save this): ${credential.secret}`);

const { evaluation } = await client.policies.evaluate(
  agent.id,
  "tool.invoke",
  "web.search"
);

if (evaluation.decision !== "allow") {
  throw new Error(`Blocked: ${evaluation.reason}`);
}

const heartbeat = await client.agents.heartbeat(agent.id);
console.log(`Active today: ${heartbeat.active_seconds_today}s`);
```

## Configuration

| Environment variable | Default | Purpose |
|---|---|---|
| `ULINZIPRO_AI_API_KEY` | Required | Your agent token, starts with `aiagt_` |
| `ULINZIPRO_AI_BASE_URL` | `https://ai.ulinzipro.com/api/ai` | API endpoint |

The client also accepts `apiKey` and `baseUrl` as constructor options, which override environment variables.

## Error handling

Every error includes the actual message from the API.

```typescript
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
    console.error("Bad request:", err.message);
  } else if (err instanceof NotFoundError) {
    console.error("Not found:", err.message);
  } else if (err instanceof UlinziproError) {
    console.error("Unexpected error:", err.message);
  } else {
    throw err;
  }
}
```

## Enforcement (v1.1.0+)

The governed wrapper enforces policy before the function executes. If the policy denies the action, the function never runs.

### Basic usage

```typescript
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
```

### What happens

1. The SDK evaluates policy before the wrapped function runs.
2. If denied, `PermissionDenied` is thrown and the function never executes.
3. If allowed, the function runs, its duration is measured, and the activity is automatically reported.

### Approval required

Some actions require human approval. If the policy returns `require_approval`, the SDK throws `ApprovalRequired`.

```typescript
import { ApprovalRequired } from "@ulinzipro/ai-defender-sdk";

try {
  await deleteAllUsers();
} catch (err) {
  if (err instanceof ApprovalRequired) {
    console.log("Waiting for human approval:", err.evaluationId);
  }
}
```

### Batch-wrapping an object

Use `GovernedProxy` when several methods should share the same action and target.

```typescript
import { GovernedProxy } from "@ulinzipro/ai-defender-sdk";

const guard = new GovernedProxy(client, { agentId: 42 });

const users = guard.wrap("db.write", "users", {
  deleteUser: async (id: number) => db.users.delete(id),
  updateUser: async (id: number, data: any) => db.users.update(id, data),
  createUser: async (data: any) => db.users.create(data),
});

await users.deleteUser(123);
await users.updateUser(1, {});
```

### Automatic audit trail

Every governed call reports:

- Action and target
- Duration in milliseconds
- Outcome (success or failure)
- Correlation ID shared across nested calls

If the wrapped function throws, the SDK reports `outcome="failure"` and re-throws the original error.

## Your agents, under your control.

## Links

- [Full documentation](https://ai.ulinzipro.com/docs/sdk/javascript)
- [Issue tracker](https://github.com/ulinzipro/ai-defender-js-sdk/issues)
- [Ulinzipro AI Defender](https://ai.ulinzipro.com)