import fs from "node:fs/promises";
import path from "node:path";
import { ZodError } from "zod";
import { PRIMARY_CONFIG_NAME, LOCAL_CONFIG_NAME } from "../constants.js";
import { findConfigFiles } from "./find-config.js";
import { validateConfig } from "./schema.js";

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function deepMerge(baseValue, overrideValue) {
  if (Array.isArray(baseValue) && Array.isArray(overrideValue)) {
    return overrideValue;
  }

  if (isPlainObject(baseValue) && isPlainObject(overrideValue)) {
    const merged = { ...baseValue };

    for (const [key, value] of Object.entries(overrideValue)) {
      merged[key] = key in baseValue ? deepMerge(baseValue[key], value) : value;
    }

    return merged;
  }

  return overrideValue;
}

async function readJsonFile(filePath) {
  const raw = await fs.readFile(filePath, "utf8");
  return JSON.parse(raw);
}

function normalizeExplicitConfig(explicitConfigPath) {
  if (!explicitConfigPath) {
    return null;
  }

  return path.resolve(process.cwd(), explicitConfigPath);
}

export async function loadResolvedConfig({ explicitConfigPath } = {}) {
  const normalizedExplicitPath = normalizeExplicitConfig(explicitConfigPath);

  let discovered;
  if (normalizedExplicitPath) {
    const projectRoot = path.dirname(normalizedExplicitPath);
    const localConfigPath = path.join(projectRoot, LOCAL_CONFIG_NAME);
    discovered = {
      projectRoot,
      primaryConfigPath: normalizedExplicitPath,
      localConfigPath
    };
  } else {
    discovered = await findConfigFiles(process.cwd());
  }

  if (!discovered) {
    throw new Error(
      `No ${PRIMARY_CONFIG_NAME} file found in the current directory tree. Run "bdcli init" first.`
    );
  }

  const primaryRaw = await readJsonFile(discovered.primaryConfigPath);
  let mergedRaw = primaryRaw;

  if (discovered.localConfigPath) {
    try {
      await fs.access(discovered.localConfigPath);
      const localRaw = await readJsonFile(discovered.localConfigPath);
      mergedRaw = deepMerge(primaryRaw, localRaw);
    } catch {
      mergedRaw = primaryRaw;
    }
  }

  let config;
  try {
    config = validateConfig(mergedRaw);
  } catch (error) {
    if (error instanceof ZodError) {
      const details = error.issues
        .map((issue) => `${issue.path.join(".") || "<root>"}: ${issue.message}`)
        .join("\n");
      throw new Error(`Invalid deployment config:\n${details}`);
    }
    throw error;
  }

  return {
    config,
    projectRoot: discovered.projectRoot,
    primaryConfigPath: discovered.primaryConfigPath,
    localConfigPath: discovered.localConfigPath
  };
}
