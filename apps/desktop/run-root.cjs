const { spawnSync } = require('child_process');
const path = require('path');

const target = process.argv[2]; // 'web' or 'root'
const script = process.argv[3]; // 'dev' or 'build'

const env = { ...process.env };
delete env.npm_config_workspace;

const prefix = target === 'web' ? path.resolve(__dirname, '../web') : path.resolve(__dirname, '../..');
const res = spawnSync('npm', ['--prefix', prefix, 'run', script], {
  stdio: 'inherit',
  shell: true,
  env,
});

if ((res.status ?? 1) !== 0) {
  process.exit(res.status ?? 1);
}

if (target === 'root' && script === 'build') {
  require('./prepare-bundle.cjs');
}
