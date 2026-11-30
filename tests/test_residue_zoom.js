'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

// Exercise the viewer's actual parser and zoom logic without loading WebGL.
function viewerContext() {
  const status = {
    textContent: '',
    classList: {
      warning: false,
      add() { this.warning = true; },
      remove() { this.warning = false; },
      toggle(_name, value) { this.warning = value; }
    }
  };
  const context = vm.createContext({document: {getElementById: () => status}});
  const source = fs.readFileSync(path.join(__dirname, '../viewer/app.js'), 'utf8');
  vm.runInContext(source.replace(/\ninit\(\);\s*$/, ''), context);
  vm.runInContext(`
    state.model = {};
    state.viewer = {
      calls: [],
      zoomTo(selection) { this.calls.push(selection); },
      render() {}
    };
  `, context);
  return {context, status};
}

test('parses, deduplicates and orders individual positions and ranges', () => {
  const {context} = viewerContext();
  const positions = vm.runInContext("parseZoomPositions('1750, 61, 62-64, 63, 1863')", context);
  assert.deepEqual(Array.from(positions), [61, 62, 63, 64, 1750, 1863]);
});

test('rejects malformed, reversed and out-of-bounds inputs', () => {
  const {context} = viewerContext();
  for (const input of ['', '61,', 'a61', '61-60', '0', '1864', '1.5', '1-999999999999999999']) {
    context.input = input;
    assert.throws(() => vm.runInContext('parseZoomPositions(input)', context), undefined, input);
  }
});

test('zooms only to visible positions and reports hidden or missing ones', () => {
  const {context, status} = viewerContext();
  vm.runInContext(`
    state.key = 'ring';
    state.available = new Set([61, 62, 63]);
    state.selectedRegions = new Set();
    state.customRange = [61, 62];
    zoomToPositions('61-64');
  `, context);
  const selection = vm.runInContext('state.viewer.calls[0]', context);
  assert.equal(selection.chain, 'M');
  assert.deepEqual(Array.from(selection.resi), [61, 62]);
  assert.match(status.textContent, /Not in this structure: 64/);
  assert.match(status.textContent, /Hidden by region selection: 63/);
  assert.equal(status.classList.warning, true);
});

test('maps human positions to mouse structure numbering and leaves camera unchanged when none are visible', () => {
  const {context, status} = viewerContext();
  vm.runInContext(`
    state.key = 'mouse';
    state.available = new Set([1394, 1395]);
    zoomToPositions('1394');
  `, context);
  const selection = vm.runInContext('state.viewer.calls[0]', context);
  assert.deepEqual(Array.from(selection.resi), [15]);
  assert.equal(selection.expand, 12);
  vm.runInContext("zoomToPositions('1, 2')", context);
  assert.equal(vm.runInContext('state.viewer.calls.length', context), 1);
  assert.match(status.textContent, /camera was not moved/);
});
