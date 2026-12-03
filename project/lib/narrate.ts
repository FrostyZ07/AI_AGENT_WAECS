// Turns raw audit entries into first-person sentences. Pure TypeScript (no React, no server-only imports),
// so client components can use it too. Every line maps to a real audit event: nothing is invented.
import type { Approval, AuditEntry, Meeting, Mood, Request, Status } from "@/lib/types";

export type NarrateCtx = { requests: Request[]; approvals: Approval[]; meetings: Meeting[] };

export type Line = {
  id: number;
  at: string;
  icon: string; // lucide icon name
  text: string;
  tone: "agent" | "you" | "ok" | "warn" | "danger" | "quiet";
  href?: string;
  requestId?: string;
  approvalId?: string;
};

export type Story = {
  key: string;
  at: string;
  headline: string;
  steps: Line[];
  requestId?: string;
  raw: AuditEntry[];
};

const HELD_TYPES = ["payment", "travel", "sensitive", "review"];

// ---------- small helpers ----------

const str = (d: Record<string, unknown>, k: string): string | undefined => {
  const v = d[k];
  return typeof v === "string" && v.trim() ? v : undefined;
};
const num = (d: Record<string, unknown>, k: string): number => {
  const v = d[k];
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
};

/** "Priya Sharma <p@x.com>" -> "Priya"; "p@x.com" -> "p". */
export function firstName(from?: string | null): string {
  if (!from) return "someone";
  const named = from.replace(/<[^>]*>/g, "").replace(/["']/g, "").trim();
  if (named && !named.includes("@")) return named.split(/\s+/)[0];
  const email = (from.match(/<([^>]+)>/)?.[1] ?? from).trim();
  const local = email.split("@")[0];
  return local || "someone";
}

const clip = (s: string, n = 50) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const quote = (s?: string | null) => (s ? `'${clip(s)}'` : "an email");

function findRequest(ctx: NarrateCtx, requestId?: string): { from?: string | null; subject?: string | null } {
  if (!requestId) return {};
  const r = ctx.requests.find((x) => x.id === requestId);
  if (r) return r;
  const a = ctx.approvals.find((x) => x.requestId === requestId);
  return a ?? {};
}

const isQuota = (text: string) => /429|RESOURCE_EXHAUSTED/i.test(text);

// ---------- narrate ----------

export function narrate(entry: AuditEntry, ctx: NarrateCtx): Line | null {
  const d = entry.details ?? {};
  const requestId = str(d, "requestId");
  const req = findRequest(ctx, requestId);
  const subj = quote(req.subject);
  const base: { id: number; at: string; requestId?: string; approvalId?: string } = { id: entry.id, at: entry.at, requestId };
  const line = (icon: string, text: string, tone: Line["tone"], href?: string): Line => ({ ...base, icon, text, tone, ...(href ? { href } : {}) });

  switch (entry.event) {
    case "triage": {
      const sensitive = str(d, "triage") === "sensitive";
      const who = req.from ? `${firstName(req.from)}'s email` : "an email";
      const about = req.subject ? ` about ${quote(req.subject)}` : "";
      return line("MailOpen", `Read ${who}${about} — ${sensitive ? "sensitive" : "routine"}`, sensitive ? "you" : "agent");
    }
    case "approval_created": {
      const type = str(d, "type") ?? "reply";
      const approval = ctx.approvals.find((a) => a.id === str(d, "approvalId"));
      const from = approval?.from ?? req.from;
      const subject = quote(approval?.subject ?? req.subject);
      const who = firstName(from);
      if (type === "reply") return line("FileText", `Drafted a reply to ${who}`, "agent", "/decide");
      if (type === "meeting") return line("CalendarPlus", `Proposed a meeting with ${who}`, "agent", "/decide");
      if (type === "review") return line("Flag", `Flagged ${subject} for your review`, "you", "/decide");
      return line("ShieldAlert", `Held ${subject} for you — ${HELD_PHRASE[type] ?? "it needs your sign-off"}`, "you", "/decide");
    }
    case "approval_decided": {
      const approval = ctx.approvals.find((a) => a.id === str(d, "approvalId"));
      // Decisions carry approvalId only: borrow the approval's request so the line joins its email's thread.
      base.requestId = base.requestId ?? approval?.requestId ?? undefined;
      base.approvalId = str(d, "approvalId");
      const status = str(d, "status");
      const note = str(d, "note");
      const type = approval?.type ?? "reply";
      const who = firstName(approval?.from);
      const subject = quote(approval?.subject ?? approval?.title);
      if (status === "rejected") {
        const what = type === "reply" ? `the reply to ${who}` : type === "meeting" ? `the meeting with ${who}` : subject;
        const redraft = note && (type === "reply" || type === "meeting");
        return line("Undo2", `Dropped ${what}${redraft ? " — I'll redraft it" : ""}`, "quiet");
      }
      if (type === "reply") return line("Send", `Sent your reply to ${who}`, "ok");
      if (type === "meeting") return line("CalendarCheck", `Booked ${quote(approval?.title ?? approval?.subject)}`, "ok");
      if (type === "review") return line("CheckCheck", `Marked ${subject} as seen`, "ok");
      return line("BadgeCheck", `Recorded your sign-off on ${subject}`, "ok");
    }
    case "meeting_prepared": {
      const m = ctx.meetings.find((x) => x.id === str(d, "eventId"));
      const docs = num(d, "docs");
      return line("NotebookPen", `${m ? `Prepared you for ${quote(m.title)}` : "Prepared a meeting brief"} · ${docs} ${docs === 1 ? "doc" : "docs"}`, "agent", "/schedule");
    }
    case "brief_generated":
      return line("Sparkles", `Wrote today's briefing${d.emailed ? " and emailed it" : ""}`, "agent", "/home");
    case "mail_fetched": {
      const n = num(d, "count");
      return line("Inbox", `Picked up ${n} new ${n === 1 ? "email" : "emails"}`, "agent");
    }
    case "mail_skipped":
      return line("Archive", `Set aside ${num(d, "count")} newsletters and no-reply emails`, "quiet");
    case "guardrail_escalation": {
      const cat = str(d, "category") ?? "something sensitive";
      return line("ShieldAlert", `Stopped on ${subj} — it mentions ${cat}, your rule says ask you`, "you", "/decide");
    }
    case "escalation_alert_sent": {
      const cat = str(d, "category");
      return line("BellRing", `Alerted you about ${subj}${cat ? ` (${cat})` : ""}`, "you");
    }
    case "follow_up_added":
      return line("ListPlus", `Noted a follow-up: ${clip(str(d, "task") ?? "a task", 70)}`, "agent");
    case "follow_up_done":
      return line("ListChecks", "Closed a follow-up", "ok");
    case "agent_error": {
      const err = String(d.error ?? "");
      return isQuota(err)
        ? line("Hourglass", `Hit my AI limit on ${subj} — I'll retry`, "warn")
        : line("TriangleAlert", `Couldn't finish ${subj} — I'll try again`, "danger");
    }
    case "leak_blocked":
      return line("ShieldOff", "Blocked a draft that might have leaked private info", "you");
    case "needs_review":
      return line("CircleHelp", `Wasn't sure about ${subj} — left it for you`, "you", "/decide");
    default:
      return null;
  }
}

// ---------- time ----------

/** "YYYY-MM-DD HH:MM:SS" in the principal's local time -> epoch ms (parsed as local). */
export function parseAuditTime(at: string): number {
  const m = at.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return Date.parse(at) || 0;
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], m[6] ? +m[6] : 0).getTime();
}

