// Thin client for the Python agent API (agent-api/). All logic lives there; this only fetches.
// Server-only: it sends the shared API key, which must never reach the browser.
import { cache } from "react";
import { connection } from "next/server";
import type { Approval, AuditEntry, FollowUp, Kpis, Meeting, Request, Status } from "@/lib/types";

export type Settings = {
  workingHours: { start: string; end: string };
  sensitiveKeywords: string[];
  replyTemplates: string[];
  timezone: string;
  briefTime: string;
  pollMinutes: number;
  attendeeAllowDomains: string[];
  reminderMinutes: number;
  escalationAlerts: boolean;
  workingDays: number[]; // 0 = Monday ... 6 = Sunday
  minNoticeMinutes: number;
};

export type State = {
  requests: Request[];
  meetings: Meeting[];
  approvals: Approval[];
  followUps: FollowUp[];
  settings: Settings;
  brief: { text: string; generatedAt: string } | null;
  google: { connected: boolean; email: string | null };
};

export const BASE = process.env.AGENT_API_URL ?? "http://localhost:8000";

// FastAPI validation errors come back as a list of {loc, msg}; turn them into one readable line.
function detailText(detail: unknown, status: number): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d: { loc?: unknown[]; msg?: string }) => `${(d.loc ?? []).slice(1).join(" › ")}: ${d.msg ?? "invalid"}`)
      .join("; ");
  }
  return `Agent API returned ${status}`;
}

// Returns the error message instead of throwing so pages and buttons can show it.
export async function callApi<T>(path: string, method = "GET", body?: unknown): Promise<{ data?: T; error?: string }> {
  const key = process.env.AGENT_API_KEY;
  if (!key) return { error: "AGENT_API_KEY is not set on the Next server. Add it to project/.env.local (same value as agent-api/.env)." };
  try {
    const res = await fetch(`${BASE}${path}`, {
      method,
      cache: "no-store",
      headers: { "X-API-Key": key, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const j = await res.json().catch(() => null);
      return { error: detailText(j?.detail, res.status) };
    }
    return { data: (await res.json()) as T };
  } catch {
    return { error: `Cannot reach the agent API at ${BASE}. Start it: cd agent-api && uv run uvicorn app.main:app --port 8000` };
  }
}

// Pages call these. connection() keeps them out of build-time prerendering: without it a build with no API key or
// no API running would bake the error message into static HTML.
// cache() dedupes the fetch within one render, so the layout and the page share a single /state call.
export const getState = cache(async () => {
  await connection();
  return callApi<State>("/state");
});
// May 404 on an older backend: callers get {error} and treat the status as unknown.
export const getStatus = cache(async () => {
  await connection();
  return callApi<Status>("/status");
});
export const getKpis = cache(async () => {
  await connection();
  return callApi<Kpis>("/kpis?days=30");
});

// The API serialises every DB query on one shared connection, so parallel audit calls queue behind each other.
// Fetch the newest 500 entries once per render and filter here instead of one request per event type.
const AUDIT_WINDOW = 500;
const getAuditLog = cache(async () => {
  await connection();
  return callApi<{ entries: AuditEntry[]; events: string[] }>(`/audit?limit=${AUDIT_WINDOW}`);
});

// Newest first. at is "YYYY-MM-DD HH:MM:SS" in the principal's timezone.
// Event-filtered reads only see the newest 500 entries overall (not 500 of that event).
export const getAudit = async (opts?: { limit?: number; event?: string }) => {
  const limit = Math.min(Math.max(opts?.limit ?? 200, 1), AUDIT_WINDOW);
  const res = await getAuditLog();
  if (!res.data) return res;
  const entries = opts?.event ? res.data.entries.filter((e) => e.event === opts.event) : res.data.entries;
  return { data: { entries: entries.slice(0, limit), events: res.data.events } };
};
