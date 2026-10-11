import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // ExcelJS is loaded only when Export to Excel is first clicked. Pre-bundling it up front stops the dev server from
  // discovering it at that moment and reloading the page, which would lose the results on screen.
  optimizeDeps: { include: ['exceljs'] },
});
