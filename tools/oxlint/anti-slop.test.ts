// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = join(__dirname, "..", "..");
const oxlint = join(root, "node_modules", ".bin", "oxlint");

const CHAINED = "anti-slop(no-chained-type-assertions)";
const OBJECT = "anti-slop(no-object-parameters)";
const SAFETY = "anti-slop(require-safety-comment-for-type-assertion)";

type Case = { file: string; code: string; rule: string; count: number };

// Cases taken from the upstream rule tests (dmmulroy/anti-slop@63dbb09, src/rules/*.test.ts),
// one file each. `count` is how many diagnostics of `rule` the file must produce.
const ruleCases: Case[] = [
  { rule: OBJECT, count: 1, code: "export function f(value: object) {}" },
  { rule: OBJECT, count: 1, code: "type Alias = object; export function f(value: Alias) {}" },
  { rule: OBJECT, count: 1, code: "export const f = (value: object | null) => value;" },
  { rule: OBJECT, count: 1, code: "export interface Consumer { consume(value: object): void }" },
  { rule: OBJECT, count: 1, code: "type Identity<T> = T; export function f(value: Identity<object>) {}" },
  { rule: OBJECT, count: 0, code: "export function f<Value extends object>(value: Value) {}" },
  { rule: OBJECT, count: 0, code: "type Alias = object; export function f<Alias>(value: Alias) {}" },
  { rule: SAFETY, count: 1, code: "type U = { id: string }; export const id = JSON.parse('{}') as U;" },
  { rule: SAFETY, count: 1, code: "type U = { id: string }; export const id = <U>JSON.parse('{}');" },
  { rule: SAFETY, count: 1, code: "type U = { id: string };\n// SAFETY:\nexport const id = JSON.parse('{}') as U;" },
  { rule: SAFETY, count: 1, code: "type U = { id: string };\nexport const id = JSON.parse('{}') as U; // SAFETY: Too late." },
  { rule: SAFETY, count: 0, code: "type U = { id: string };\n// SAFETY: The parser checked the shape.\nexport const id = JSON.parse('{}') as U;" },
  { rule: SAFETY, count: 0, code: "export const values = [1, 2] as const;" },
  { rule: CHAINED, count: 1, code: "type U = { id: string }; export const v = (1 as unknown) as U;" },
  { rule: CHAINED, count: 1, code: "type U = { id: string }; export const v = 1 as unknown as U;" },
  { rule: CHAINED, count: 0, code: "type U = { id: string }; export const v = ({ id: 'a' } as U);" },
].map((c, i) => ({ ...c, file: `src/cases/case${i}.ts` }));

// Files laid out like the project, to prove the real override globs: the two cast rules are off
// in test files and e2e/, and the object rule stays on everywhere.
const BARE_CAST = "type U = { id: string }; export const id = JSON.parse('{}') as U;\n";
const layoutCases: Case[] = [
  { file: "src/prod.ts", code: BARE_CAST, rule: SAFETY, count: 1 },
  { file: "src/page.test.ts", code: BARE_CAST, rule: SAFETY, count: 0 },
  { file: "src/view.test.tsx", code: BARE_CAST, rule: SAFETY, count: 0 },
  { file: "e2e/home.spec.ts", code: BARE_CAST, rule: SAFETY, count: 0 },
  { file: "src/helper.test.ts", code: "export function f(value: object) {}\n", rule: OBJECT, count: 1 },
];

let tempDir = "";
let diagnostics: { filename: string; code: string }[] = [];
let status: number | null = null;

beforeAll(() => {
  // The project's own .oxlintrc.json, copied to the root of a scratch project so its ignore and
  // override globs apply to the files above exactly as they apply to the real tree. Only the
  // plugin path changes, to a full path back to tools/oxlint/anti-slop/.
  // SAFETY: .oxlintrc.json is this project's file and holds the jsPlugins key.
  const config = JSON.parse(readFileSync(join(root, ".oxlintrc.json"), "utf8")) as {
    jsPlugins: { name: string; specifier: string }[];
  };
  config.jsPlugins = config.jsPlugins.map((plugin) => ({ ...plugin, specifier: join(root, plugin.specifier) }));
  tempDir = mkdtempSync(join(tmpdir(), "oxlint-test-"));
  writeFileSync(join(tempDir, ".oxlintrc.json"), JSON.stringify(config));
  for (const { file, code } of [...ruleCases, ...layoutCases]) {
    mkdirSync(join(tempDir, dirname(file)), { recursive: true });
    writeFileSync(join(tempDir, file), code);
  }
  const result = spawnSync(oxlint, ["--format", "json", "--deny-warnings", "."], { cwd: tempDir, encoding: "utf8" });
  status = result.status;
  const start = result.stdout.indexOf("{");
  if (start === -1 || (status !== 0 && status !== 1)) {
    throw new Error(`Oxlint did not produce a report (exit ${status}):\n${result.stderr}${result.stdout}`);
  }
  // SAFETY: Oxlint's --format json prints one object with a diagnostics array.
  const report = JSON.parse(result.stdout.slice(start)) as { diagnostics: { filename: string; code: string }[] };
  diagnostics = report.diagnostics;
});

afterAll(() => {
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
});

function count(file: string, rule: string): number {
  return diagnostics.filter((d) => d.filename === file && d.code === rule).length;
}

describe("anti-slop lint rules", () => {
  it("fail the lint run when any rule fires", () => {
    expect(status).toBe(1);
  });

  it.each(ruleCases)("$file: $rule fires $count time(s)", ({ file, rule, count: expected }) => {
    expect(count(file, rule)).toBe(expected);
  });

  it.each(layoutCases)("$file: $rule fires $count time(s)", ({ file, rule, count: expected }) => {
    expect(count(file, rule)).toBe(expected);
  });
});
