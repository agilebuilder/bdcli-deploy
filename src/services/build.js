import fs from "node:fs/promises";
import path from "node:path";
import { execaCommand } from "execa";
import { fail } from "../utils/errors.js";
import { detail, info, success } from "../utils/log.js";
import { createZipFromDirectory } from "./archive.js";
import { writeGitVersionInfoFile } from "./git-version-info.js";

export async function ensureBuildOutputDirectory(loaded, { verbose = false } = {}) {
  const {
    config,
    projectRoot
  } = loaded;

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
}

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

  await ensureBuildOutputDirectory(loaded, { verbose });
  await writeGitVersionInfoFile(loaded, { verbose });

  success("Build completed.");
}

function normalizePackName(name) {
  return name.endsWith(".zip") ? name : `${name}.zip`;
}

export function resolvePackArchiveName(config) {
  const explicitName = config.build.pack?.name;
  if (explicitName) {
    return normalizePackName(explicitName);
  }

  const base = config.build.name ? `${config.project}-${config.build.name}` : config.project;
  return `${base}.zip`;
}

export async function packBuildOutput(loaded, { verbose = false, name } = {}) {
  const {
    config,
    projectRoot
  } = loaded;

  if (config.build.pack?.enabled === false) {
    detail("Pack skipped: disabled by build.pack.enabled", verbose);
    return null;
  }

  const outputPath = path.resolve(projectRoot, config.build.output);
  const archiveName = name ? normalizePackName(name) : resolvePackArchiveName(config);
  const archivePath = path.join(outputPath, archiveName);

  info(`Packing build output into ${archiveName}`);
  await createZipFromDirectory(outputPath, { file: archivePath, exclude: [archiveName] });

  success(`Pack created: ${archivePath}`);
  return archivePath;
}