// Status timestamps may be ISO (with zone) or the audit format.
function parseStamp(s: string): number {
  return /^\d{4}-\d{2}-\d{2} \d{2}:/.test(s) ? parseAuditTime(s) : Date.parse(s) || 0;
}

export function relativeTime(ms: number, now: number): string {
  const diff = now - ms;
  if (diff < 45_000) return "just now";
  const min = Math.round(diff / 60_000);
  if (min < 60) return `${Math.max(min, 1)} min ago`;
  const hours = Math.floor(diff / 3_600_000);
  if (hours < 24) {
    const a = new Date(ms);
    const b = new Date(now);
    if (a.getDate() === b.getDate()) return `${hours}h ago`;
  }
  const startOf = (t: number) => new Date(new Date(t).setHours(0, 0, 0, 0)).getTime();
  const days = Math.round((startOf(now) - startOf(ms)) / 86_400_000);
  if (days <= 1) return "yesterday";
  return `${days} days ago`;
}

// ---------- mood ----------

export function deriveMood(status: Status | null, pendingCount: number, offline: boolean): Mood {
  if (offline) return "offline";
  if (status?.degraded) return "degraded";
  if (status?.busy) return "working";
  if (pendingCount > 0) return "needs-you";
  if (status?.lastPollAt) {
    const last = parseStamp(status.lastPollAt);
    if (last && Date.now() - last <= 2 * status.pollMinutes * 60_000) return "caught-up";
  }
  return "idle";
}

