import { spawn } from "node:child_process";
import readline from "node:readline";
import { config } from "@/lib/config";

export interface ClaudeEvent {
  type: string;
  subtype?: string;
  // result events
  result?: string;
  is_error?: boolean;
  // assistant/user message events
  message?: unknown;
  [key: string]: unknown;
}

export interface RunClaudeOptions {
  prompt: string;
  /** Working directory Claude operates in (e.g. a product repo). */
  cwd?: string;
  model?: string;
  /** Restrict the toolset, e.g. ["WebSearch", "WebFetch"]. Omit for all tools. */
  tools?: string[];
  /** Called for every stream-json event (used to persist live logs). */
  onEvent?: (event: ClaudeEvent) => void;
  /** Hard wall-clock limit in ms. Default 45 min. */
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface RunClaudeResult {
  exitCode: number;
  /** Final assistant text from the terminating `result` event. */
  resultText: string;
  /** True when Claude reported a successful result. */
  ok: boolean;
}

/**
 * Runs headless Claude Code (`claude -p`) and streams stream-json events.
 *
 * Authentication uses the logged-in Claude subscription in ~/.claude — no API
 * key required. The prompt is passed on stdin so arbitrarily long build specs
 * are safe. Output is parsed line-by-line so there is no buffer ceiling on
 * long-running builds.
 */
export function runClaude(opts: RunClaudeOptions): Promise<RunClaudeResult> {
  const {
    prompt,
    cwd,
    model = config.claudeModel,
    tools,
    onEvent,
    timeoutMs = 45 * 60 * 1000,
    signal,
  } = opts;

  const args = [
    "-p",
    "--output-format",
    "stream-json",
    "--verbose",
    "--model",
    model,
    "--dangerously-skip-permissions",
  ];
  if (tools && tools.length > 0) {
    args.push("--allowedTools", tools.join(","));
  }

  return new Promise<RunClaudeResult>((resolve) => {
    const child = spawn(config.claudeBin, args, {
      cwd: cwd ?? process.cwd(),
      env: process.env,
      stdio: ["pipe", "pipe", "pipe"],
    });

    let resultText = "";
    let ok = false;
    let settled = false;

    const timer = setTimeout(() => {
      onEvent?.({ type: "wizard_error", subtype: "timeout" });
      child.kill("SIGKILL");
    }, timeoutMs);

    const onAbort = () => child.kill("SIGKILL");
    signal?.addEventListener("abort", onAbort);

    const rl = readline.createInterface({ input: child.stdout });
    rl.on("line", (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      let evt: ClaudeEvent;
      try {
        evt = JSON.parse(trimmed);
      } catch {
        // Non-JSON noise — surface it as a raw event for the logs.
        onEvent?.({ type: "raw", result: trimmed });
        return;
      }
      if (evt.type === "result") {
        resultText = evt.result ?? "";
        ok = evt.is_error !== true && evt.subtype === "success";
      }
      onEvent?.(evt);
    });

    let stderr = "";
    child.stderr.on("data", (d) => {
      stderr += d.toString();
    });

    const finish = (exitCode: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      if (stderr.trim()) {
        onEvent?.({ type: "stderr", result: stderr.trim() });
      }
      resolve({ exitCode, resultText, ok: ok && exitCode === 0 });
    };

    child.on("error", (err) => {
      onEvent?.({ type: "wizard_error", result: String(err) });
      finish(1);
    });
    child.on("close", (code) => finish(code ?? 1));

    // Feed the prompt and close stdin.
    child.stdin.write(prompt);
    child.stdin.end();
  });
}

/** Compact a stream-json event into a human-readable log line. */
export function formatEvent(evt: ClaudeEvent): string | null {
  switch (evt.type) {
    case "system":
      return evt.subtype ? `[system] ${evt.subtype}` : null;
    case "assistant": {
      const text = extractText(evt.message);
      return text ? text : null;
    }
    case "user": {
      // Tool results come back as user messages; keep them short.
      const text = extractText(evt.message);
      return text ? `[tool result] ${truncate(text, 400)}` : null;
    }
    case "result":
      return `[result:${evt.subtype ?? "?"}] ${truncate(evt.result ?? "", 800)}`;
    case "stderr":
      return `[stderr] ${evt.result ?? ""}`;
    case "raw":
      return evt.result ?? null;
    case "wizard_error":
      return `[error] ${evt.subtype ?? ""} ${evt.result ?? ""}`.trim();
    default:
      return null;
  }
}

function extractText(message: unknown): string {
  if (!message || typeof message !== "object") return "";
  const content = (message as { content?: unknown }).content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    const parts: string[] = [];
    for (const block of content) {
      if (block && typeof block === "object") {
        const b = block as Record<string, unknown>;
        if (b.type === "text" && typeof b.text === "string") parts.push(b.text);
        else if (b.type === "tool_use" && typeof b.name === "string")
          parts.push(`→ ${b.name}(${truncate(JSON.stringify(b.input ?? {}), 200)})`);
      }
    }
    return parts.join("\n");
  }
  return "";
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n) + "…" : s;
}
