import { defineConfig } from 'vite';

// The sample packs sit next to this folder, so the dev server needs to read one level up.
export default defineConfig({ server: { fs: { allow: ['..', '../../packages/core'] } } });
