const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const rootDir = path.resolve(__dirname, '../..');
const resDir = path.resolve(__dirname, 'src-tauri/resources');

if (fs.existsSync(resDir)) {
  fs.rmSync(resDir, { recursive: true, force: true });
}
fs.mkdirSync(resDir, { recursive: true });

// 1. Copy node.exe (includes built-in node:sqlite!)
const nodeBin = process.env.LAN_QUIZ_NODE_BIN || process.execPath;
if (!fs.existsSync(nodeBin)) {
  throw new Error(`Node binary not found: ${nodeBin}`);
}
console.log(`[prepare-bundle] Bundling Node runtime: ${nodeBin}`);
fs.copyFileSync(nodeBin, path.join(resDir, 'node.exe'));

// 2. Bundle server into a single self-contained CJS file using esbuild
fs.mkdirSync(path.join(resDir, 'server/dist'), { recursive: true });
const esbuildBin = path.join(rootDir, 'node_modules/.bin/esbuild.cmd');
const serverEntry = path.join(rootDir, 'apps/server/src/index.ts');
const serverOut = path.join(resDir, 'server/dist/index.js');

execSync(
  `"${esbuildBin}" "${serverEntry}" --bundle --platform=node --target=node22 --outfile="${serverOut}"`,
  { stdio: 'inherit', cwd: rootDir }
);

// 3. Copy web dist
fs.cpSync(path.join(rootDir, 'apps/web/dist'), path.join(resDir, 'web/dist'), {
  recursive: true,
});

// 4. Copy shared CSS & SDK
fs.mkdirSync(path.join(resDir, 'shared'), { recursive: true });
fs.copyFileSync(
  path.join(rootDir, 'packages/shared/src/shared.css'),
  path.join(resDir, 'shared/shared.css')
);
fs.copyFileSync(
  path.join(rootDir, 'packages/shared/src/miniapp-sdk.js'),
  path.join(resDir, 'shared/miniapp-sdk.js')
);
fs.copyFileSync(
  path.join(rootDir, 'packages/shared/src/sound-engine.js'),
  path.join(resDir, 'shared/sound-engine.js')
);

// 5. Copy builtin minigames & docs
fs.cpSync(path.join(rootDir, 'packages/minigames'), path.join(resDir, 'minigames'), {
  recursive: true,
});
fs.mkdirSync(path.join(resDir, 'docs'), { recursive: true });
fs.copyFileSync(
  path.join(rootDir, 'docs/api-reference.md'),
  path.join(resDir, 'docs/api-reference.md')
);

console.log('Prepared self-contained Tauri resources bundle at:', resDir);
