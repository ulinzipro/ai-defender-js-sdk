import type {
  Agent,
  AgentCredential,
  ClientOptions,
  CreateAgentResponse,
  HeartbeatResult,
  Policy,
  PolicyDecision,
  RequestOptions,
} from "./types";

const DEFAULT_BASE_URL = "https://ai.ulinzipro.com/api/ai";
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_RETRIES = 3;
const SDK_VERSION = "1.0.0";

export class UlinziproError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public response?: unknown
  ) {
    super(message);
    this.name = "UlinziproError";
  }
}

export class AuthenticationError extends UlinziproError {
  constructor(message: string, statusCode = 401, response?: unknown) {
    super(message, statusCode, response);
    this.name = "AuthenticationError";
  }
}

export class RateLimitError extends UlinziproError {
  constructor(message: string, statusCode = 429, response?: unknown) {
    super(message, statusCode, response);
    this.name = "RateLimitError";
  }
}

export class NotFoundError extends UlinziproError {
  constructor(message: string, statusCode = 404, response?: unknown) {
    super(message, statusCode, response);
    this.name = "NotFoundError";
  }
}

export class ValidationError extends UlinziproError {
  constructor(message: string, statusCode = 422, response?: unknown) {
    super(message, statusCode, response);
    this.name = "ValidationError";
  }
}

export class Client {
  public readonly agents: AgentsClient;
  public readonly policies: PoliciesClient;
  public readonly events: EventsClient;

  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;

  constructor(options: ClientOptions = {}) {
    this.apiKey =
      options.apiKey ||
      (typeof process !== "undefined" ? process.env.ULINZIPRO_AI_API_KEY : undefined) ||
      "";
    if (!this.apiKey) {
      throw new Error(
        "apiKey is required. Pass it as an option or set ULINZIPRO_AI_API_KEY."
      );
    }

    this.baseUrl = (options.baseUrl ||
      (typeof process !== "undefined" ? process.env.ULINZIPRO_AI_BASE_URL : undefined) ||
      DEFAULT_BASE_URL
    ).replace(/\/$/, "");
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;

    this.agents = new AgentsClient(this);
    this.policies = new PoliciesClient(this);
    this.events = new EventsClient(this);
  }

