import fs from "node:fs/promises";
import path from "node:path";
import { Client } from "ssh2";
import { loadResolvedConfig } from "../config/load-config.js";
import { error, info, success, warn } from "../utils/log.js";

function summarizeEnvironmentProblems(environmentName, environmentConfig) {
  const problems = [];

  if (!environmentConfig.remotePath) problems.push("missing remotePath");
  if (!environmentConfig.host) problems.push("missing host");
  if (!environmentConfig.username) problems.push("missing username");
  if (!environmentConfig.privateKey && !environmentConfig.password) {
    problems.push("missing privateKey or password");
  }

  return problems.length > 0 ? `${environmentName}: ${problems.join(", ")}` : null;
}

async function testSshConnection(environmentConfig) {
  const client = new Client();

  return new Promise((resolve, reject) => {
    client
      .on("ready", () => {
        client.end();
        resolve();
      })
      .on("error", reject)
      .connect(environmentConfig);
  });
}

export async function runDoctor({ explicitConfigPath, environmentName }) {
  const loaded = await loadResolvedConfig({ explicitConfigPath });
  const { config, projectRoot, primaryConfigPath, localConfigPath } = loaded;

  info(`Project: ${config.project}`);
  info(`Project root: ${projectRoot}`);
  info(`Primary config: ${primaryConfigPath}`);

  if (localConfigPath) {
    try {
      await fs.access(localConfigPath);
      info(`Local override: ${localConfigPath}`);
    } catch {
      warn("Local override not found.");
    }
  } else {
    warn("Local override not found.");
  }

  const builds = Array.isArray(config.build) ? config.build : [config.build];
  for (const item of builds) {
    const outputPath = path.resolve(projectRoot, item.output);
    const label = builds.length > 1 ? ` (${item.name ?? item.command})` : "";
    info(`Configured build output${label}: ${outputPath}`);
  }

  const selectedNames = environmentName ? [environmentName] : Object.keys(config.environments);

  for (const name of selectedNames) {
    const environment = config.environments[name];
    if (!environment) {
      error(`Unknown environment: ${name}`);
      continue;
    }

    if (environment.enable === false) {
      warn(`${name}: disabled by config`);
      continue;
    }

    const issues = summarizeEnvironmentProblems(name, environment);
    if (issues) {
      error(issues);
      continue;
    }

    try {
      const connectConfig = await createSshConnectConfig(environment);
      await testSshConnection(connectConfig);
      success(`${name}: SSH connection OK`);
    } catch (sshError) {
      error(`${name}: SSH connection failed: ${sshError.message}`);
    }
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
