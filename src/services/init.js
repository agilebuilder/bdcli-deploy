import fs from "node:fs/promises";
import path from "node:path";
import { LOCAL_CONFIG_NAME, PRIMARY_CONFIG_NAME } from "../constants.js";
import { fail } from "../utils/errors.js";
import { info, success } from "../utils/log.js";

const primaryTemplate = {
  version: 1,
  project: "my-app",
  build: {
    command: "npm run build",
    output: "dist",
    cleanOutput: false
  },
  deploy: {
    strategy: "upload",
    uploadMode: "archive",
    cleanRemoteBeforeUpload: false,
    gitVersionInfo: {
      enabled: true,
      filename: "._gitVersionInfo"
    }
  },
  environments: {
    staging: {
      enable: true,
      remotePath: "/var/www/my-app-staging",
      beforeUpload: [
        "mkdir -p /var/www/my-app-staging"
      ],
      afterUpload: [
        "echo deployment complete"
      ]
    },
    production: {
      enable: false,
      remotePath: "/var/www/my-app",
      beforeUpload: [
        "mkdir -p /var/www/my-app"
      ],
      afterUpload: [
        "echo deployment complete"
      ]
    }
  }
};

const localTemplate = {
  environments: {
    staging: {
      host: "127.0.0.1",
      port: 22,
      username: "deploy",
      privateKey: "C:/Users/your-name/.ssh/id_rsa"
    },
    production: {
      host: "127.0.0.1",
      port: 22,
      username: "deploy",
      privateKey: "C:/Users/your-name/.ssh/id_rsa"
    }
  }
};

async function writeJson(filePath, data) {
  const content = `${JSON.stringify(data, null, 2)}\n`;
  await fs.writeFile(filePath, content, "utf8");
}

export async function initializeConfigFiles({ force, withLocal }) {
  const primaryPath = path.join(process.cwd(), PRIMARY_CONFIG_NAME);
  const localPath = path.join(process.cwd(), LOCAL_CONFIG_NAME);

  if (!force) {
    try {
      await fs.access(primaryPath);
      fail(`${PRIMARY_CONFIG_NAME} already exists. Use --force to overwrite it.`);
    } catch (error) {
      if (error.message?.includes("already exists")) {
        throw error;
      }
    }

    if (withLocal) {
      try {
        await fs.access(localPath);
        fail(`${LOCAL_CONFIG_NAME} already exists. Use --force to overwrite it.`);
      } catch (error) {
        if (error.message?.includes("already exists")) {
          throw error;
        }
      }
    }
  }

  info(`Writing ${PRIMARY_CONFIG_NAME}`);
  await writeJson(primaryPath, primaryTemplate);

  if (withLocal) {
    info(`Writing ${LOCAL_CONFIG_NAME}`);
    await writeJson(localPath, localTemplate);
  }

  success("Config skeleton generated.");
}
