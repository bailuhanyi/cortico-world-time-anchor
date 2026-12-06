import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const pluginDir = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = process.argv.slice(2);
const cooIdx = args.indexOf('--coo');
const cooRoot = resolve(cooIdx !== -1 && args[cooIdx + 1] ? args[cooIdx + 1] : 'E:\\Coopanion');

if (!existsSync(join(cooRoot, 'Coopanion.exe')) && !existsSync(join(cooRoot, 'resources', 'app'))) {
  console.error(`Invalid Coopanion root: ${cooRoot}`);
  process.exit(1);
}

try {
  const running = execFileSync('powershell', ['-NoProfile', '-Command', "(Get-Process -Name 'Coopanion' -ErrorAction SilentlyContinue | Measure-Object).Count"], { encoding: 'utf8' }).trim();
  if (Number(running) > 0 && !args.includes('--force')) {
    console.error('Coopanion is currently running. Please close it first or pass --force.');
    process.exit(2);
  }
} catch {}

const pkgName = 'cortico-world-time-anchor';
const extDir = join(cooRoot, 'data', 'extensions');
const vendorDir = join(extDir, 'vendor');
const destDir = join(vendorDir, pkgName);
const linkDir = join(extDir, 'node_modules', pkgName);
const extPkgPath = join(extDir, 'package.json');
const companionCfgPath = join(cooRoot, 'data', 'home', 'companion', 'config.json');
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

mkdirSync(vendorDir, { recursive: true });
mkdirSync(join(extDir, 'node_modules'), { recursive: true });

for (const file of [extPkgPath, companionCfgPath]) {
  if (existsSync(file)) {
    copyFileSync(file, `${file}.bak-${stamp}`);
    console.log(`Backed up: ${file}.bak-${stamp}`);
  }
}

function ensureJunction(targetPath, linkPath) {
  if (existsSync(linkPath)) {
    const st = lstatSync(linkPath);
    if (st.isSymbolicLink()) rmSync(linkPath, { recursive: true, force: true });
    else rmSync(linkPath, { recursive: true, force: true });
  }
  symlinkSync(targetPath, linkPath, 'junction');
  console.log(`Junction: ${linkPath} -> ${targetPath}`);
}

ensureJunction(pluginDir, destDir);
ensureJunction(destDir, linkDir);

const extPkg = existsSync(extPkgPath)
  ? JSON.parse(readFileSync(extPkgPath, 'utf8').replace(/^\uFEFF/, ''))
  : { name: 'cortico-extensions', private: true, dependencies: {} };
extPkg.dependencies ??= {};
extPkg.dependencies[pkgName] = `file:${destDir.replace(/\\/g, '/')}`;
writeFileSync(extPkgPath, `${JSON.stringify(extPkg, null, 4)}\n`, 'utf8');
console.log(`Updated: ${extPkgPath}`);

if (existsSync(companionCfgPath)) {
  const cfg = JSON.parse(readFileSync(companionCfgPath, 'utf8').replace(/^\uFEFF/, ''));
  cfg.worlds ??= {};
  const prev = cfg.worlds['time-anchor'] ?? {};
  cfg.worlds['time-anchor'] = {
    gapThresholdMin: 120,
    sleepBoundaryHour: 4,
    ...prev,
    enabled: true,
  };
  writeFileSync(companionCfgPath, `${JSON.stringify(cfg, null, 2)}\n`, 'utf8');
  console.log(`Updated: ${companionCfgPath}`);
} else {
  console.warn(`WARN: ${companionCfgPath} not found; skipped worlds.time-anchor config.`);
}

for (const file of [extPkgPath, companionCfgPath]) {
  if (!existsSync(file)) continue;
  const raw = readFileSync(file);
  const hasBom = raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf;
  JSON.parse(raw.toString('utf8'));
  console.log(`Verified OK (BOM=${hasBom}): ${file}`);
}
