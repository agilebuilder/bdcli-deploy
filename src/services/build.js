import fs from "node:fs/promises";
import path from "node:path";
import { execaCommand } from "execa";
import { fail } from "../utils/errors.js";
import { detail, info, success } from "../utils/log.js";

export async function runBuildCommand(loaded, { verbose = false } = {}) {
  const {
    config,
    projectRoot
  } = loaded;

  info(`Running build: ${config.build.command}`);

  await execaCommand(config.build.command, {
    cwd: projectRoot,
    stdio: "inherit",
    shell: true
  });

  const outputPath = path.resolve(projectRoot, config.build.output);
  detail(`Checking build output at ${outputPath}`, verbose);

  try {
    const stats = await fs.stat(outputPath);
    if (!stats.isDirectory()) {
      fail(`Build output path is not a directory: ${outputPath}`);
    }
  } catch {
    fail(`Build output directory does not exist after build: ${outputPath}`);
  }

  success("Build completed.");
}
