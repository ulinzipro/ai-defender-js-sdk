import type { Client } from "./client";
import { UlinziproError } from "./client";

export class GovernanceError extends UlinziproError {
  constructor(
    message: string,
    public evaluationId?: string
  ) {
    super(message);
    this.name = "GovernanceError";
  }
}

export class PermissionDenied extends GovernanceError {
  constructor(message: string, evaluationId?: string) {
    super(message, evaluationId);
    this.name = "PermissionDenied";
  }
}

export class ApprovalRequired extends GovernanceError {
  constructor(message: string, evaluationId?: string) {
    super(message, evaluationId);
    this.name = "ApprovalRequired";
  }
}

export interface GovernedOptions {
  agentId: number;
  action: string;
  target?: string;
  context?: Record<string, unknown>;
}

export function governed<Args extends unknown[], R>(
  client: Client,
  options: GovernedOptions,
  fn: (...args: Args) => Promise<R>
): (...args: Args) => Promise<R> {
  const correlationId = randomId();

  return async (...args: Args): Promise<R> => {
    await checkPolicy(client, options, correlationId);

    const start = performance.now();
    try {
      const result = await fn(...args);
      const duration = Math.round(performance.now() - start);
      await reportActivity(client, options, "success", duration, correlationId);
      return result;
    } catch (err) {
      const duration = Math.round(performance.now() - start);
      await reportActivity(client, options, "failure", duration, correlationId);
      throw err;
    }
  };
}

export class GovernedProxy {
  constructor(
    private client: Client,
    private options: { agentId: number }
  ) {}

  wrap<T extends Record<string, (...args: any[]) => Promise<any>>>(
    action: string,
    target: string,
    methods: T
  ): T {
    const wrapped: any = {};
    for (const [key, fn] of Object.entries(methods)) {
      wrapped[key] = governed(
        this.client,
        {
          agentId: this.options.agentId,
          action,
          target,
          context: { method: key },
        },
        fn
      );
    }
    return wrapped as T;
  }
}

async function checkPolicy(
  client: Client,
  options: GovernedOptions,
  correlationId: string
): Promise<void> {
  const response = await client.policies.evaluate(
    options.agentId,
    options.action,
    options.target,
    { ...(options.context || {}), correlation_id: correlationId }
  );

  const decision = response.evaluation.decision;

  if (decision === "allow") return;

  if (decision === "require_approval") {
    throw new ApprovalRequired(
      `Action requires approval: ${response.evaluation.reason}`,
      response.evaluation.evaluation_id
    );
  }

  throw new PermissionDenied(
    `Action denied: ${response.evaluation.reason}`,
    response.evaluation.evaluation_id
  );
}

async function reportActivity(
  client: Client,
  options: GovernedOptions,
  outcome: string,
  durationMs: number,
  correlationId: string
): Promise<void> {
  try {
    await client.events.reportActivity(options.agentId, {
      action: options.action,
      target: options.target,
      outcome,
      duration_ms: durationMs,
      context: { ...(options.context || {}), correlation_id: correlationId },
    });
  } catch {
    // Never let reporting failure break the customer's code
  }
}

function randomId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}