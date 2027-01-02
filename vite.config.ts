import { defineConfig } from 'vite';

export default defineConfig({
  // Rutas relativas: el mismo build funciona en la raíz de un dominio,
  // en https://usuario.github.io/el-bombas/ o abierto desde otra carpeta.
  base: './',
  build: {
    // WebGL2 llegó a iOS en la versión 15: ese es nuestro mínimo.
    target: ['es2021', 'safari15', 'chrome94'],
    // Three.js va en su propio archivo: se descarga a la vez que el juego y se
    // queda en la caché del navegador de una versión a otra.
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three/ }] } },
    },
    chunkSizeWarningLimit: 800,
  },
  server: { host: true },
  preview: { host: true },
});
