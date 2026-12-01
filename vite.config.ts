import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  base: './',
  plugins: [{
    name: 'wilderness-gnomes-entry',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return {
          html: command === 'build' ? html.replace('./local-game/open.js', '../local-game/open.js') : html,
          tags: [{ tag: 'script', attrs: { type: 'module', src: '/src/main.ts' }, injectTo: 'body' }]
        };
      }
    }
  }],
  server: {
    watch: { ignored: ['**/artifacts/**'] },
    port: 5173,
    strictPort: true
  }
}));
