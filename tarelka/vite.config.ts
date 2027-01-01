import { cpSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import preact from '@preact/preset-vite';
import { defaultClientConditions } from 'vite';
import { defineConfig } from 'vitest/config';

// Среды выполнения WASM едут внутри приложения: сеть для них не нужна.
const copyWasm = {
  name: 'copy-wasm',
  buildStart() {
    mkdirSync('public/litert', { recursive: true }); mkdirSync('public/zxing', { recursive: true });
    for (const f of ['litert_wasm_internal', 'litert_wasm_compat_internal'])
      for (const x of ['js', 'wasm']) if (!existsSync(`public/litert/${f}.${x}`)) cpSync(`node_modules/@litertjs/core/wasm/${f}.${x}`, `public/litert/${f}.${x}`);
    mkdirSync('public/ort', { recursive: true });
    for (const x of ['mjs', 'wasm']) cpSync(`node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.${x}`, `public/ort/ort-wasm-simd-threaded.${x}`);
    mkdirSync('public/mp', { recursive: true }); for (const x of ['js', 'wasm']) cpSync(`node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.${x}`, `public/mp/vision_wasm_internal.${x}`);
    cpSync('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm', 'public/zxing/zxing_reader.wasm');
  },
};
export default defineConfig({
  define: { __VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version.replace(/\.0$/, '')) },
  base: './', plugins: [preact(), copyWasm],
  resolve: { conditions: ['onnxruntime-web-use-extern-wasm', ...defaultClientConditions] }, // иначе WASM попадёт в сборку дважды
  build: { target: 'chrome83', cssTarget: 'chrome83', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'] },
});
