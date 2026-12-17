// Runs the browser-chrome and Rust-shell performance suites and records one
// JSON report. Usage:
//   node scripts/perf.mjs [--counts=100,300,1000,1700] [--no-ui] [--no-rust]
//                         [--rust-profile=release|debug] [--label=NAME]
// Results go to target/perf/<label>.json and the console.
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const { values: args } = parseArgs({
  options: {
    counts: { type: "string" },
    label: { type: "string" },
    "rust-profile": { type: "string" },
    "no-ui": { type: "boolean" },
    "no-rust": { type: "boolean" },
  },
});
const counts = args.counts ?? "100,300,1000,1700";
const label = args.label ?? "latest";
const rustProfile =
  args["rust-profile"] ?? (process.platform === "win32" ? "debug" : "release");
const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
const cargo = process.env.CARGO ?? resolveCargo();

function resolveCargo() {
  if (process.platform !== "win32") return "cargo";
  const which = spawnSync("rustup.exe", ["which", "cargo"], {
    encoding: "utf8",
  });
  return which.status === 0 && which.stdout.trim()
    ? which.stdout.trim()
    : "cargo.exe";
}

const records = [];
let failed = false;

function collect(output, pattern) {
  const clean = output.replace(/\u001b\[[0-9;]*m/g, "");
  for (const line of clean.split(/\r?\n/)) {
    const match = line.match(pattern);
    if (!match) continue;
    try {
      records.push(JSON.parse(match[1]));
    } catch {
      // Leave malformed output visible in the child's log.
    }
  }
}

function run(label, command, commandArgs, options = {}) {
  console.log(`\n== ${label} ==`);
  const result = spawnSync(command, commandArgs, {
    cwd: root,
    env: { ...process.env, ...options.env },
    encoding: "utf8",
    shell: options.shell ?? process.platform === "win32",
    maxBuffer: 64 * 1024 * 1024,
    timeout: options.timeout ?? 30 * 60 * 1000,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) console.error(result.error);
  if (result.status !== 0) failed = true;
  return `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
}

if (!args["no-ui"]) {
  const output = run(
    `browser chrome (${counts} tabs)`,
    pnpm,
    [
      "--dir",
      "frame",
      "exec",
      "vitest",
      "run",
      "--project",
      "component",
      "src/app/browser/tests/ShellScale.component.test.ts",
    ],
    { env: { VITE_SHELL_SCALE: counts } },
  );
  collect(output, /zephium-perf-shell\s+(\{.*\})/);
}

if (!args["no-rust"]) {
  const profileArgs = rustProfile === "release" ? ["--release"] : [];
  const output = run(
    `Rust shell (${rustProfile})`,
    cargo,
    [
      "test",
      "-p",
      "zephium-app",
      "--lib",
      "shell::tests::perf",
      ...profileArgs,
      "--",
      "--ignored",
      "--nocapture",
      "--test-threads=1",
    ],
    { shell: false },
  );
  collect(output, /zephium-perf-rust\s+(\{.*\})/);
}

const report = {
  generatedAt: new Date().toISOString(),
  platform: process.platform,
  arch: process.arch,
  counts,
  rustProfile,
  records,
};
const outDir = join(root, "target", "perf");
mkdirSync(outDir, { recursive: true });
const outFile = join(outDir, `${label}.json`);
writeFileSync(outFile, JSON.stringify(report, null, 2));
console.log(`\nReport: ${outFile}`);

const shell = records.filter((record) => record.suite === "shell");
const rust = records.filter((record) => record.suite === "rust-shell");
if (shell.length) {
  console.log("\nBrowser chrome (ms, mean/p95):");
  for (const entry of shell) {
    const timings = entry.timings;
    const pick = (name) =>
      timings[name] == null
        ? "-"
        : `${timings[name].mean}/${timings[name].p95}`;
    console.log(
      `  ${String(entry.count).padStart(5)} tabs | dom ${String(entry.structural.dom).padStart(6)} | mount ${entry.timings.mountMs} | switch ${pick("switch")} | title ${pick("title")} | unchanged ${pick("unchanged")} | delta ${pick("tabDelta")} | presentation ${pick("presentation")} | wire ${pick("wire")}`,
    );
  }
}
if (rust.length) {
  console.log("\nRust shell (ms, mean/p95):");
  for (const entry of rust) {
    console.log(
      `  ${String(entry.n).padStart(5)} tabs | ${entry.scenario.padEnd(22)} | ${entry.mean}/${entry.p95}${entry.bytes ? ` | ${entry.bytes} B` : ""}`,
    );
  }
}
if (failed) {
  console.error("\nOne or more performance suites failed.");
  process.exit(1);
}
