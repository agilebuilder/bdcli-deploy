import fs from "node:fs/promises";
import path from "node:path";
import { Client } from "ssh2";
import SftpClient from "ssh2-sftp-client";
import { loadResolvedConfig } from "../config/load-config.js";
import { fail } from "../utils/errors.js";
import { detail, info, success } from "../utils/log.js";
import { runBuildCommand } from "./build.js";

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

async function removeRemoteDirectory(connectConfig, remotePath) {
  const sftp = new SftpClient();

  try {
    await sftp.connect(connectConfig);
    const exists = await sftp.exists(remotePath);
    if (exists) {
      await sftp.rmdir(remotePath, true);
    }
  } finally {
    await sftp.end();
  }
}

async function uploadDirectory(connectConfig, localPath, remotePath) {
  const sftp = new SftpClient();

  try {
    await sftp.connect(connectConfig);
    await sftp.mkdir(remotePath, true);
    await sftp.uploadDir(localPath, remotePath);
  } finally {
    await sftp.end();
  }
}

export async function deployProject(environmentName, options) {
  const loaded = await loadResolvedConfig({ explicitConfigPath: options.explicitConfigPath });
  const { config, projectRoot } = loaded;
  const environment = config.environments[environmentName];

  ensureDeployableEnvironment(environmentName, environment);

  if (!options.skipBuild) {
    await runBuildCommand(loaded, { verbose: options.verbose });
  }

  const localOutputPath = path.resolve(projectRoot, config.build.output);
  const connectConfig = options.dryRun ? null : await createSshConnectConfig(environment);

  info(`Deploy target: ${environmentName}`);
  detail(`Local output: ${localOutputPath}`, options.verbose || options.dryRun);
  detail(`Remote path: ${environment.remotePath}`, options.verbose || options.dryRun);

  await runRemoteCommands(connectConfig, environment.beforeUpload, "Before upload", options.dryRun);

  if (!options.skipUpload) {
    if (config.deploy.cleanRemoteBeforeUpload) {
      if (options.dryRun) {
        detail(`[dry-run] remove remote directory ${environment.remotePath}`);
      } else {
        info("Cleaning remote directory");
        await removeRemoteDirectory(connectConfig, environment.remotePath);
      }
    }

    if (options.dryRun) {
      detail(`[dry-run] upload ${localOutputPath} -> ${environment.remotePath}`);
    } else {
      info("Uploading build output");
      await uploadDirectory(connectConfig, localOutputPath, environment.remotePath);
    }
  }

  await runRemoteCommands(connectConfig, environment.afterUpload, "After upload", options.dryRun);
  success(options.dryRun ? "Dry run completed." : "Deployment completed.");
}
