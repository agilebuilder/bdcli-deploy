import fs from "node:fs/promises";
import path from "node:path";
import { execa } from "execa";
import { detail, info, warn } from "../utils/log.js";

async function runGit(args, cwd) {
  const result = await execa("git", args, {
    cwd,
    reject: true
  });

  return result.stdout.trim();
}

async function getRemoteUrl(projectRoot) {
  const originUrl = await runGit(["config", "--get", "remote.origin.url"], projectRoot).catch(() => "");
  if (originUrl) {
    return originUrl;
  }

  const remotes = await runGit(["remote"], projectRoot).catch(() => "");
  const firstRemote = remotes
    .split(/\r?\n/)
    .map((item) => item.trim())
    .find(Boolean);

  if (!firstRemote) {
    return null;
  }

  return runGit(["config", "--get", `remote.${firstRemote}.url`], projectRoot).catch(() => null);
}

async function collectGitVersionInfo(projectRoot) {
  const insideWorkTree = await runGit(["rev-parse", "--is-inside-work-tree"], projectRoot).catch(() => "false");
  if (insideWorkTree !== "true") {
    throw new Error("current project is not inside a git work tree");
  }

  const [remoteUrl, branch, commitHash, statusOutput] = await Promise.all([
    getRemoteUrl(projectRoot),
    runGit(["rev-parse", "--abbrev-ref", "HEAD"], projectRoot),
    runGit(["rev-parse", "HEAD"], projectRoot),
    runGit(["status", "--porcelain"], projectRoot)
  ]);

  return {
    projectRoot,
    generatedAt: new Date().toISOString(),
    git: {
      remoteUrl,
      branch,
      commitHash,
      commitShortHash: commitHash.slice(0, 7),
      isWorkingTreeClean: statusOutput.length === 0
    }
  };
}

export async function writeGitVersionInfoFile(loaded, { verbose = false } = {}) {
  const {
    config,
    projectRoot
  } = loaded;

  const gitVersionInfoConfig = config.deploy.gitVersionInfo;
  if (!gitVersionInfoConfig?.enabled) {
    detail("Git version info injection disabled by config.", verbose);
    return;
  }

  const outputPath = path.resolve(projectRoot, config.build.output);
  const targetPath = path.join(outputPath, gitVersionInfoConfig.filename);

  try {
    const payload = await collectGitVersionInfo(projectRoot);
    await fs.writeFile(`${targetPath}`, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
    info(`Wrote git version info: ${gitVersionInfoConfig.filename}`);
  } catch (error) {
    warn(`Failed to write git version info file ${gitVersionInfoConfig.filename}`);
    warn(`Reason: ${error.message}`);
    warn("Deployment will continue without version metadata.");
  }
}
