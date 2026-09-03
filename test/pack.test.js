import test from "node:test";
import assert from "node:assert/strict";
import { validateConfig } from "../src/config/schema.js";
import { resolvePackArchiveName } from "../src/services/build.js";
import { resolveBuildPackExcludes } from "../src/services/deploy.js";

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

test("validateConfig defaults build.pack to enabled", () => {
  const config = makeConfig({ command: "npm run build", output: "dist" });
  assert.deepEqual(config.build.pack, { enabled: true });
});

test("validateConfig accepts pack overrides on a build item", () => {
  const config = makeConfig({
    command: "npm run build",
    output: "dist",
    pack: { enabled: false, name: "bundle" }
  });
  assert.deepEqual(config.build.pack, { enabled: false, name: "bundle" });
});

test("validateConfig applies pack defaults to every build array item", () => {
  const config = makeConfig([
    { name: "h5", command: "npm run build:h5", output: "dist-h5" },
    { name: "weapp", command: "npm run build:weapp", output: "dist-weapp" }
  ]);
  assert.deepEqual(config.build[0].pack, { enabled: true });
  assert.deepEqual(config.build[1].pack, { enabled: true });
});

test("resolvePackArchiveName defaults to the project name", () => {
  const config = makeConfig({ command: "npm run build", output: "dist" });
  assert.equal(resolvePackArchiveName(config), "demo-app.zip");
});

test("resolvePackArchiveName appends the build target name", () => {
  const config = makeConfig({ name: "h5", command: "npm run build:h5", output: "dist-h5" });
  assert.equal(resolvePackArchiveName(config), "demo-app-h5.zip");
});

test("resolvePackArchiveName prefers an explicit pack name", () => {
  const config = makeConfig({
    command: "npm run build",
    output: "dist",
    pack: { name: "bundle" }
  });
  assert.equal(resolvePackArchiveName(config), "bundle.zip");
});

test("resolvePackArchiveName keeps a .zip suffix as-is", () => {
  const config = makeConfig({
    command: "npm run build",
    output: "dist",
    pack: { name: "bundle.zip" }
  });
  assert.equal(resolvePackArchiveName(config), "bundle.zip");
});

test("resolveBuildPackExcludes returns the resolved pack archive name", () => {
  const config = makeConfig({ command: "npm run build", output: "dist" });
  assert.deepEqual(resolveBuildPackExcludes(config), ["demo-app.zip"]);
});

test("resolveBuildPackExcludes returns nothing when pack is disabled", () => {
  const config = makeConfig({
    command: "npm run build",
    output: "dist",
    pack: { enabled: false }
  });
  assert.deepEqual(resolveBuildPackExcludes(config), []);
});
