import test from "node:test";
import assert from "node:assert/strict";
import { validateConfig } from "../src/config/schema.js";
import { resolveBuildTarget } from "../src/services/resolve-build.js";

function makeConfig(build) {
  return {
    project: "demo-app",
    build,
    environments: {
      staging: {
        remotePath: "/var/www/demo-app/staging"
      }
    }
  };
}

function makeLoaded(build) {
  return {
    config: makeConfig(build),
    projectRoot: "/tmp/demo-app",
    primaryConfigPath: "/tmp/demo-app/.deploy.config.json",
    localConfigPath: null
  };
}

const singleBuild = { command: "npm run build", output: "dist" };

const multiBuild = [
  { name: "h5", command: "npm run build:h5", output: "dist-h5" },
  { name: "weapp", command: "npm run build:weapp", output: "dist-weapp" }
];

test("validateConfig accepts a single build object without a name", () => {
  const config = validateConfig(makeConfig(singleBuild));
  assert.equal(config.build.command, "npm run build");
});

test("validateConfig accepts a single-item build array without a name", () => {
  const config = validateConfig(makeConfig([singleBuild]));
  assert.equal(config.build[0].command, "npm run build");
});

test("validateConfig rejects an empty build array", () => {
  assert.throws(() => validateConfig(makeConfig([])), /Invalid|too_small|Array/);
});

test("validateConfig rejects multiple builds with a missing name", () => {
  assert.throws(
    () =>
      validateConfig(
        makeConfig([
          { name: "h5", command: "npm run build:h5", output: "dist-h5" },
          { command: "npm run build:weapp", output: "dist-weapp" }
        ])
      ),
    /require a unique \\"name\\"/
  );
});

test("validateConfig rejects multiple builds with duplicate names", () => {
  assert.throws(
    () =>
      validateConfig(
        makeConfig([
          { name: "h5", command: "npm run build:h5", output: "dist-h5" },
          { name: "h5", command: "npm run build:weapp", output: "dist-weapp" }
        ])
      ),
    /Duplicate build configuration name/
  );
});

test("resolveBuildTarget passes a single build object through", async () => {
  const loaded = makeLoaded(singleBuild);
  const resolved = await resolveBuildTarget(loaded);
  assert.equal(resolved.config.build.command, "npm run build");
  assert.equal(resolved.projectRoot, loaded.projectRoot);
});

test("resolveBuildTarget collapses a single-item build array", async () => {
  const resolved = await resolveBuildTarget(makeLoaded([singleBuild]));
  assert.deepEqual(resolved.config.build, singleBuild);
});

test("resolveBuildTarget accepts --target matching a named single build", async () => {
  const resolved = await resolveBuildTarget(
    makeLoaded({ name: "h5", command: "npm run build:h5", output: "dist-h5" }),
    { target: "h5" }
  );
  assert.equal(resolved.config.build.output, "dist-h5");
});

test("resolveBuildTarget rejects --target that does not match a single build", async () => {
  await assert.rejects(
    () => resolveBuildTarget(makeLoaded(singleBuild), { target: "h5" }),
    /Build target "h5" not found/
  );
});

test("resolveBuildTarget picks the named build when --target is given", async () => {
  const resolved = await resolveBuildTarget(makeLoaded(multiBuild), { target: "weapp" });
  assert.equal(resolved.config.build.command, "npm run build:weapp");
  assert.equal(resolved.config.build.output, "dist-weapp");
});

test("resolveBuildTarget rejects an unknown --target and lists available names", async () => {
  await assert.rejects(
    () => resolveBuildTarget(makeLoaded(multiBuild), { target: "desktop" }),
    /Unknown build target "desktop"\. Available targets: h5, weapp/
  );
});

test("resolveBuildTarget uses the injected prompt for multiple builds", async () => {
  let promptInput = null;
  const resolved = await resolveBuildTarget(makeLoaded(multiBuild), {
    selectPrompt: async (input) => {
      promptInput = input;
      return multiBuild[1];
    }
  });

  assert.equal(resolved.config.build.command, "npm run build:weapp");
  assert.deepEqual(
    promptInput.choices.map((choice) => choice.name),
    ["h5 (npm run build:h5)", "weapp (npm run build:weapp)"]
  );
});
