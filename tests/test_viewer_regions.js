'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'viewer/app.js'), 'utf8');
const context = vm.createContext({});
vm.runInContext(source.replace(/\binit\(\);\s*$/, ''), context);

function selection(keys, available = []) {
  context.keys = keys;
  context.positions = available;
  return JSON.parse(vm.runInContext(`
    state.selectedRegions = new Set(keys);
    state.customRange = null;
    state.available = new Set(positions);
    JSON.stringify({ ranges: selectedRanges(), visible: visiblePositions() });
  `, context));
}

test('guide regions select their inclusive approximate boundaries', () => {
  for (const [key, start, end] of [
    ['ring', 1, 110], ['middle', 110, 1640],
    ['coil', 1390, 1420], ['brct', 1640, 1863]
  ]) {
    const positions = [start - 1, start, end, end + 1].filter(p => p >= 1 && p <= 1863);
    assert.deepEqual(selection([key], positions), {
      ranges: [[start, end]], visible: [start, end]
    });
  }
});

test('overlapping selections merge without excluding the coiled-coil', () => {
  assert.deepEqual(selection(['middle', 'coil', 'brct'], [109, 110, 1390, 1420, 1640, 1863]), {
    ranges: [[110, 1863]], visible: [110, 1390, 1420, 1640, 1863]
  });
});

test('experimental coverage stays separate from guide-based ranges', () => {
  assert.deepEqual(selection(['brct'], [1650, 1859]), {
    ranges: [[1640, 1863]], visible: [1650, 1859]
  });
});

test('controls expose the guide names and ranges', () => {
  const html = fs.readFileSync(path.join(root, 'viewer/index.html'), 'utf8');
  for (const label of [
    'RING domain (1–110)', 'Disordered middle (110–1640)',
    'Coiled-coil (1390–1420)', 'Tandem BRCT repeats (1640–1863)'
  ]) assert.ok(html.includes(label), `Missing control: ${label}`);
});
