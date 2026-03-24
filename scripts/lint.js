import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const root = process.cwd();
const directories = ["bin", "src", "test", "scripts"];

async function collectJavaScriptFiles(directoryPath) {
  const entries = await fs.readdir(directoryPath, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(directoryPath, entry.name);

    if (entry.isDirectory()) {
      files.push(...await collectJavaScriptFiles(fullPath));
      continue;
    }

    if (entry.isFile() && entry.name.endsWith(".js")) {
      files.push(fullPath);
    }
  }

  return files;
}

const fileSets = await Promise.all(
  directories.map(async (directory) => {
    const targetPath = path.join(root, directory);

    try {
      const stats = await fs.stat(targetPath);
      if (!stats.isDirectory()) {
        return [];
      }
    } catch {
      return [];
    }

    return collectJavaScriptFiles(targetPath);
  })
);

const files = fileSets.flat().sort();

for (const file of files) {
  await execFileAsync(process.execPath, ["--check", file], { stdio: "inherit" });
}
