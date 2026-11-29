// SPDX-License-Identifier: Apache-2.0
import fs from 'fs';
import path from 'path';
import YAML from 'yaml';
import { AppConfig, ConfigSchema } from './schema';

let _config: AppConfig | null = null;
let _configPath: string = '';

function readConfigFile(configPath: string): string {
  try {
    if (fs.statSync(configPath).size > 1024 * 1024) throw new Error('Config exceeds 1 MiB');
    return fs.readFileSync(configPath, 'utf8');
  } catch (err: any) {
    if (err?.code === 'ENOENT') {
      throw new Error(`Config file not found: ${configPath}`);
    }
    throw new Error(`Failed to read config file: ${configPath}. ${err?.message ?? String(err)}`);
  }
}

export function loadConfig(filePath: string): AppConfig {
  _configPath = path.resolve(filePath);
  const raw = readConfigFile(_configPath);
  const parsed = YAML.parse(raw);
  _config = ConfigSchema.parse(parsed);
  return _config;
}

export function reloadConfig(apply: (next: AppConfig) => void): AppConfig {
  if (!_configPath) throw new Error('Config not loaded yet');
  const raw = readConfigFile(_configPath);
  const parsed = YAML.parse(raw);
  const next = ConfigSchema.parse(parsed);
  const current = getConfig();
  for (const key of ['telegram', 'storage', 'http', 'startup'] as const) {
    if (JSON.stringify(current[key]) !== JSON.stringify(next[key])) throw new Error(`${key} changes require restart`);
  }
  apply(next);
  _config = next;
  return next;
}

export function getConfig(): AppConfig {
  if (!_config) throw new Error('Config not loaded');
  return _config;
}
