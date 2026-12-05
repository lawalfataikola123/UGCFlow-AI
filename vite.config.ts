import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // GitHub Pages serves this repository project beneath /UGCFlow-AI/.
  base: '/UGCFlow-AI/',
});
