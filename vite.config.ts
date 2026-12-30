import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

function copyFirebaseConfigPlugin() {
  return {
    name: 'copy-firebase-applet-config',
    writeBundle(options: {dir?: string}) {
      const src = path.resolve(__dirname, 'firebase-applet-config.json');
      const outDir = options.dir ? path.resolve(options.dir) : path.resolve(__dirname, 'dist');
      if (fs.existsSync(src) && fs.existsSync(outDir)) {
        fs.copyFileSync(src, path.join(outDir, 'firebase-applet-config.json'));
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), copyFirebaseConfigPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
