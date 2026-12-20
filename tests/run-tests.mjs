#!/usr/bin/env node
/** Runs the repo harness for SHEAR only (alias for CI / legacy scripts). */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const child = spawn(process.execPath, ['tests/run.mjs', 'shear'], { stdio: 'inherit', cwd: root });
child.on('exit', (code) => process.exit(code ?? 1));