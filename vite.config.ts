import { defineConfig } from 'vite';

export default defineConfig({
  // Rutas relativas: el mismo build funciona en la raíz de un dominio,
  // en https://usuario.github.io/el-bombas/ o abierto desde otra carpeta.
  base: './',
  build: {
    // WebGL2 llegó a iOS en la versión 15: ese es nuestro mínimo.
    target: ['es2021', 'safari15', 'chrome94'],
    // three.js pesa ~700 kB minificado (menos de 200 kB con gzip) y se usa
    // desde el primer fotograma, así que trocearlo no aporta nada.
    chunkSizeWarningLimit: 1200,
  },
  server: { host: true },
  preview: { host: true },
});
