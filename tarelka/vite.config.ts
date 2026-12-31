import { cpSync, existsSync, mkdirSync } from 'node:fs';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vitest/config';

// Среды выполнения WASM едут внутри приложения: сеть для них не нужна.
const copyWasm = {
  name: 'copy-wasm',
  buildStart() {
    mkdirSync('public/litert', { recursive: true }); mkdirSync('public/zxing', { recursive: true });
    for (const f of ['litert_wasm_internal', 'litert_wasm_compat_internal'])
      for (const x of ['js', 'wasm']) if (!existsSync(`public/litert/${f}.${x}`)) cpSync(`node_modules/@litertjs/core/wasm/${f}.${x}`, `public/litert/${f}.${x}`);
    cpSync('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm', 'public/zxing/zxing_reader.wasm');
  },
};
export default defineConfig({
  base: './', plugins: [preact(), copyWasm],
  build: { target: 'chrome83', cssTarget: 'chrome83', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'] },
});