// ---------- summaries ----------

export function summarizeSince(entries: AuditEntry[], sinceMs: number) {
  const s = { emailsRead: 0, repliesDrafted: 0, meetingsProposed: 0, held: 0, meetingsPrepared: 0, setAside: 0, briefs: 0, errors: 0, quotaHits: 0 };
  for (const e of entries) {
    if (parseAuditTime(e.at) < sinceMs) continue;
    const d = e.details ?? {};
    switch (e.event) {
      case "mail_fetched": s.emailsRead += num(d, "count"); break;
      case "mail_skipped": s.setAside += num(d, "count"); break;
      case "approval_created": {
        const t = str(d, "type");
        if (t === "reply") s.repliesDrafted++;
        else if (t === "meeting") s.meetingsProposed++;
        else if (t && HELD_TYPES.includes(t)) s.held++;
        break;
      }
      case "meeting_prepared": s.meetingsPrepared++; break;
      case "brief_generated": s.briefs++; break;
      case "agent_error":
        s.errors++;
        if (isQuota(String(d.error ?? ""))) s.quotaHits++;
        break;
    }
  }
  return s;
}

// ---------- stories ----------

const SIGNIFICANCE = ["approval_created", "guardrail_escalation", "triage"];

export function groupStories(entries: AuditEntry[], ctx: NarrateCtx): Story[] {
  // Decisions carry approvalId, not requestId: borrow the requestId so they fold into their story.
  const approvalToRequest = new Map<string, string>();
  for (const a of ctx.approvals) if (a.requestId) approvalToRequest.set(a.id, a.requestId);
  for (const e of entries) {
    const aid = str(e.details ?? {}, "approvalId");
    const rid = str(e.details ?? {}, "requestId");
    if (aid && rid) approvalToRequest.set(aid, rid);
  }

  const oldestFirst = [...entries].sort((a, b) => a.id - b.id);
  const groups = new Map<string, { steps: Line[]; raw: AuditEntry[]; requestId?: string }>();

  for (const e of oldestFirst) {
    const d = e.details ?? {};
    const requestId = str(d, "requestId") ?? (e.event === "approval_decided" ? approvalToRequest.get(str(d, "approvalId") ?? "") : undefined);
    let step = narrate(e, ctx);
    if (!step && e.event === "tool_call" && requestId) {
      step = { id: e.id, at: e.at, icon: "Wrench", text: `Used tool: ${str(d, "tool") ?? str(d, "name") ?? "a tool"}`, tone: "quiet", requestId };
    }
    if (!step) continue;
    if (requestId && !step.requestId) step = { ...step, requestId };
    const key = requestId ? `req:${requestId}` : `evt:${e.id}`;
    const g = groups.get(key) ?? { steps: [], raw: [], requestId };
    g.steps.push(step);
    g.raw.push(e);
    groups.set(key, g);
  }

  const stories: Story[] = [];
  for (const [key, g] of groups) {
    let head = g.steps[0];
    for (const ev of SIGNIFICANCE) {
      const idx = g.raw.findIndex((r) => r.event === ev);
      if (idx >= 0) {
        // approval_created: prefer the latest one (the final outcome of the story).
        const last = g.raw.map((r) => r.event).lastIndexOf(ev);
        head = g.steps[ev === "approval_created" ? last : idx];
        break;
      }
    }
    const newest = g.raw[g.raw.length - 1];
    stories.push({ key, at: newest.at, headline: head.text, steps: g.steps, requestId: g.requestId, raw: g.raw });
  }

  const maxId = (s: Story) => s.raw[s.raw.length - 1].id;
  return stories.sort((a, b) => parseAuditTime(b.at) - parseAuditTime(a.at) || maxId(b) - maxId(a));
}

