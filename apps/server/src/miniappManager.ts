import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import { MinigameManifest } from '@lan-quiz/shared';
import { getDataDir } from './db';

export interface ResolvedMiniapp {
  manifest: MinigameManifest;
  rootDir: string;
}

export class MiniappManager {
  private builtinDir: string;

  constructor(builtinDir?: string) {
    this.builtinDir =
      builtinDir || path.resolve(__dirname, '../../../packages/minigames');
  }

  public getUserMinigamesDir(): string {
    const dir = path.join(getDataDir(), 'minigames');
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  public listMiniapps(): ResolvedMiniapp[] {
    const result: ResolvedMiniapp[] = [];
    const seen = new Set<string>();

    const scanDir = (baseDir: string, isBuiltin: boolean) => {
      if (!fs.existsSync(baseDir)) return;
      for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const appDir = path.join(baseDir, entry.name);
        const manifestPath = path.join(appDir, 'manifest.json');
        if (!fs.existsSync(manifestPath)) continue;
        try {
          const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as MinigameManifest;
          if (!raw.id || !raw.name || !raw.entrypoints?.teacher || !raw.entrypoints?.player) {
            continue;
          }
          if (seen.has(raw.id)) continue;
          seen.add(raw.id);
          result.push({
            manifest: { ...raw, isBuiltin },
            rootDir: appDir,
          });
        } catch {
          // Skip invalid manifest
        }
      }
    };

    // User-imported miniapps take priority, then builtin
    scanDir(this.getUserMinigamesDir(), false);
    scanDir(this.builtinDir, true);
    return result;
  }

  public getMiniapp(gameId: string): ResolvedMiniapp | undefined {
    return this.listMiniapps().find((m) => m.manifest.id === gameId);
  }

  public async importFromZip(buffer: Buffer): Promise<MinigameManifest> {
    const zip = await JSZip.loadAsync(buffer);
    const entries = Object.keys(zip.files);

    // Support both root manifest.json and single top-level folder containing manifest.json
    let prefix = '';
    if (!zip.file('manifest.json')) {
      const candidate = entries.find((e) => e.endsWith('/manifest.json') && e.split('/').length === 2);
      if (!candidate) {
        throw new Error('File .zip không chứa manifest.json hợp lệ');
      }
      prefix = candidate.replace('manifest.json', '');
    }

    const manifestRaw = await zip.file(`${prefix}manifest.json`)!.async('string');
    const manifest = JSON.parse(manifestRaw) as MinigameManifest;

    if (!manifest.id || !/^[a-z0-9-]+$/.test(manifest.id)) {
      throw new Error('manifest.id chỉ được chứa chữ thường, số và dấu gạch ngang (-)');
    }
    if (!manifest.name || !manifest.entrypoints?.teacher || !manifest.entrypoints?.player) {
      throw new Error('manifest.json thiếu name hoặc entrypoints (teacher, player)');
    }

    const targetDir = path.join(this.getUserMinigamesDir(), manifest.id);
    if (fs.existsSync(targetDir)) {
      fs.rmSync(targetDir, { recursive: true, force: true });
    }
    fs.mkdirSync(targetDir, { recursive: true });

    for (const fileName of entries) {
      if (prefix && !fileName.startsWith(prefix)) continue;
      const zipObj = zip.files[fileName];
      if (zipObj.dir) continue;

      const relPath = fileName.slice(prefix.length);
      if (!relPath || relPath.includes('..')) continue;

      const destPath = path.join(targetDir, relPath);
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      const content = await zipObj.async('nodebuffer');
      fs.writeFileSync(destPath, content);
    }

    return manifest;
  }

  public deleteImportedMiniapp(gameId: string): void {
    const targetDir = path.join(this.getUserMinigamesDir(), gameId);
    if (fs.existsSync(targetDir)) {
      fs.rmSync(targetDir, { recursive: true, force: true });
    }
  }
}
