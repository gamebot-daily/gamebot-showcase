#!/usr/bin/env node
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const spec = path.join(__dirname, 'shear.spec.mjs');

const child = spawn(process.execPath, [spec], { stdio: 'inherit', cwd: path.join(__dirname, '..') });
child.on('exit', (code) => process.exit(code ?? 1));