// ---------- learning ----------

export function learnFromDecisions(entries: AuditEntry[]) {
  const typeOf = new Map<string, string>();
  for (const e of entries) {
    if (e.event === "approval_created") {
      const id = str(e.details ?? {}, "approvalId");
      const t = str(e.details ?? {}, "type");
      if (id && t) typeOf.set(id, t);
    }
  }
  const out = {
    total: 0,
    approved: 0,
    rejected: 0,
    editedCount: 0,
    avgLengthChangePct: null as number | null,
    byType: {} as Record<string, { approved: number; rejected: number }>,
  };
  const changes: number[] = [];
  for (const e of entries) {
    if (e.event !== "approval_decided") continue;
    const d = e.details ?? {};
    const status = str(d, "status");
    if (status !== "approved" && status !== "rejected") continue;
    out.total++;
    const type = typeOf.get(str(d, "approvalId") ?? "") ?? "unknown";
    const bucket = (out.byType[type] ??= { approved: 0, rejected: 0 });
    if (status === "approved") {
      out.approved++;
      bucket.approved++;
    } else {
      out.rejected++;
      bucket.rejected++;
    }
    if (d.edited) {
      out.editedCount++;
      const orig = (d.original as { draft?: unknown } | undefined)?.draft;
      const fin = (d.final as { draft?: unknown } | undefined)?.draft;
      if (typeof orig === "string" && typeof fin === "string" && orig.length > 0) {
        changes.push(((fin.length - orig.length) / orig.length) * 100);
      }
    }
  }
  if (changes.length) out.avgLengthChangePct = Math.round(changes.reduce((a, b) => a + b, 0) / changes.length);
  return out;
}

// ---------- inbox verdicts ----------

export type Verdict = {
  label: string;
  tone: "agent" | "you" | "ok" | "quiet";
  /** needs = waiting on the principal; handled = finished; waiting = waiting on me (the agent). */
  group: "needs" | "handled" | "waiting";
};

/** What I did with one request, derived only from its `processed` flag and linked approvals. */
export function inboxVerdict(r: Request, approvals: Approval[]): Verdict {
  const mine = approvals.filter((a) => a.requestId === r.id);
  const pending = mine.find((a) => a.status === "pending");
  if (pending) {
    if (pending.type === "reply") return { label: "I drafted a reply", tone: "agent", group: "needs" };
    if (pending.type === "meeting") return { label: "I proposed a meeting", tone: "agent", group: "needs" };
    if (pending.type === "review") return { label: "Held: I wasn't sure", tone: "you", group: "needs" };
    return { label: `Held: ${pending.type}`, tone: "you", group: "needs" };
  }
  if (mine.some((a) => a.status === "approving")) return { label: "Sending it now", tone: "agent", group: "waiting" };
  if (!r.processed) {
    return r.rejectNote
      ? { label: "You passed — I'll redraft", tone: "quiet", group: "waiting" }
      : { label: "Waiting for me", tone: "quiet", group: "waiting" };
  }
  const last = mine[mine.length - 1];
  if (last?.status === "approved") {
    if (last.type === "reply") return { label: "Sent", tone: "ok", group: "handled" };
    if (last.type === "meeting") return { label: "Booked", tone: "ok", group: "handled" };
    return { label: "Signed off", tone: "ok", group: "handled" };
  }
  if (last?.status === "rejected") {
    return r.rejectNote
      ? { label: "You passed — I'll redraft", tone: "quiet", group: "waiting" }
      : { label: "You passed", tone: "quiet", group: "handled" };
  }
  return { label: "Handled — no reply needed", tone: "quiet", group: "handled" };
}

/** requestId -> the reason I gave when triaging it (entries newest first: the latest reason wins). */
export function triageReasons(entries: AuditEntry[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of entries) {
    if (e.event !== "triage") continue;
    const id = str(e.details ?? {}, "requestId");
    const reason = str(e.details ?? {}, "reason");
    if (id && reason && !(id in out)) out[id] = reason;
  }
  return out;
}

/** Newsletters / no-reply mail I set aside on the given local day ("YYYY-MM-DD"). */
export function skippedOnDay(entries: AuditEntry[], day: string): number {
  let n = 0;
  for (const e of entries) if (e.event === "mail_skipped" && e.at.slice(0, 10) === day) n += num(e.details ?? {}, "count");
  return n;
}

