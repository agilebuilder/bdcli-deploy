import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { loadResolvedConfig } from "../src/config/load-config.js";
import { PRIMARY_CONFIG_NAME, LOCAL_CONFIG_NAME } from "../src/constants.js";

async function withTempDirectory(callback) {
  const tempDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "bdcli-test-"));

  try {
    await callback(tempDirectory);
  } finally {
    await fs.rm(tempDirectory, { recursive: true, force: true });
  }
}

test("loadResolvedConfig merges local overrides and replaces arrays", async () => {
  await withTempDirectory(async (tempDirectory) => {
    const projectRoot = path.join(tempDirectory, "project");
    await fs.mkdir(projectRoot, { recursive: true });

    await fs.writeFile(
      path.join(projectRoot, PRIMARY_CONFIG_NAME),
      `${JSON.stringify({
        project: "demo-app",
        build: {
          command: "npm run build",
          output: "dist"
        },
        deploy: {
          uploadMode: "archive"
        },
        environments: {
          staging: {
            enable: true,
            remotePath: "/var/www/demo-app/staging",
            beforeUpload: ["mkdir -p /var/www/demo-app/staging"],
            afterUpload: ["echo primary"],
            username: "deploy"
          }
        }
      }, null, 2)}\n`,
      "utf8"
    );

    await fs.writeFile(
      path.join(projectRoot, LOCAL_CONFIG_NAME),
      `${JSON.stringify({
        build: {
          output: "build"
        },
        environments: {
          staging: {
            host: "127.0.0.1",
            privateKey: "C:/Users/test/.ssh/id_rsa",
            afterUpload: ["echo local"]
          }
        }
      }, null, 2)}\n`,
      "utf8"
    );

    const loaded = await loadResolvedConfig({
      explicitConfigPath: path.join(projectRoot, PRIMARY_CONFIG_NAME)
    });

    assert.equal(loaded.projectRoot, projectRoot);
    assert.equal(loaded.config.build.output, "build");
    assert.equal(loaded.config.environments.staging.username, "deploy");
    assert.equal(loaded.config.environments.staging.host, "127.0.0.1");
    assert.deepEqual(loaded.config.environments.staging.afterUpload, ["echo local"]);
    assert.deepEqual(
      loaded.config.environments.staging.beforeUpload,
      ["mkdir -p /var/www/demo-app/staging"]
    );
  });
});

test("loadResolvedConfig discovers config by walking upward from the current directory", async () => {
  await withTempDirectory(async (tempDirectory) => {
    const projectRoot = path.join(tempDirectory, "workspace", "project");
    const nestedDirectory = path.join(projectRoot, "packages", "web");
    await fs.mkdir(nestedDirectory, { recursive: true });

    await fs.writeFile(
      path.join(projectRoot, PRIMARY_CONFIG_NAME),
      `${JSON.stringify({
        project: "nested-app",
        build: {
          command: "npm run build",
          output: "dist"
        },
        environments: {
          staging: {
            enable: true,
            host: "127.0.0.1",
            username: "deploy",
            password: "secret",
            remotePath: "/var/www/nested-app/staging"
          }
        }
      }, null, 2)}\n`,
      "utf8"
    );

    const previousWorkingDirectory = process.cwd();
    process.chdir(nestedDirectory);

    try {
      const loaded = await loadResolvedConfig();
      assert.equal(loaded.projectRoot, projectRoot);
      assert.equal(
        loaded.primaryConfigPath,
        path.join(projectRoot, PRIMARY_CONFIG_NAME)
      );
      assert.equal(loaded.config.project, "nested-app");
    } finally {
      process.chdir(previousWorkingDirectory);
    }
  });
});
