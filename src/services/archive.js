import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { ZipArchive } from "archiver";
import * as tar from "tar";

function normalizeEntryPath(entryPath) {
  return entryPath.split(path.sep).join("/").replace(/^\.\//, "");
}

function createExcludePredicate(exclude) {
  const excluded = exclude.map(normalizeEntryPath);
  return (entryPath) => {
    const normalized = normalizeEntryPath(entryPath);
    return !excluded.some((item) => normalized === item || normalized.startsWith(`${item}/`));
  };
}

export async function createTarGzFromDirectory(localPath, { file, exclude = [] } = {}) {
  const archivePath = file ?? path.join(os.tmpdir(), `bdcli-${randomUUID()}.tar.gz`);
  const rawEntries = await fsp.readdir(localPath);
  const entries = exclude.length > 0 ? rawEntries.filter(createExcludePredicate(exclude)) : rawEntries;

  await tar.create(
    {
      gzip: true,
      cwd: localPath,
      file: archivePath,
      portable: true,
      mtime: new Date()
    },
    entries.length > 0 ? entries : rawEntries.length > 0 ? [] : ["."]
  );
  return archivePath;
}

export async function createZipFromDirectory(localPath, { file, exclude = [] } = {}) {
  const archivePath = file ?? path.join(os.tmpdir(), `bdcli-${randomUUID()}.zip`);
  await fsp.mkdir(path.dirname(archivePath), { recursive: true });

  await new Promise((resolve, reject) => {
    const output = fs.createWriteStream(archivePath);
    const archive = new ZipArchive({ zlib: { level: 9 } });

    output.on("close", resolve);
    output.on("error", reject);
    archive.on("error", reject);
    archive.on("warning", reject);

    archive.pipe(output);
    archive.glob("**/*", {
      cwd: localPath,
      dot: true,
      ignore: exclude.map(normalizeEntryPath)
    });
    archive.finalize();
  });

  return archivePath;
}
