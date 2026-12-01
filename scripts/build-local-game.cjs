const fs = require('node:fs');
const path = require('node:path');

async function main() {
  const { build } = await import('vite');
  const root = path.resolve(__dirname, '..');
  const destination = path.join(root, 'local-game');
  // Vite's library build inlines artwork. Data URLs stay readable when Phaser
  // samples sprite and terrain pixels from an HTML file opened directly on disk.
  const result = await build({
    configFile: false,
    root,
    build: {
      lib: { entry: 'src/main.ts', name: 'WildernessGnomes', formats: ['iife'] },
      minify: true,
      cssCodeSplit: false,
      write: false,
      reportCompressedSize: false
    }
  });
  const files = (Array.isArray(result) ? result : [result]).flatMap(bundle => bundle.output);
  const chunks = files.filter(file => file.type === 'chunk');
  const css = files.find(file => file.type === 'asset' && file.fileName.endsWith('.css'));
  if (chunks.length !== 1 || !css || files.length !== 2) {
    throw new Error('Expected one classic script and one stylesheet with all assets embedded.');
  }
  const stylesheet = String(css.source).replace(/<\/style/gi, '<\\/style');
  const script = chunks[0].code.replace(/<\/script/gi, '<\\/script');
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Wilderness Gnomes</title>
  <style>${stylesheet}</style>
</head>
<body>
  <div id="game-root"></div>
  <div id="ui-root"></div>
  <script>${script}</script>
</body>
</html>
`;
  fs.mkdirSync(destination, { recursive: true });
  fs.writeFileSync(path.join(destination, 'index.html'), html);
  fs.writeFileSync(path.join(destination, 'open.js'), "location.replace(new URL('index.html', document.currentScript.src).href);\n");
  console.log(`Local game ready at ${path.join(destination, 'index.html')}`);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
