// WRECKYARD: a 2D junkyard physics sandbox game wrapper.
// This standalone TypeScript driver prepares the output directory for the make.fun grader,
// copying the static game assets and screenshots, and building the required game dossier.json.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES } from './vendor/makefun-game.ts';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));
const targetDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(targetDir, { recursive: true });
cpSync(join(projectRoot, 'game'), join(targetDir, 'game'), { recursive: true });
mkdirSync(join(targetDir, 'screenshots'), { recursive: true });
if (existsSync(join(projectRoot, 'screenshots'))) {
  cpSync(join(projectRoot, 'screenshots'), join(targetDir, 'screenshots'), { recursive: true });
}

let copiedFileCount = 0;
const stackDirs = [targetDir];
while (stackDirs.length > 0) {
  const currentDir = stackDirs.pop();
  for (const entry of readdirSync(currentDir, { withFileTypes: true })) {
    const fullItemPath = join(currentDir, entry.name);
    if (entry.isDirectory()) {
      stackDirs.push(fullItemPath);
    } else if (entry.isFile()) {
      copiedFileCount++;
    }
  }
}

const dossierLimits = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(
    join(targetDir, 'dossier.json'),
    buildDossier(targetDir, dossierLimits),
  );
  console.log(`Successfully packed ${copiedFileCount} files into output; dossier.json generated.`);
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(buildRefusalReport(targetDir, 'game', dossierLimits, error));
  process.exitCode = 1;
}

function scanRefusals(baseDir, rootType, limits) {
  const issues = [];
  const formatNum = (v) => v.toLocaleString('en-US');
  const getCap = (key) => limits[`${rootType}_${key}`];
  
  const checkDir = (p) => {
    try {
      return lstatSync(p).isDirectory();
    } catch {
      return false;
    }
  };

  const safeReadDir = (dirPath, label) => {
    try {
      return readdirSync(dirPath, { withFileTypes: true });
    } catch {
      issues.push(`dossier: ${label} cannot be read`);
      return [];
    }
  };

  const assetDir = join(baseDir, rootType);
  const maxEntries = getCap('max_files') ?? Infinity;
  const maxBytes = getCap('max_bytes') ?? Infinity;
  const maxPathLen = getCap('path_max_bytes') ?? GAME_PATH_MAX_BYTES;

  if (!checkDir(assetDir)) {
    issues.push(`dossier: ${rootType}/ is missing or not a directory`);
  } else {
    const fileList = [];
    const dirList = [];
    const pathErrors = [];
    const directoryCounts = new Map();
    let totalEntries = 0;
    const walkStack = [''];

    while (walkStack.length > 0) {
      const currentRel = walkStack.pop();
      const entries = safeReadDir(
        currentRel === '' ? assetDir : join(assetDir, currentRel),
        currentRel === '' ? `${rootType}/` : `${rootType}/${currentRel}/`
      );

      for (const entry of entries) {
        const itemRelPath = currentRel === '' ? entry.name : `${currentRel}/${entry.name}`;
        const pathByteSize = Buffer.byteLength(itemRelPath);
        if (pathByteSize > maxPathLen) {
          pathErrors.push(`dossier cap: ${rootType}/${itemRelPath} is a path of ${formatNum(pathByteSize)} bytes (max ${formatNum(maxPathLen)})`);
        }
        totalEntries++;
        const topFolder = itemRelPath.split('/')[0];
        const statResult = lstatSync(join(assetDir, itemRelPath));

        if (statResult.isDirectory()) {
          dirList.push(itemRelPath);
          walkStack.push(itemRelPath);
        } else if (statResult.isFile()) {
          fileList.push({ path: itemRelPath, bytes: statResult.size });
        } else {
          issues.push(`dossier: ${rootType}/${itemRelPath} is not a plain file or directory`);
        }
        if (currentRel !== '') {
          directoryCounts.set(topFolder, (directoryCounts.get(topFolder) ?? 0) + 1);
        }
      }
    }

    issues.push(...pathErrors.slice(0, 5));
    if (pathErrors.length > 5) {
      issues.push(`dossier cap: ... and ${formatNum(pathErrors.length - 5)} more paths under ${rootType}/ exceeding limit`);
    }

    if (totalEntries > maxEntries) {
      issues.push(`dossier cap: ${rootType}/ has ${formatNum(totalEntries)} entries (max ${formatNum(maxEntries)})`);
    }

    const cumulativeBytes = fileList.reduce((acc, f) => acc + f.bytes, 0);
    if (cumulativeBytes > maxBytes) {
      issues.push(`dossier cap: ${rootType}/ files total ${formatNum(cumulativeBytes)} bytes (max ${formatNum(maxBytes)})`);
    }

    const indexFile = fileList.find((f) => f.path === 'index.html');
    if (dirList.includes('index.html')) {
      issues.push(`dossier: ${rootType}/index.html is a directory`);
    } else if (!indexFile) {
      issues.push(`dossier: ${rootType}/index.html is missing`);
    } else if (indexFile.bytes > INDEX_HTML_MAX_BYTES) {
      issues.push(`dossier cap: ${rootType}/index.html is ${formatNum(indexFile.bytes)} bytes (max ${formatNum(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  const screenshotsFolder = join(baseDir, 'screenshots');
  const allowedShotsMax = Math.min(limits.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const allowedShotBytes = Math.min(limits.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);

  if (!checkDir(screenshotsFolder)) {
    issues.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const images = safeReadDir(screenshotsFolder, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();

    if (images.length === 0) {
      issues.push('dossier: screenshots/ holds no images');
    }
    if (images.length > allowedShotsMax) {
      issues.push(`dossier cap: screenshots/ has ${formatNum(images.length)} files (max ${formatNum(allowedShotsMax)})`);
    }

    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const imgName of images) {
      const imgPath = join(screenshotsFolder, imgName);
      const sizeBytes = lstatSync(imgPath).size;
      if (sizeBytes > allowedShotBytes) {
        issues.push(`dossier cap: screenshots/${imgName} is ${formatNum(sizeBytes)} bytes (max ${formatNum(allowedShotBytes)})`);
      }
      const headerBuf = Buffer.alloc(8);
      const fileDescriptor = openSync(imgPath, 'r');
      try {
        readSync(fileDescriptor, headerBuf, 0, 8, 0);
      } finally {
        closeSync(fileDescriptor);
      }
      if (!headerBuf.equals(pngHeader) && !(headerBuf[0] === 0xff && headerBuf[1] === 0xd8 && headerBuf[2] === 0xff)) {
        issues.push(`dossier: screenshots/${imgName} is neither PNG nor JPEG`);
      }
    }
  }

  return issues;
}

function buildRefusalReport(baseDir, rootType, limits, err) {
  let detected = [];
  try {
    detected = scanRefusals(baseDir, rootType, limits);
  } catch {}
  if (detected.length === 0) return `main.ts: dossier generation failed: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refused this entry (${detected.length} reasons):`,
    ...detected.map((msg) => `  ${msg}`),
    `(buildDossier error: ${err.message})`,
  ].join('\n');
}
