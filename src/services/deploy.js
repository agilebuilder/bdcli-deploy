import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Client } from "ssh2";
import SftpClient from "ssh2-sftp-client";
import { loadResolvedConfig } from "../config/load-config.js";
import { fail } from "../utils/errors.js";
import { detail, info, success, warn } from "../utils/log.js";
import { createTarGzFromDirectory } from "./archive.js";
import { ensureBuildOutputDirectory, resolvePackArchiveName, runBuildCommand } from "./build.js";
import { writeGitVersionInfoFile } from "./git-version-info.js";
import { resolveBuildTarget } from "./resolve-build.js";

function ensureDeployableEnvironment(environmentName, environment) {
  if (!environment) {
    fail(`Unknown environment: ${environmentName}`);
  }

  if (environment.enable === false) {
    fail(`Environment "${environmentName}" is disabled by config.`);
  }

  if (!environment.remotePath) {
    fail(`Environment "${environmentName}" is missing remotePath.`);
  }

  if (!environment.host || !environment.username) {
    fail(`Environment "${environmentName}" is missing SSH connection fields.`);
  }

  if (!environment.privateKey && !environment.password) {
    fail(`Environment "${environmentName}" requires privateKey or password.`);
  }
}

function normalizeRemotePath(remotePath) {
  if (!remotePath.startsWith("/")) {
    fail(`remotePath must be absolute: ${remotePath}`);
  }

  const normalized = path.posix.normalize(remotePath);
  if (normalized === "/") {
    fail("Refusing to operate on remote root directory '/'.");
  }

  const segments = normalized.split("/").filter(Boolean);
  if (segments.length < 3) {
    fail(`Refusing to clean shallow remote path: ${normalized}. Use a path at least 3 levels deep.`);
  }

  return normalized;
}

