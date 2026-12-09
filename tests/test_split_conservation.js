'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../viewer/app.js'), 'utf8');
function viewer() {
  const elements = {mode:{value:'split'}, 'dim-zoom':{checked:true}, 'full-coverage':{checked:false}};
  const context = vm.createContext({document:{getElementById:id=>elements[id]}});
  vm.runInContext(source.replace(/\binit\(\);\s*$/, ''), context);
  vm.runInContext(`
    state.data={model:{plddt:[95,95]}};
    state.split={positions:{1:'train',2:'test'}};
    state.conservation={positions:[{score:0.5,observed:2,total:2},{score:1,observed:2,total:2}]};
    state.zoomHasVisible=true;
    state.zoomSet=new Set([1]);
  `, context);
  return {context,elements};
}

test('split colors coexist with conservation and zoom focus',()=>{
  const {context,elements}=viewer();
  assert.equal(vm.runInContext("residueColor({chain:'A',resi:1})",context),'#0072b2');
  assert.equal(vm.runInContext("residueColor({chain:'A',resi:2})",context),'#a9afb5');
  elements['dim-zoom'].checked=false;
  assert.equal(vm.runInContext("residueColor({chain:'A',resi:2})",context),'#a4458a');
  elements.mode.value='conservation';
  assert.equal(vm.runInContext("residueColor({chain:'A',resi:1})",context),'#21918c');
});

test('a missing split assignment is shown as unavailable',()=>{
  const {context,elements}=viewer();
  elements['dim-zoom'].checked=false;
  vm.runInContext('state.split=null',context);
  assert.equal(vm.runInContext("residueColor({chain:'A',resi:1})",context),'#d0d4d8');
});
