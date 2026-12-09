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
const bundled = JSON.parse(fs.readFileSync(path.join(root, 'viewer/conservation.json')));
const variants = JSON.parse(fs.readFileSync(path.join(root, 'viewer/variants.json')));
context.data = bundled;
context.sequence = variants.model.sequence;

test('validates reference mapping and refuses corrupt counts', () => {
  assert.equal(vm.runInContext('validConservation(data, sequence)', context), true);
  const broken = structuredClone(bundled);
  broken.positions[0].reference = 'A';
  context.broken = broken;
  assert.equal(vm.runInContext('validConservation(broken, sequence)', context), false);
  broken.positions[0] = {...bundled.positions[0], matches: 50};
  assert.equal(vm.runInContext('validConservation(broken, sequence)', context), false);
});

test('reports score with coverage and handles unavailable data', () => {
  vm.runInContext('state.conservation = data', context);
  const result = vm.runInContext('conservationPanel(733)', context);
  assert.match(result, /100\.0% agreement \(5\/5 match\)/);
  assert.match(result, /5\/8 sequences observed · 3 gaps/);
  vm.runInContext('state.conservation = null', context);
  assert.match(vm.runInContext('conservationPanel(733)', context), /conservation: unavailable/i);
});

test('all-gap position is unavailable instead of zero', () => {
  const copy = structuredClone(bundled);
  copy.positions[0] = {...copy.positions[0], matches: 0, observed: 0, gaps: 8, ambiguous: 0, score: null};
  context.copy = copy;
  assert.equal(vm.runInContext('validConservation(copy, sequence)', context), true);
  vm.runInContext('state.conservation = copy', context);
  assert.match(vm.runInContext('conservationPanel(1)', context), /unavailable · 0\/8 sequences observed/);
});


test('five score bands have distinct colors and exact interval boundaries', () => {
  vm.runInContext('state.conservation = data', context);
  const colors = [0, 0.2, 0.4, 0.6, 0.8, 1].map(score => {
    context.score = score;
    return vm.runInContext('agreementColor(score)', context);
  });
  assert.equal(new Set(colors.slice(0, 5)).size, 5);
  assert.equal(colors[4], colors[5]);
  context.score = 0.1999;
  assert.equal(vm.runInContext('agreementColor(score)', context), colors[0]);
});


test('colors agreement independently of coverage unless full coverage is required', () => {
  vm.runInContext('state.conservation = data', context);
  assert.equal(vm.runInContext('conservationColor(733, false)', context), vm.runInContext('agreementColor(1)', context));
  assert.equal(vm.runInContext('conservationColor(733, true)', context), '#d0d4d8');
  assert.equal(vm.runInContext('conservationColor(44, true)', context), vm.runInContext('agreementColor(1)', context));
  assert.notEqual(vm.runInContext('agreementColor(0)', context), vm.runInContext('agreementColor(1)', context));
  vm.runInContext('state.conservation = null', context);
  assert.equal(vm.runInContext('conservationColor(44, false)', context), '#d0d4d8');
});
