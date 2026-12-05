import { cp, mkdir, mkdtemp, readFile, rm, symlink } from 'node:fs/promises';
import { execFile as execFileCallback, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

const execFile = promisify(execFileCallback);

export function shouldCreateCustomDmg(args, platform) {
  if (platform !== 'darwin' || !['build', 'bundle'].includes(args[0])) return false;

  const bundleIndex = args.findIndex((arg) => arg === '--bundles' || arg === '-b');
  const bundleFlag = args.find((arg) => arg.startsWith('--bundles='));
  const requestedBundles = bundleIndex === -1
    ? bundleFlag?.slice('--bundles='.length)
    : args[bundleIndex + 1];

  return requestedBundles === undefined
    || requestedBundles === 'all'
    || requestedBundles.split(',').includes('dmg');
}

export function getTauriBuildArgs(args) {
  const appOnlyArgs = [];
  for (let index = 1; index < args.length; index += 1) {
    if (args[index] === '--bundles' || args[index] === '-b') {
      index += 1;
      continue;
    }
    if (args[index].startsWith('--bundles=')) continue;
    appOnlyArgs.push(args[index]);
  }
  return [args[0], '--bundles', 'app', ...appOnlyArgs];
}

export function getTauriTarget(args) {
  const targetIndex = args.findIndex((arg) => arg === '--target' || arg === '-t');
  if (targetIndex !== -1) return args[targetIndex + 1];
  const targetFlag = args.find((arg) => arg.startsWith('--target='));
  return targetFlag?.slice('--target='.length);
}

export async function createDmg({ appPath, outputPath, volumeName, hdiutilPath = 'hdiutil', env = process.env }) {
  const resolvedAppPath = resolve(appPath);
  const stagingRoot = await mkdtemp(join(tmpdir(), 'meowbit-dmg-'));
  const stagingAppPath = join(stagingRoot, basename(resolvedAppPath));

  try {
    await cp(resolvedAppPath, stagingAppPath, { recursive: true, dereference: false });
    await symlink('/Applications', join(stagingRoot, 'Applications'));
    await mkdir(dirname(resolve(outputPath)), { recursive: true });
    await execFile(hdiutilPath, [
      'create',
      '-volname', volumeName,
      '-srcfolder', stagingRoot,
      '-ov',
      '-format', 'UDZO',
      resolve(outputPath),
    ], { env });
  } finally {
    await rm(stagingRoot, { recursive: true, force: true });
  }
}

function runTauri(args) {
  const result = spawnSync('tauri', args, { stdio: 'inherit' });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

export async function main(args, platform = process.platform, cwd = process.cwd()) {
  if (!shouldCreateCustomDmg(args, platform)) return runTauri(args);

  const buildStatus = runTauri(getTauriBuildArgs(args));
  if (buildStatus !== 0) return buildStatus;

  const target = getTauriTarget(args);
  const targetDir = join(cwd, 'src-tauri', 'target', ...(target ? [target] : []), args.includes('--debug') ? 'debug' : 'release');
  const bundleDir = join(targetDir, 'bundle');
  const config = JSON.parse(await readFile(join(cwd, 'src-tauri', 'tauri.conf.json'), 'utf8'));
  const productName = config.productName;
  const version = config.version;
  const arch = target?.includes('universal') ? 'universal' : target?.includes('aarch64') ? 'aarch64' : target?.includes('x86_64') ? 'x86_64' : process.arch === 'arm64' ? 'aarch64' : 'x86_64';
  const appPath = join(bundleDir, 'macos', `${productName}.app`);
  const outputPath = join(bundleDir, 'dmg', `${productName}_${version}_${arch}.dmg`);

  await createDmg({ appPath, outputPath, volumeName: productName });
  process.stdout.write(`Created DMG: ${outputPath}\n`);
  return 0;
}
