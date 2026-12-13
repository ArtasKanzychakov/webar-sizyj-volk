import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

// base './' — сайт работает из любой папки (в том числе https://<user>.github.io/<repo>/).
// В dev-режиме включён самоподписанный https: камера на телефоне доступна только на https.
export default defineConfig(({ command }) => ({
  base: './',
  plugins: command === 'serve' ? [basicSsl()] : [],
  resolve: { dedupe: ['three'] },
  build: { target: 'es2020', chunkSizeWarningLimit: 4000 },
  server: { host: true },
}));
