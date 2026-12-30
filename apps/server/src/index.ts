import fs from 'fs';
import path from 'path';
import { createAppServer } from './server';

function writeServerLog(msg: string) {
  try {
    const dbPath = process.env.LAN_QUIZ_DB_PATH;
    const logDir =
      dbPath && dbPath !== ':memory:'
        ? path.dirname(dbPath)
        : path.join(process.cwd(), 'data');
    fs.mkdirSync(logDir, { recursive: true });
    fs.appendFileSync(
      path.join(logDir, 'server.log'),
      `[${new Date().toISOString()}] ${msg}\n`
    );
  } catch {
    // ignore logging error
  }
}

process.on('uncaughtException', (err) => {
  const text = `uncaughtException: ${err?.stack || err}`;
  console.error(text);
  writeServerLog(text);
});

process.on('unhandledRejection', (reason) => {
  const text = `unhandledRejection: ${reason instanceof Error ? reason.stack : String(reason)}`;
  console.error(text);
  writeServerLog(text);
});

async function main() {
  const port = Number(process.env.PORT || 3001);
  const server = await createAppServer({ port });
  console.log(`LAN_QUIZ_SERVER_READY port=${server.port}`);
  writeServerLog(`LAN_QUIZ_SERVER_READY port=${server.port}`);

  const shutdown = async () => {
    writeServerLog('Server shutting down...');
    await server.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.on('beforeExit', (code) => {
    writeServerLog(`process.beforeExit code=${code}`);
  });
  process.on('exit', (code) => {
    writeServerLog(`process.exit code=${code}`);
  });
}

main().catch((err) => {
  const text = `Failed to start LAN Quiz server: ${err?.stack || err}`;
  console.error(text);
  writeServerLog(text);
  process.exit(1);
});