// ---------- activity filters ----------

export type StoryFilter = "drafts" | "held" | "meetings" | "briefings" | "problems";
export const STORY_FILTERS: { key: StoryFilter; label: string }[] = [
  { key: "drafts", label: "Drafts" },
  { key: "held", label: "Held" },
  { key: "meetings", label: "Meetings" },
  { key: "briefings", label: "Briefings" },
  { key: "problems", label: "Problems" },
];

/** Which filter buckets a story belongs to, from its raw audit entries. */
export function storyCategories(story: Story, ctx: NarrateCtx): Set<StoryFilter> {
  const out = new Set<StoryFilter>();
  for (const e of story.raw) {
    const d = e.details ?? {};
    switch (e.event) {
      case "approval_created": {
        const t = str(d, "type");
        if (t === "reply") out.add("drafts");
        else if (t === "meeting") { out.add("drafts"); out.add("meetings"); }
        else if (t) out.add("held");
        break;
      }
      case "approval_decided": {
        const a = ctx.approvals.find((x) => x.id === str(d, "approvalId"));
        if (a?.type === "meeting") out.add("meetings");
        break;
      }
      case "meeting_prepared": out.add("meetings"); break;
      case "guardrail_escalation": case "escalation_alert_sent": case "needs_review": out.add("held"); break;
      case "leak_blocked": out.add("held"); out.add("problems"); break;
      case "brief_generated": out.add("briefings"); break;
      case "agent_error": out.add("problems"); break;
    }
  }
  return out;
}

// ---------- learning, with sample sizes ----------

/** learnFromDecisions plus how many edits actually had both drafts to compare (the sample behind avgLengthChangePct). */
export function learnProfile(entries: AuditEntry[]) {
  let lengthSamples = 0;
  for (const e of entries) {
    const d = e.details ?? {};
    if (e.event !== "approval_decided" || !d.edited) continue;
    const orig = (d.original as { draft?: unknown } | undefined)?.draft;
    const fin = (d.final as { draft?: unknown } | undefined)?.draft;
    if (typeof orig === "string" && typeof fin === "string" && orig.length > 0) lengthSamples++;
  }
  return { ...learnFromDecisions(entries), lengthSamples };
}

// ---------- decision-card helpers ----------

/** Today as YYYY-MM-DD in the given IANA timezone (falls back to UTC if it is invalid). */
export function todayIn(tz?: string | null): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz || undefined, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/** "2026-11-29 09:14:02" -> "09:14" today, else "29 Nov 09:14". */
export function stampLabel(at: string, today: string): string {
  const date = at.slice(0, 10);
  const time = at.slice(11, 16);
  if (date === today) return time;
  const m = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return time || at;
  const short = new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return `${short} ${time}`;
}

/**
 * approvalId -> the reason I held/proposed it. Newest `triage.reason` for the request wins; otherwise the
 * `guardrail_escalation` category. Approvals with neither are left out (the card falls back to the type).
 * Entries are expected newest first, as /audit returns them.
 */
export function approvalWhy(approvals: Approval[], triage: AuditEntry[], guard: AuditEntry[]): Record<string, string> {
  const reasonByRequest = new Map<string, string>();
  for (const e of triage) {
    const rid = str(e.details ?? {}, "requestId");
    const reason = str(e.details ?? {}, "reason");
    if (rid && reason && !reasonByRequest.has(rid)) reasonByRequest.set(rid, reason);
  }
  const categoryByRequest = new Map<string, string>();
  for (const e of guard) {
    const rid = str(e.details ?? {}, "requestId");
    const cat = str(e.details ?? {}, "category");
    if (rid && cat && !categoryByRequest.has(rid)) categoryByRequest.set(rid, cat);
  }
  const out: Record<string, string> = {};
  for (const a of approvals) {
    if (!a.requestId) continue;
    const reason = reasonByRequest.get(a.requestId);
    if (reason) {
      out[a.id] = reason;
      continue;
    }
    const cat = categoryByRequest.get(a.requestId);
    if (cat) out[a.id] = `It mentions '${cat}' — your rule says I must ask you.`;
  }
  return out;
}

