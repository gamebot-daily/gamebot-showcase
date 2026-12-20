#!/usr/bin/env node
import { runShearRegressionSim } from './shear-regression.mjs';

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

try {
  runShearRegressionSim({ ok: assert });
  console.log('✓ SHEAR regression sim: endless upper deck + permanent baked shear');
} catch (e) {
  console.error(e);
  process.exit(1);
}