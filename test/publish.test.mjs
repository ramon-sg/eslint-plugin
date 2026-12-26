/** @file Tests for the publish step of the workflow, run against a fake `npm`. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const { name, version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

/**
 * The script of the publish step.
 * @returns {string} The lines under its `run: |`, without indentation.
 */
function publishScript() {
  const workflow = readFileSync(join(root, ".github/workflows/publish.yml"), "utf8");
  const step = /- name: Publish to npm\n +run: \|\n((?: {10}.*\n?)+)/.exec(workflow);
  assert.ok(step, "no publish step");

  return step[1].replaceAll(/^ {10}/gm, "");
}

/**
 * Runs the publish step with an `npm` that only answers and takes notes.
 * @param {string} view - Shell lines that play `npm view`.
 * @returns {{ output: string, calls: string[] }} What it printed and asked of `npm`.
 */
function publish(view) {
  const script = publishScript();
  const dir = mkdtempSync(join(tmpdir(), "ramon-sg-publish-"));
  const log = join(dir, "calls");

  try {
    writeFileSync(
      join(dir, "npm"),
      `#!/bin/sh\necho "$@" >> "${log}"\nif [ "$1" = view ]; then\n${view}\nfi\n`,
    );
    chmodSync(join(dir, "npm"), 0o755);
    const output = execFileSync("bash", ["-e", "-c", script], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}` },
    });

    return { output, calls: readFileSync(log, "utf8").trim().split("\n") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const published = "publish --ignore-scripts --access public --provenance";

test("skips a version npm already has, and says so", () => {
  const { output, calls } = publish(`echo ${version}`);

  assert.deepEqual(calls, [`view ${name}@${version} version`]);
  assert.match(output, new RegExp(`${name}@${version} is already on npm`));
});

test("publishes a new version of a published package", () => {
  assert.equal(publish("exit 0").calls.at(-1), published);
});

test("publishes a package npm does not know", () => {
  assert.equal(publish("echo E404 >&2; exit 1").calls.at(-1), published);
});

const sources = (folder, file) => readFileSync(join(root, folder, file), "utf8");
const workflows = ["publish.yml", "test.yml"].map((file) =>
  sources(".github/workflows", file),
);

/**
 * One job of the publish workflow.
 * @param {string} job - Name of the job.
 * @returns {string} Its lines.
 */
function jobOf(job) {
  const [, lines] = new RegExp(`\\n  ${job}:\\n((?:(?: {4}.*)?\\n)+)`).exec(
    workflows[0],
  ) ?? [null, ""];

  return lines;
}

/**
 * What the steps of a job run or use, in order.
 * @param {string} job - Name of the job.
 * @returns {string[]} One entry per step; a block script is just `|`.
 */
const stepsOf = (job) =>
  [...jobOf(job).matchAll(/^ {6}(?:- |- name: .*\n {8})(?:run|uses): ([^\s@]+.*)$/gm)].map(
    ([, step]) => step.replace(/@.*/, ""),
  );

test("only the publish job can sign as the package, and it waits for the tests", () => {
  assert.equal(workflows[0].match(/id-token: write/g).length, 1);
  assert.match(jobOf("publish"), /id-token: write/);
  assert.match(jobOf("publish"), /needs: test\n/);
  assert.match(jobOf("test"), /node: \[22, 24\]/);
  for (const workflow of workflows) {
    assert.match(workflow, /^permissions:\n {2}contents: read$/m);
  }
});

test("the publish job runs nothing that the lockfile does not pin", () => {
  assert.deepEqual(stepsOf("publish"), [
    "actions/checkout",
    "actions/setup-node",
    "npm ci --ignore-scripts",
    "npm run build",
    "|",
  ]);
  assert.doesNotMatch(jobOf("publish"), /cache:/);
});

test("actions are pinned to a commit, and checkout keeps no credentials", () => {
  for (const workflow of workflows) {
    for (const [line] of workflow.matchAll(/uses: .*/g)) {
      assert.match(line, /@[0-9a-f]{40} # v4\.\d+\.\d+$/);
    }

    assert.equal(
      workflow.match(/persist-credentials: false/g)?.length,
      workflow.match(/actions\/checkout@/g).length,
    );
  }
});

test("the tests install exact versions and run no install script", () => {
  for (const file of ["eslint.test.mjs", "oxlint.test.mjs"]) {
    const source = sources("test", file);

    assert.equal(
      source.match(/"--ignore-scripts",/g)?.length,
      source.match(/"install",/g).length,
      file,
    );
  }

  assert.doesNotMatch(sources("test", "eslint.test.mjs"), /(?:eslint|@types\/node)@(?:\d+|\$\{\w+\})["`]/);
});
