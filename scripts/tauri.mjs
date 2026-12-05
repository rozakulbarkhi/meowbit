import { main } from './tauriPackaging.mjs';

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  process.stderr.write(`Tauri packaging failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
