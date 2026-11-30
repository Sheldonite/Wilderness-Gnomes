// Launch the Electron shell against the running Vite dev server.
process.env.WILDERNESS_DEV_URL = process.env.WILDERNESS_DEV_URL || 'http://127.0.0.1:5173';
require('child_process').spawn(require('electron'), ['.'], { stdio: 'inherit', env: process.env });
