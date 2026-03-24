import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { initializeConfigFiles } from "../src/services/init.js";
import { PRIMARY_CONFIG_NAME, LOCAL_CONFIG_NAME } from "../src/constants.js";

async function withTempDirectory(callback) {
  const tempDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "bdcli-init-"));

  try {
    await callback(tempDirectory);
  } finally {
    await fs.rm(tempDirectory, { recursive: true, force: true });
  }
}

test("initializeConfigFiles creates both config templates", async () => {
  await withTempDirectory(async (tempDirectory) => {
    const previousWorkingDirectory = process.cwd();
    process.chdir(tempDirectory);

    try {
      await initializeConfigFiles({ force: false, withLocal: true });

      const primaryConfig = JSON.parse(
        await fs.readFile(path.join(tempDirectory, PRIMARY_CONFIG_NAME), "utf8")
      );
      const localConfig = JSON.parse(
        await fs.readFile(path.join(tempDirectory, LOCAL_CONFIG_NAME), "utf8")
      );

      assert.equal(primaryConfig.project, "my-app");
      assert.equal(primaryConfig.deploy.uploadMode, "archive");
      assert.equal(localConfig.environments.staging.username, "deploy");
    } finally {
      process.chdir(previousWorkingDirectory);
    }
  });
});

test("initializeConfigFiles refuses to overwrite existing files without force", async () => {
  await withTempDirectory(async (tempDirectory) => {
    await fs.writeFile(path.join(tempDirectory, PRIMARY_CONFIG_NAME), "{}\n", "utf8");

    const previousWorkingDirectory = process.cwd();
    process.chdir(tempDirectory);

    try {
      await assert.rejects(
        () => initializeConfigFiles({ force: false, withLocal: false }),
        /already exists/
      );
    } finally {
      process.chdir(previousWorkingDirectory);
    }
  });
});
