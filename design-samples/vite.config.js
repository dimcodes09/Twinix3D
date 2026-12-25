import { defineConfig } from 'vite'
export default defineConfig({ base: './', build: { rollupOptions: { input: ['index.html', 'sample-1.html', 'sample-2.html', 'sample-3.html', 'sample-4.html', 'add-product.html'] } } })
