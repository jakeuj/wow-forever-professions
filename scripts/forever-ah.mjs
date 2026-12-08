import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import catalog from '../market/disenchant.json' with { type: 'json' };
import { recentListingLows, recentListingMedians } from '../market/disenchant.mjs';
import { auctionDataUrl } from '../market/history.mjs';

const addonName = 'ForeverAH';
const addonFiles = ['ForeverAH.toc', 'Core.lua', 'Scanner.lua', 'Panel.lua'];
const launchLabel = 'com.jakeuj.forever-ah-history';
const localScript = fileURLToPath(import.meta.url);

export function historicalData(record) {
  const market = { region: 'tw', ruleset: 1, house: 113 };
  const updated = Date.parse(record?.updatedAt);
  if (Object.entries(market).some(([key, value]) => record?.[key] !== value)
    || !Number.isFinite(updated) || !Array.isArray(record?.hours) || !record.hours.length
    || record.hours.at(-1) !== Math.floor(updated / 3600_000)) {
    throw new Error('預期台服 PvP 部落 113 號的有效逐時行情');
  }
  const medians = recentListingMedians(record);
  if (!Object.keys(medians).length) throw new Error('近七天的有效行情樣本不足');
  // The last day's median tells a fresh cheap listing from a price that has been falling for days.
  const day = recentListingMedians(record, Object.keys(medians), { hours: 24, minSamples: 6 });
  const low = recentListingLows(record, Object.keys(medians));
  return { schema: 1, market, at: Math.floor(updated / 1000), medians, day, low, catalog };
}

// Lua 5.1 does not support JSON's backslash-u escapes.
function lua(value) {
  if (Number.isFinite(value)) return String(value);
  if (typeof value === 'string') {
    return '"' + value.replace(/[\u0000-\u001f"\\]/gu, char =>
      char === '"' || char === '\\' ? '\\' + char : '\\' + String(char.charCodeAt(0)).padStart(3, '0')) + '"';
  }
  if (Array.isArray(value)) return '{' + value.map(lua).join(',') + '}';
  if (value && typeof value === 'object') {
    const rows = Object.entries(value).map(([key, child]) => {
      const luaKey = /^\d+$/u.test(key) ? Number(key) : key;
      return '[' + lua(luaKey) + ']=' + lua(child);
    });
    return '{\n' + rows.join(',\n') + '\n}';
  }
  throw new Error('歷史檔含 Lua 不支援的欄位');
}

async function atomicWrite(path, value) {
  const temporary = path + '.' + process.pid + '.tmp';
  try {
    await writeFile(temporary, value, { flag: 'wx' });
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function loadRecord(path) {
  if (path) return JSON.parse(await readFile(path, 'utf8'));
  const response = await fetch(auctionDataUrl + 'auctions.json', {
    cache: 'no-cache', signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`台服歷史下載失敗（HTTP ${response.status}）`);
  return response.json();
}

const xml = value => value.replace(/[<>&"'\r\n]/gu, char =>
  ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;', '\r': '&#13;', '\n': '&#10;' })[char]);

async function schedule(root) {
  const directory = join(homedir(), 'Library', 'LaunchAgents');
  const logs = join(homedir(), 'Library', 'Logs');
  await Promise.all([mkdir(directory, { recursive: true }), mkdir(logs, { recursive: true })]);
  const path = join(directory, launchLabel + '.plist');
  const args = [process.execPath, localScript, 'refresh', '--root', root];
  const log = join(logs, 'wow-forever-ah-history.log');
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "https://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${launchLabel}</string>
<key>ProgramArguments</key><array>${args.map(arg => '<string>' + xml(arg) + '</string>').join('')}</array>
<key>StartInterval</key><integer>3600</integer>
<key>StandardOutPath</key><string>${xml(log)}</string>
<key>StandardErrorPath</key><string>${xml(log)}</string>
</dict></plist>
`;
  await atomicWrite(path, body);
  const session = 'gui/' + process.getuid();
  if (execFileSync('launchctl', ['list'], { encoding: 'utf8' }).includes(launchLabel)) {
    execFileSync('launchctl', ['bootout', session + '/' + launchLabel], { stdio: 'inherit' });
  }
  execFileSync('launchctl', ['bootstrap', session, path], { stdio: 'inherit' });
}

async function main() {
  const { positionals: [action, ...extra], values } = parseArgs({
    allowPositionals: true,
    options: { root: { type: 'string' }, record: { type: 'string' }, schedule: { type: 'boolean' } },
  });
  if (!['install', 'refresh'].includes(action) || extra.length || (values.schedule && action !== 'install')
    || (values.schedule && (process.platform !== 'darwin' || values.record))) {
    throw new Error('用法：node scripts/forever-ah.mjs install|refresh [--root <遊戲目錄>] [--record <行情檔>]，Mac 安裝可加 --schedule');
  }
  const root = resolve(values.root ?? '/Applications/World of Warcraft');
  const forever = basename(root) === '_forever_' ? root : join(root, '_forever_');
  const interfaceDir = join(forever, 'Interface', 'AddOns');
  if (!(await stat(interfaceDir)).isDirectory()) throw new Error('找不到永恆 AddOns 目錄');
  const destination = join(interfaceDir, addonName);
  if (action === 'refresh') await stat(join(destination, addonName + '.toc'));
  const data = historicalData(await loadRecord(values.record));
  if (data.at > Date.now() / 1000 + 60) throw new Error('行情快照時間在未來');
  const text = `-- 官方快照 ${data.at}\nlocal _, AH = ...\nAH.history = ${lua(data)}\n`;
  if (action === 'install') {
    await mkdir(destination, { recursive: true });
    for (const file of addonFiles) {
      const source = await readFile(new URL('../addons/ForeverAH/' + file, import.meta.url));
      await atomicWrite(join(destination, file), source);
    }
  }
  const output = join(destination, 'History.lua');
  const previous = await readFile(output, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return '';
  });
  const previousAt = Number(previous.match(/^-- 官方快照 (\d+)/u)?.[1] ?? 0);
  if (previousAt <= data.at && previous !== text) await atomicWrite(output, text);
  if (values.schedule) await schedule(root);
  const actualAt = new Date(Math.max(previousAt, data.at) * 1000).toISOString();
  console.log(`${action === 'install' ? '已安裝' : '已更新'} ${destination}，官方歷史快照 ${actualAt}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
