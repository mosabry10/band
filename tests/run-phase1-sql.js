#!/usr/bin/env node
// Launch the Phase 1 SQL suite with a configurable Python interpreter.
// BAND_PYTHON overrides the interpreter; default is python3 on PATH.
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const python = process.env.BAND_PYTHON || 'python3';
const script = path.join(__dirname, 'run-phase1-sql.py');
const result = spawnSync(python, [script], { stdio: 'inherit' });

if (result.error) {
  console.error(
    `Could not run Python interpreter "${python}": ${result.error.message}\n` +
    'Install Python 3, or set BAND_PYTHON to its path, e.g.:\n' +
    '  BAND_PYTHON=/path/to/venv/bin/python npm run test:phase1-sql\n' +
    'Then install test dependencies:\n' +
    '  "$BAND_PYTHON" -m pip install -r tests/requirements.txt'
  );
  process.exit(1);
}
process.exit(result.status === null ? 1 : result.status);
