import assert from 'node:assert/strict';
import { chmod, mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { getTauriBuildArgs, shouldCreateCustomDmg } from '../scripts/tauriPackaging.mjs';

test('macOS default Tauri build uses the custom DMG path', () => {
  assert.equal(shouldCreateCustomDmg(['build'], 'darwin'), true);
  assert.equal(shouldCreateCustomDmg(['bundle'], 'darwin'), true);
  assert.equal(shouldCreateCustomDmg(['build', '--bundles', 'app'], 'darwin'), false);
  assert.equal(shouldCreateCustomDmg(['dev'], 'darwin'), false);
  assert.equal(shouldCreateCustomDmg(['build', '--bundles', 'dmg'], 'darwin'), true);
  assert.equal(shouldCreateCustomDmg(['build', '--bundles=dmg'], 'darwin'), true);
  assert.equal(shouldCreateCustomDmg(['build'], 'linux'), false);
});

test('custom DMG build requests only the app bundle and preserves other options', () => {
  assert.deepEqual(getTauriBuildArgs(['build', '--verbose']), ['build', '--bundles', 'app', '--verbose']);
  assert.deepEqual(getTauriBuildArgs(['build', '-b', 'app,dmg', '--target', 'aarch64-apple-darwin']), [
    'build', '--bundles', 'app', '--target', 'aarch64-apple-darwin',
  ]);
});

test('custom DMG staging includes the app and Applications link without mounting an image', async () => {
  const root = await mkdtemp(join(tmpdir(), 'meowbit-dmg-test-'));

  try {
    const appPath = join(root, 'Meowbit.app');
    const executablePath = join(appPath, 'Contents', 'MacOS');
    const outputPath = join(root, 'bundle', 'Meowbit.dmg');
    const capturePath = join(root, 'captured.json');
    const hdiutilPath = join(root, 'hdiutil');
    await mkdir(executablePath, { recursive: true });
    await writeFile(join(executablePath, 'meowbit'), 'fixture');
    await writeFile(hdiutilPath, `#!/bin/sh
args="$*"
src=""
out=""
previous=""
for arg in "$@"; do
  if [ "$previous" = "-srcfolder" ]; then src="$arg"; fi
  out="$arg"
  previous="$arg"
done
test -f "$src/Meowbit.app/Contents/MacOS/meowbit"
test "$(readlink "$src/Applications")" = "/Applications"
case "$args" in *attach*|*detach*) exit 20 ;; esac
printf '%s' "$args" > "$CAPTURE_PATH"
mkdir -p "$(dirname "$out")"
touch "$out"
`);
    await chmod(hdiutilPath, 0o755);

    const { createDmg } = await import('../scripts/tauriPackaging.mjs');
    await createDmg({ appPath, outputPath, volumeName: 'Meowbit', hdiutilPath, env: { ...process.env, CAPTURE_PATH: capturePath } });

    const argumentsPassed = await readFile(capturePath, 'utf8');
    assert.match(argumentsPassed, /-format UDZO/);
    assert.match(argumentsPassed, /-srcfolder/);
    assert.equal((await stat(outputPath)).isFile(), true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
