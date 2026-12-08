export interface Agent {
  id: number;
  name: string;
  slug: string;
  integration_type: string;
  status: string;
  risk_score?: number | null;
  created_at?: string | null;
}

export interface AgentCredential {
  id: number;
  name?: string | null;
  display_prefix: string;
  scopes: string[];
  secret?: string;
}

export interface Policy {
  id: number;
  ai_agent_id: number;
  default_action: string;
  hourly_request_quota?: number | null;
  daily_request_quota?: number | null;
}

export interface PolicyDecision {
  decision: "allow" | "deny" | "require_approval" | "rate_limited";
  reason: string;
  matched_rule_type?: string | null;
  matched_permission_id?: number | null;
  evaluation_id: string;
}

export interface CreateAgentResponse {
  agent: Agent;
  credential: AgentCredential;
  notice: string;
}

export interface HeartbeatResult {
  recorded: boolean;
  active_seconds_today: number;
  org_active_seconds_today: number;
}

export interface ClientOptions {
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  maxRetries?: number;
}

export interface RequestOptions {
  method: "GET" | "POST" | "PUT" | "DELETE";
  path: string;
  body?: unknown;
  query?: Record<string, string | number | undefined>;
}