  async request<T = any>(options: RequestOptions): Promise<T> {
    let attempt = 0;
    let lastError: unknown;

    while (attempt < this.maxRetries) {
      attempt++;
      try {
        const url = new URL(`${this.baseUrl}${options.path}`);
        if (options.query) {
          for (const [k, v] of Object.entries(options.query)) {
            if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
          }
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

        let response: Response;
        try {
          response = await fetch(url.toString(), {
            method: options.method,
            headers: {
              Authorization: `Bearer ${this.apiKey}`,
              Accept: "application/json",
              "Content-Type": "application/json",
              "User-Agent": `ulinzipro-ai-js/${SDK_VERSION}`,
            },
            body: options.body ? JSON.stringify(options.body) : undefined,
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timeout);
        }

        return await this.handleResponse<T>(response);
      } catch (err) {
        lastError = err;
        if (err instanceof RateLimitError) {
          await sleep(2 ** attempt * 1000);
          continue;
        }
        if (attempt >= this.maxRetries) {
          if (err instanceof UlinziproError) throw err;
          throw new UlinziproError(
            `Request failed after ${attempt} attempts: ${(err as Error).message}`
          );
        }
        await sleep(2 ** attempt * 1000);
      }
    }

    throw new UlinziproError(
      `Request failed after ${this.maxRetries} attempts: ${String(lastError)}`
    );
  }

  private async handleResponse<T>(response: Response): Promise<T> {
    const body = (await safeJson(response)) as any;

    if (response.status === 401 || response.status === 403) {
      const msg = body?.message || "Invalid or expired API key";
      throw new AuthenticationError(msg, response.status, body);
    }
    if (response.status === 404) {
      const msg = body?.message || "Resource not found";
      throw new NotFoundError(msg, 404, body);
    }
    if (response.status === 422) {
      // 422 usually means validation failure. Extract the best message:
      //   - body.message if present
      //   - else join body.errors values
      let detail: string | undefined = body?.message;
      if (!detail && body?.errors && typeof body.errors === "object") {
        try {
          detail = Object.entries(body.errors)
            .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : v}`)
            .join("; ");
        } catch {
          detail = JSON.stringify(body.errors);
        }
      }
      throw new ValidationError(
        `Validation failed — ${detail || "unknown error"}`,
        422,
        body
      );
    }
    if (response.status === 429) {
      const msg = body?.message || "Rate limit exceeded";
      throw new RateLimitError(msg, 429, body);
    }
    if (!response.ok) {
      const msg = body?.message || `Request failed: ${response.status}`;
      throw new UlinziproError(msg, response.status, body);
    }
    return body as T;
  }
}

// ─── Resource clients ───

class AgentsClient {
  constructor(private client: Client) {}

  list(params: { status?: string; search?: string; page?: number } = {}) {
    return this.client.request({ method: "GET", path: "/agents", query: params });
  }

  create(params: {
    name: string;
    integration_type?: string;
    description?: string;
    external_agent_id?: string;
  }): Promise<CreateAgentResponse> {
    return this.client.request({
      method: "POST",
      path: "/agents",
      body: {
        integration_type: "sdk_js",
        ...params,
      },
    });
  }

  get(agentId: number): Promise<{ agent: Agent }> {
    return this.client.request({ method: "GET", path: `/agents/${agentId}` });
  }

  update(agentId: number, fields: Partial<Agent>): Promise<{ agent: Agent }> {
    return this.client.request({
      method: "PUT",
      path: `/agents/${agentId}`,
      body: fields,
    });
  }

  delete(agentId: number): Promise<void> {
    return this.client.request({ method: "DELETE", path: `/agents/${agentId}` });
  }

  suspend(agentId: number, reason?: string): Promise<{ agent: Agent }> {
    return this.client.request({
      method: "POST",
      path: `/agents/${agentId}/suspend`,
      body: { reason },
    });
  }

  resume(agentId: number): Promise<{ agent: Agent }> {
    return this.client.request({ method: "POST", path: `/agents/${agentId}/resume` });
  }

  rotateCredential(agentId: number, name?: string): Promise<{ credential: AgentCredential }> {
    return this.client.request({
      method: "POST",
      path: `/agents/${agentId}/rotate-credential`,
      body: { name },
    });
  }

  heartbeat(agentId: number): Promise<HeartbeatResult> {
    return this.client.request({
      method: "POST",
      path: `/agents/${agentId}/heartbeat`,
    });
  }
}

class PoliciesClient {
  constructor(private client: Client) {}

  get(agentId: number): Promise<{ policy: Policy; permissions: any[] }> {
    return this.client.request({ method: "GET", path: `/agents/${agentId}/policy` });
  }

  update(agentId: number, fields: Partial<Policy>): Promise<{ policy: Policy }> {
    return this.client.request({
      method: "PUT",
      path: `/agents/${agentId}/policy`,
      body: fields,
    });
  }

  addPermission(
    agentId: number,
    permission: {
      kind: "tool" | "resource" | "rate_limit";
      target: string;
      decision: "allow" | "deny" | "limit";
      requires_approval?: boolean;
      note?: string;
    }
  ) {
    return this.client.request({
      method: "POST",
      path: `/agents/${agentId}/permissions`,
      body: permission,
    });
  }

  deletePermission(agentId: number, permissionId: number): Promise<void> {
    return this.client.request({
      method: "DELETE",
      path: `/agents/${agentId}/permissions/${permissionId}`,
    });
  }

  evaluate(
    agentId: number,
    action: string,
    target?: string,
    context?: Record<string, unknown>
  ): Promise<{ evaluation: PolicyDecision }> {
    return this.client.request({
      method: "POST",
      path: `/agents/${agentId}/evaluate`,
      body: { action, target, context },
    });
  }
}

class EventsClient {
  constructor(private client: Client) {}

  reportActivity(
    agentId: number,
    activity: {
      action: string;
      target?: string;
      outcome?: string;
      duration_ms?: number;
      context?: Record<string, unknown>;
    }
  ) {
    return this.client.request({
      method: "POST",
      path: `/agents/${agentId}/evaluate`,
      body: activity,
    });
  }

  usage() {
    return this.client.request({ method: "GET", path: "/usage" });
  }

  usageForAgent(agentId: number) {
    return this.client.request({ method: "GET", path: `/usage/agents/${agentId}` });
  }
}

// ─── Helpers ───

async function safeJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text.slice(0, 500) };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}