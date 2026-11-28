import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// relative base so the build works on GitHub Pages under /<repo>/ and from a local folder
export default defineConfig({ base: './', plugins: [react()], server: { host: true } });
