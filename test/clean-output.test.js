import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { validateConfig } from "../src/config/schema.js";
import {
  cleanBuildOutputDirectory,
  resolveCleanableOutputPath,
  runBuildCommand
} from "../src/services/build.js";

function makeConfig(build) {
  return validateConfig({
    project: "demo-app",
    build,
    environments: {
      staging: {
        remotePath: "/var/www/demo-app/staging"
      }
    }
  });
}

async function makeProjectRoot() {
  return fs.mkdtemp(path.join(os.tmpdir(), "bdcli-clean-test-"));
}

function makeLoaded(projectRoot, build) {
  return {
    config: makeConfig(build),
    projectRoot
  };
}

test("validateConfig defaults build.cleanOutput to false", () => {
  const config = makeConfig({ command: "npm run build", output: "dist" });
  assert.equal(config.build.cleanOutput, false);
});

test("validateConfig accepts cleanOutput on build array items", () => {
  const config = makeConfig([
    { name: "h5", command: "npm run build:h5", output: "dist-h5", cleanOutput: true },
    { name: "weapp", command: "npm run build:weapp", output: "dist-weapp" }
  ]);
  assert.equal(config.build[0].cleanOutput, true);
  assert.equal(config.build[1].cleanOutput, false);
});

test("resolveCleanableOutputPath accepts a directory inside the project root", async () => {
  const projectRoot = await makeProjectRoot();
  const resolved = resolveCleanableOutputPath(projectRoot, "dist");
  assert.equal(resolved, path.join(projectRoot, "dist"));
});

test("resolveCleanableOutputPath accepts a nested directory", async () => {
  const projectRoot = await makeProjectRoot();
  const resolved = resolveCleanableOutputPath(projectRoot, "artifacts/dist");
  assert.equal(resolved, path.join(projectRoot, "artifacts", "dist"));
});

test("resolveCleanableOutputPath refuses the project root itself", async () => {
  const projectRoot = await makeProjectRoot();
  assert.throws(() => resolveCleanableOutputPath(projectRoot, "."), /project root/);
});

test("resolveCleanableOutputPath refuses paths outside the project root", async () => {
  const projectRoot = await makeProjectRoot();
  assert.throws(() => resolveCleanableOutputPath(projectRoot, "../outside"), /outside the project root/);
  assert.throws(() => resolveCleanableOutputPath(projectRoot, os.tmpdir()), /outside the project root/);
});

test("cleanBuildOutputDirectory removes contents but keeps the directory", async () => {
  const projectRoot = await makeProjectRoot();
  const outputPath = path.join(projectRoot, "dist");
  await fs.mkdir(path.join(outputPath, "assets"), { recursive: true });
  await fs.writeFile(path.join(outputPath, "index.html"), "<html></html>");
  await fs.writeFile(path.join(outputPath, "assets", "app.js"), "console.log(1)");

  await cleanBuildOutputDirectory(makeLoaded(projectRoot, { command: "true", output: "dist" }));

  const stats = await fs.stat(outputPath);
  assert.ok(stats.isDirectory());
  assert.deepEqual(await fs.readdir(outputPath), []);
});

test("cleanBuildOutputDirectory tolerates a missing output directory", async () => {
  const projectRoot = await makeProjectRoot();
  await cleanBuildOutputDirectory(makeLoaded(projectRoot, { command: "true", output: "dist" }));
});

test("cleanBuildOutputDirectory refuses to clean the project root", async () => {
  const projectRoot = await makeProjectRoot();
  await assert.rejects(
    () => cleanBuildOutputDirectory(makeLoaded(projectRoot, { command: "true", output: "." })),
    /project root/
  );
});

test("runBuildCommand removes stale output before building when cleanOutput is true", async () => {
  const projectRoot = await makeProjectRoot();
  const outputPath = path.join(projectRoot, "dist");
  await fs.mkdir(outputPath, { recursive: true });
  await fs.writeFile(path.join(outputPath, "stale.txt"), "old");

  const command = "node -e \"require('node:fs').writeFileSync('dist/fresh.txt', 'new')\"";
  await runBuildCommand(makeLoaded(projectRoot, { command, output: "dist", cleanOutput: true }));

  const entries = await fs.readdir(outputPath);
  assert.ok(!entries.includes("stale.txt"));
  assert.ok(entries.includes("fresh.txt"));
});

test("runBuildCommand keeps existing output when cleanOutput is false", async () => {
  const projectRoot = await makeProjectRoot();
  const outputPath = path.join(projectRoot, "dist");
  await fs.mkdir(outputPath, { recursive: true });
  await fs.writeFile(path.join(outputPath, "stale.txt"), "old");

  const command = "node -e \"require('node:fs').writeFileSync('dist/fresh.txt', 'new')\"";
  await runBuildCommand(makeLoaded(projectRoot, { command, output: "dist" }));

  const entries = await fs.readdir(outputPath);
  assert.ok(entries.includes("stale.txt"));
  assert.ok(entries.includes("fresh.txt"));
});
