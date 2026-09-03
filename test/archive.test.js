import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import * as tar from "tar";
import yauzl from "yauzl";
import { createTarGzFromDirectory, createZipFromDirectory } from "../src/services/archive.js";

async function makeFixture() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "bdcli-archive-test-"));
  await fs.writeFile(path.join(dir, "index.html"), "<html></html>");
  await fs.mkdir(path.join(dir, "assets"));
  await fs.writeFile(path.join(dir, "assets", "app.js"), "console.log(1)");
  await fs.writeFile(path.join(dir, "._gitVersionInfo"), "{}");
  await fs.writeFile(path.join(dir, "demo-app.zip"), "stale pack");
  return dir;
}

function listZipEntries(file) {
  return new Promise((resolve, reject) => {
    const entries = [];
    yauzl.open(file, { lazyEntries: true }, (error, zipfile) => {
      if (error) {
        reject(error);
        return;
      }
      zipfile.on("entry", (entry) => {
        entries.push(entry.fileName);
        zipfile.readEntry();
      });
      zipfile.on("end", () => resolve(entries));
      zipfile.on("error", reject);
      zipfile.readEntry();
    });
  });
}

async function listTarEntries(file) {
  const entries = [];
  await tar.t({
    file,
    onentry: (entry) => entries.push(entry.path)
  });
  return entries;
}

test("createZipFromDirectory packs directory contents including dotfiles", async () => {
  const dir = await makeFixture();
  const archivePath = path.join(dir, "out.zip");

  await createZipFromDirectory(dir, { file: archivePath, exclude: ["out.zip", "demo-app.zip"] });

  const entries = await listZipEntries(archivePath);
  assert.ok(entries.includes("index.html"));
  assert.ok(entries.includes("assets/app.js"));
  assert.ok(entries.includes("._gitVersionInfo"));
  assert.ok(!entries.includes("demo-app.zip"));
  assert.ok(!entries.some((entry) => entry.includes("out.zip")));
});

test("createZipFromDirectory writes to a default temp file when no file is given", async () => {
  const dir = await makeFixture();
  const archivePath = await createZipFromDirectory(dir);

  assert.ok(archivePath.startsWith(os.tmpdir()));
  assert.ok(archivePath.endsWith(".zip"));
  const stats = await fs.stat(archivePath);
  assert.ok(stats.size > 0);
  await fs.rm(archivePath, { force: true });
});

test("createTarGzFromDirectory packs directory contents and honors exclude", async () => {
  const dir = await makeFixture();
  const archivePath = path.join(os.tmpdir(), `bdcli-test-${Date.now()}.tar.gz`);

  await createTarGzFromDirectory(dir, { file: archivePath, exclude: ["demo-app.zip"] });

  const entries = await listTarEntries(archivePath);
  assert.ok(entries.includes("index.html"));
  assert.ok(entries.some((entry) => entry.endsWith("assets/app.js")));
  assert.ok(entries.includes("._gitVersionInfo"));
  assert.ok(!entries.some((entry) => entry.includes("demo-app.zip")));
  await fs.rm(archivePath, { force: true });
});

test("createTarGzFromDirectory defaults to a temp file path", async () => {
  const dir = await makeFixture();
  const archivePath = await createTarGzFromDirectory(dir);

  assert.ok(archivePath.startsWith(os.tmpdir()));
  assert.ok(archivePath.endsWith(".tar.gz"));
  const stats = await fs.stat(archivePath);
  assert.ok(stats.size > 0);
  await fs.rm(archivePath, { force: true });
});
