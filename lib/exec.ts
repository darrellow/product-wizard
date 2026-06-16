import { spawn } from "node:child_process";

export interface ExecResult {
  code: number;
  stdout: string;
  stderr: string;
}

export interface ExecOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  /** Stream combined stdout/stderr line-by-line (for live build logs). */
  onLine?: (line: string) => void;
}

/**
 * Run a command and resolve with its exit code + captured output.
 * Never rejects on non-zero exit; inspect `code`.
 */
export function exec(
  command: string,
  args: string[],
  opts: ExecOptions = {},
): Promise<ExecResult> {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd: opts.cwd,
      env: opts.env ?? process.env,
    });

    let stdout = "";
    let stderr = "";
    let leftover = "";

    const handleChunk = (chunk: Buffer, target: "out" | "err") => {
      const text = chunk.toString();
      if (target === "out") stdout += text;
      else stderr += text;
      if (opts.onLine) {
        const combined = leftover + text;
        const lines = combined.split("\n");
        leftover = lines.pop() ?? "";
        for (const line of lines) opts.onLine(line);
      }
    };

    child.stdout.on("data", (c) => handleChunk(c, "out"));
    child.stderr.on("data", (c) => handleChunk(c, "err"));

    const timer = opts.timeoutMs
      ? setTimeout(() => child.kill("SIGKILL"), opts.timeoutMs)
      : null;

    child.on("error", (err) => {
      if (timer) clearTimeout(timer);
      resolve({ code: 1, stdout, stderr: stderr + String(err) });
    });
    child.on("close", (code) => {
      if (timer) clearTimeout(timer);
      if (opts.onLine && leftover) opts.onLine(leftover);
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}