/** The `approval_decided` entries as {approvalId, status, at}, newest first. */
export function decidedEntries(entries: AuditEntry[]): { approvalId: string; status: string; at: string }[] {
  const out: { approvalId: string; status: string; at: string }[] = [];
  for (const e of entries) {
    if (e.event !== "approval_decided") continue;
    const approvalId = str(e.details ?? {}, "approvalId");
    const status = str(e.details ?? {}, "status");
    if (approvalId && status) out.push({ approvalId, status, at: e.at });
  }
  return out;
}

// ---------- shared helpers for the handover, command bar and read-aloud ----------

const SUMMARY_EVENTS = ["mail_fetched", "mail_skipped", "approval_created", "meeting_prepared", "brief_generated", "agent_error"];

/** Only what summarizeSince reads, so client components get small, serializable props. */
export function trimSummaryEntries(entries: AuditEntry[]): AuditEntry[] {
  return entries
    .filter((e) => SUMMARY_EVENTS.includes(e.event))
    .map((e) => {
      const d = e.details ?? {};
      return {
        id: e.id,
        at: e.at,
        event: e.event,
        details: {
          ...(typeof d.count === "number" ? { count: d.count } : {}),
          ...(typeof d.type === "string" ? { type: d.type } : {}),
          ...(typeof d.error === "string" ? { error: d.error.slice(0, 200) } : {}),
        },
      };
    });
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** First-person phrases for the non-zero parts of a summary: "read 14 emails", "drafted 4 replies"... */
export function summaryParts(s: ReturnType<typeof summarizeSince>): string[] {
  const parts: string[] = [];
  if (s.emailsRead) parts.push(`read ${plural(s.emailsRead, "email", "emails")}`);
  if (s.repliesDrafted) parts.push(`drafted ${plural(s.repliesDrafted, "reply", "replies")}`);
  if (s.meetingsProposed) parts.push(`proposed ${plural(s.meetingsProposed, "meeting", "meetings")}`);
  if (s.held) parts.push(`held ${s.held} for you`);
  if (s.meetingsPrepared) parts.push(`prepared ${plural(s.meetingsPrepared, "meeting", "meetings")}`);
  if (s.setAside) parts.push(`set aside ${plural(s.setAside, "newsletter or no-reply email", "newsletters and no-reply emails")}`);
  if (s.briefs) parts.push("wrote your briefing");
  if (s.quotaHits) parts.push(`hit my AI limit ${plural(s.quotaHits, "time", "times")}`);
  return parts;
}

export function joinParts(parts: string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** The first real line of a briefing, with markdown marks stripped, for the handover. */
export function firstBriefLine(text: string | null | undefined, max = 180): string | null {
  for (const raw of (text ?? "").split("\n")) {
    const line = raw.replace(/^[\s#>*\-•\d.)]+/, "").replace(/[*_`]/g, "").trim();
    if (line) return clip(line, max);
  }
  return null;
}

/** What I say out loud for "Read me what needs me": built only from the pending approvals' own summaries. */
export function needsScript(items: { summary: string }[], total: number): string {
  if (total === 0 || items.length === 0) return "";
  const ordinal = ["First", "Second", "Third"];
  const sentence = (s: string) => s.trim().replace(/[.!?…]+$/, "");
  const head = total === 1 ? "You have 1 thing waiting." : `You have ${total} things waiting.`;
  const body = items.slice(0, 3).map((it, i) => `${ordinal[i]}, ${sentence(it.summary)}.`);
  const rest = total - Math.min(items.length, 3);
  return [head, ...body, rest > 0 ? `And ${rest} more after that.` : "", "Nothing goes out until you say so."].filter(Boolean).join(" ");
}

const HELD_PHRASE: Record<string, string> = {
  payment: "it looks like a payment",
  travel: "it looks like a travel booking",
  sensitive: "it looks sensitive",
};

/** "2026-11-28" -> "Today" / "Yesterday" / "Sat 28 Nov". */
export function dayHeading(d: string, today: string, yesterday: string): string {
  if (d === today) return "Today";
  if (d === yesterday) return "Yesterday";
  const dt = new Date(`${d}T12:00:00`);
  return Number.isNaN(dt.getTime()) ? d : dt.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}
