import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

// Mirror the personal-data section of .gitignore, including ignored parent directories.
function personalData(path: string) {
  if (path.startsWith("personal-import/")) return true;
  const parts = path.split("/");
  const file = parts.pop() ?? "";
  const blocked = /(?:\.(?:sqlite|db)(?:-journal)?|-(?:wal|shm)|\.(?:xlsx|csv|xml))$/i;
  if (parts.some((part) => blocked.test(part))) return true;
  if (parts[0] === "fixtures" && /\.(?:sqlite|db|xlsx|csv)$/.test(file)) return false;
  return blocked.test(file);
}

const args = process.argv.slice(2);
if (args.length !== 0 && args.length !== 2) {
  console.error("Usage: node tools/checkChanges.ts [base head]");
  process.exit(2);
}

function commit(ref: string) {
  return execFileSync("git", ["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`], {
    encoding: "utf8",
  }).trim();
}

// Include merge resolutions without limiting traversal to the first parent.
const history = args.length ? ["--diff-merges=first-parent", args.map(commit).join("..")] : null;
const changes = history ? ["log", "--format=", ...history] : ["diff", "--cached"];
const paths = execFileSync(
  "git",
  [...changes, "--no-renames", "--diff-filter=d", "--name-only", "-z", "--"],
  { encoding: "utf8" },
);
for (const path of new Set(paths.split("\0"))) {
  if (personalData(path)) {
    console.error("Blocked personal data path", JSON.stringify(path));
    process.exitCode = 1;
  }
}
if (process.exitCode) process.exit(1);

const version = readFileSync(".gitleaks-version", "utf8").trim();
if (spawnSync("gitleaks", ["version"], { encoding: "utf8" }).stdout?.trim() !== version) {
  console.error(`Install Gitleaks ${version} on PATH. See README.md.`);
  process.exit(2);
}

const scan = spawnSync(
  "gitleaks",
  [
    "git",
    "--redact=100",
    "--report-format=json",
    "--report-path=-",
    "--exit-code=10",
    ...(history ? ["--log-opts", history.join(" ")] : ["--pre-commit", "--staged"]),
  ],
  { encoding: "utf8" },
);
// Never relay raw scanner diagnostics, source lines or commit messages.
if (scan.status === 10) {
  try {
    for (const { File, StartLine, RuleID, Commit } of JSON.parse(scan.stdout)) {
      console.error("Possible secret", JSON.stringify({ File, StartLine, RuleID, Commit }));
    }
  } catch {
    console.error("Gitleaks found possible secrets but its report was unreadable.");
  }
  process.exit(1);
}
if (scan.status !== 0) {
  console.error("Gitleaks scan failed. Check the installation and Git history.");
  process.exit(2);
}