function shellEscape(value) {
  return `'${String(value).replaceAll("'", `'\\''`)}'`;
}

async function createSshConnectConfig(environment) {
  const connectConfig = {
    host: environment.host,
    port: environment.port ?? 22,
    username: environment.username,
    password: environment.password,
    passphrase: environment.passphrase
  };

  if (environment.privateKey) {
    connectConfig.privateKey = await fs.readFile(environment.privateKey, "utf8");
  }

  return connectConfig;
}

async function runRemoteCommands(connectConfig, commands, label, dryRun) {
  if (!commands || commands.length === 0) {
    return;
  }

  info(`${label}: ${commands.length} command(s)`);
  for (const command of commands) {
    if (dryRun) {
      detail(`[dry-run] ${command}`);
      continue;
    }

    await executeRemoteCommand(connectConfig, command);
  }
}

async function executeRemoteCommand(connectConfig, command) {
  const client = new Client();

  await new Promise((resolve, reject) => {
    client
      .on("ready", () => {
        client.exec(command, (error, stream) => {
          if (error) {
            reject(error);
            client.end();
            return;
          }

          stream
            .on("close", (code) => {
              client.end();
              if (code === 0) {
                resolve();
              } else {
                reject(new Error(`Remote command exited with code ${code}: ${command}`));
              }
            })
            .on("data", (chunk) => process.stdout.write(chunk))
            .stderr.on("data", (chunk) => process.stderr.write(chunk));
        });
      })
      .on("error", reject)
      .connect(connectConfig);
  });
}

async function clearRemoteDirectoryContents(connectConfig, remotePath) {
  const escapedRemotePath = shellEscape(remotePath);
  const command = `mkdir -p ${escapedRemotePath} && find ${escapedRemotePath} -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +`;
  await executeRemoteCommand(connectConfig, command);
}

async function uploadDirectoryDirect(connectConfig, localPath, remotePath) {
  const sftp = new SftpClient();

  try {
    await sftp.connect(connectConfig);
    await sftp.mkdir(remotePath, true);
    await sftp.uploadDir(localPath, remotePath);
  } finally {
    await sftp.end();
  }
}

export function resolveBuildPackExcludes(config) {
  if (config.build.pack?.enabled === false) {
    return [];
  }

  return [resolvePackArchiveName(config)];
}

async function uploadArchive(connectConfig, localPath, remotePath, exclude = []) {
  const archivePath = await createTarGzFromDirectory(localPath, { exclude });
  const remoteArchivePath = `/tmp/bdcli-${randomUUID()}.tar.gz`;
  const sftp = new SftpClient();

  try {
    await sftp.connect(connectConfig);
    await sftp.put(archivePath, remoteArchivePath);
  } finally {
    await sftp.end();
  }

  try {
    await executeRemoteCommand(
      connectConfig,
      `mkdir -p ${shellEscape(remotePath)} && tar -xzf ${shellEscape(remoteArchivePath)} -C ${shellEscape(remotePath)}`
    );
  } finally {
    await executeRemoteCommand(connectConfig, `rm -f ${shellEscape(remoteArchivePath)}`);
    await fs.rm(archivePath, { force: true });
  }
}

async function uploadBuildOutput(connectConfig, localPath, remotePath, uploadMode, exclude = []) {
  if (uploadMode === "direct") {
    await uploadDirectoryDirect(connectConfig, localPath, remotePath);
    return;
  }

  await uploadArchive(connectConfig, localPath, remotePath, exclude);
}

export function resolveDeployEnvironmentNames(config, environmentName) {
  if (environmentName) {
    return [environmentName];
  }

  const enabledEnvironmentNames = Object.entries(config.environments)
    .filter(([, environment]) => environment.enable !== false)
    .map(([name]) => name);

  const disabledEnvironmentNames = Object.entries(config.environments)
    .filter(([, environment]) => environment.enable === false)
    .map(([name]) => name);

  return {
    enabledEnvironmentNames,
    disabledEnvironmentNames
  };
}

async function deployEnvironment(loaded, environmentName, options) {
  const { config, projectRoot } = loaded;
  const environment = config.environments[environmentName];

  ensureDeployableEnvironment(environmentName, environment);
  const remotePath = normalizeRemotePath(environment.remotePath);

  const localOutputPath = path.resolve(projectRoot, config.build.output);
  const connectConfig = options.dryRun ? null : await createSshConnectConfig(environment);

  info(`Deploy target: ${environmentName}`);
  detail(`Local output: ${localOutputPath}`, options.verbose || options.dryRun);
  detail(`Remote path: ${remotePath}`, options.verbose || options.dryRun);
  detail(`Upload mode: ${config.deploy.uploadMode}`, options.verbose || options.dryRun);

  await runRemoteCommands(connectConfig, environment.beforeUpload, "Before upload", options.dryRun);

  if (!options.skipUpload) {
    if (config.deploy.cleanRemoteBeforeUpload) {
      if (options.dryRun) {
        detail(`[dry-run] clear contents of ${remotePath}`);
      } else {
        info("Cleaning remote directory contents");
        await clearRemoteDirectoryContents(connectConfig, remotePath);
      }
    }

    if (options.dryRun) {
      if (config.deploy.uploadMode === "direct") {
        detail(`[dry-run] upload directory ${localOutputPath} -> ${remotePath}`);
      } else {
        detail(`[dry-run] archive ${localOutputPath} -> ${remotePath} via /tmp`);
      }
    } else {
      info("Uploading build output");
      const packExcludes = resolveBuildPackExcludes(config);
      if (packExcludes.length > 0 && config.deploy.uploadMode === "archive") {
        detail(`Excluding pack archive from upload: ${packExcludes.join(", ")}`, options.verbose);
      }
      await uploadBuildOutput(connectConfig, localOutputPath, remotePath, config.deploy.uploadMode, packExcludes);
    }
  }

  await runRemoteCommands(connectConfig, environment.afterUpload, "After upload", options.dryRun);
}

async function prepareDeployArtifacts(loaded, options) {
  if (!options.skipBuild) {
    await runBuildCommand(loaded, { verbose: options.verbose });
    return;
  }

  await ensureBuildOutputDirectory(loaded, { verbose: options.verbose });
  await writeGitVersionInfoFile(loaded, { verbose: options.verbose });
}

export async function deployProject(environmentName, options) {
  const loaded = await resolveBuildTarget(
    await loadResolvedConfig({ explicitConfigPath: options.explicitConfigPath }),
    { target: options.target }
  );
  const { config } = loaded;

  if (environmentName) {
    await prepareDeployArtifacts(loaded, options);
    await deployEnvironment(loaded, environmentName, options);
    success(options.dryRun ? "Dry run completed." : "Deployment completed.");
    return;
  }

  const { enabledEnvironmentNames, disabledEnvironmentNames } = resolveDeployEnvironmentNames(config);

  if (enabledEnvironmentNames.length === 0) {
    fail("No enabled environments found in config.");
  }

  if (disabledEnvironmentNames.length > 0) {
    warn(`Skipping disabled environments: ${disabledEnvironmentNames.join(", ")}`);
  }

  info(`Deploying all enabled environments sequentially: ${enabledEnvironmentNames.join(", ")}`);

  await prepareDeployArtifacts(loaded, options);

  for (const name of enabledEnvironmentNames) {
    info(`\n=== ${name} ===`);
    await deployEnvironment(loaded, name, options);
  }

  success(options.dryRun ? "Dry run completed for all enabled environments." : "Deployment completed for all enabled environments.");
}
