import fs from "node:fs/promises";
import path from "node:path";
import { LOCAL_CONFIG_NAME, PRIMARY_CONFIG_NAME } from "../constants.js";

async function exists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

export async function findConfigFiles(startDirectory) {
  let currentDirectory = path.resolve(startDirectory);

  while (true) {
    const primaryConfigPath = path.join(currentDirectory, PRIMARY_CONFIG_NAME);
    const localConfigPath = path.join(currentDirectory, LOCAL_CONFIG_NAME);

    if (await exists(primaryConfigPath)) {
      return {
        projectRoot: currentDirectory,
        primaryConfigPath,
        localConfigPath: (await exists(localConfigPath)) ? localConfigPath : null
      };
    }

    const parentDirectory = path.dirname(currentDirectory);
    if (parentDirectory === currentDirectory) {
      return null;
    }

    currentDirectory = parentDirectory;
  }
}
