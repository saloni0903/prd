import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

export default defineConfig({
  plugins: [
    svelte(),
    {
      name: 'remove-jspdf-remote-code',
      // Ye part build ke baad js file se problematic code hata dega
      transform(code, id) {
        if (id.includes('jspdf') || id.endsWith('.js') || id.endsWith('.ts')) {
          // Hum us specific string ko "empty string" ya safe local code se replace kar rahe hain
          return {
            code: code.replace(/https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/pdfobject\/2\.1\.1\/pdfobject\.min\.js/g, ''),
            map: null
          };
        }
      }
    }
  ],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        // Minification band mat karna, par obfuscation avoid karna
        manualChunks: undefined,
      }
    }
  }
})