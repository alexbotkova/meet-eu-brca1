'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../viewer/app.js'), 'utf8');

function contextWithTracks() {
  const elements = {};
  for (const kind of ['conservation', 'confidence', 'clinvar']) {
    const calls = [];
    const ctx = {fillStyle:'', fillRect(x,y,w,h){calls.push({x,y,w,h,color:this.fillStyle});}};
    elements[`track-${kind}`] = {calls, getBoundingClientRect:()=>({width:4}), getContext:()=>ctx};
  }
  for (const key of ['track-window', 'track-start', 'track-end']) elements[key] = {};
  elements['full-coverage'] = {checked:false};
  const legends = {};
  const context = vm.createContext({document: {
    getElementById: id=>elements[id],
    querySelector: id=>legends[id] || (legends[id]={})
  }});
  vm.runInContext(source.replace(/\binit\(\);\s*$/, ''), context);
  return {context,elements};
}

test('screen columns cover every human position without inventing exact positions', () => {
  const {context} = contextWithTracks();
  context.width=400;
  const bins=JSON.parse(vm.runInContext(`JSON.stringify(Array.from({length:width},(_,x)=>trackColumnRange(x,width,1,1863)))`,context));
  assert.equal(bins[0][0],1);
  assert.equal(bins.at(-1)[1],1863);
  for (let i=1;i<bins.length;i++) assert.equal(bins[i][0],bins[i-1][1]+1);
  const expanded=JSON.parse(vm.runInContext('JSON.stringify(trackColumnRange(10,100,30,39))',context));
  assert.deepEqual(expanded,[31,31]);
});

test('grouped columns preserve distinct score bands and all selected ClinVar categories', () => {
  const {context,elements} = contextWithTracks();
  vm.runInContext(`
    state.trackStart=1;state.trackEnd=4;
    state.data={model:{plddt:[95,55,80,40]}};
    state.conservation={positions:[
      {score:0,observed:2,total:2},{score:1,observed:2,total:2},
      {score:0.5,observed:1,total:2},{score:null,observed:0,total:2}
    ]};
    state.byPos=new Map([
      [1,[{germline_classification:'Pathogenic'}]],
      [2,[{germline_classification:'Benign'}]],
      [3,[{germline_classification:'Uncertain significance'}]]
    ]);
    drawTracks();
  `,context);
  const conservation=elements['track-conservation'].calls.filter(c=>c.x===0 && c.w===1);
  assert.deepEqual(conservation.map(c=>c.color),['#440154','#fde725']);
  const confidence=elements['track-confidence'].calls.filter(c=>c.x===0 && c.w===1);
  assert.deepEqual(confidence.map(c=>c.color),['#345eac','#ebc95c']);
  const clinvar=elements['track-clinvar'].calls.filter(c=>c.x===0 && c.w===1);
  assert.deepEqual(clinvar.map(c=>[c.y,c.color]),[[0,'#c84746'],[5,'#2e6fb5']]);
  assert.equal(elements['track-clinvar'].calls.some(c=>c.color==='#c88d25'),false);
});

test('full coverage control masks incomplete conservation independently of view mode', () => {
  const {context,elements}=contextWithTracks();
  vm.runInContext(`state.conservation={positions:[{score:0.5,observed:1,total:2}]}`,context);
  assert.notEqual(vm.runInContext('conservationColor(1,false)',context),'#d0d4d8');
  elements['full-coverage'].checked=true;
  assert.equal(vm.runInContext("conservationColor(1,$('full-coverage').checked)",context),'#d0d4d8');
});

test('dimming respects selected regions and proportional boundary columns', () => {
  const {context,elements}=contextWithTracks();
  vm.runInContext(`
    state.trackStart=1;state.trackEnd=4;
    state.customRange=[2,3];
    state.data={model:{plddt:[95,55,80,40]}};
    state.conservation={positions:[1,2,3,4].map(()=>({score:1,observed:2,total:2}))};
    drawTracks();
  `,context);
  for (const kind of ['conservation','confidence','clinvar']) {
    const masks=elements[`track-${kind}`].calls.filter(c=>c.color.startsWith('rgba('));
    assert.deepEqual(masks.map(c=>[c.x,c.color]),[[0,'rgba(104, 112, 120, 0.3)'],[1,'rgba(104, 112, 120, 0.3)']]);
  }
  assert.equal(vm.runInContext('trackDimmingFraction(1,4,[[1,4]])',context),0);
  assert.equal(vm.runInContext('trackDimmingFraction(1,4,[[5,8]])',context),1);
  assert.ok(Math.abs(vm.runInContext('trackDimmingFraction(1,6,[[1,2],[5,6]])',context)-1/3)<1e-12);
});

test('no explicit region selection leaves all positions undimmed', () => {
  const {context}=contextWithTracks();
  assert.equal(vm.runInContext('trackDimmingFraction(500,700,selectedRanges())',context),0);
  vm.runInContext("state.selectedRegions=new Set(['ring']);state.customRange=[1650,1700]",context);
  assert.equal(vm.runInContext('trackDimmingFraction(1,110,selectedRanges())',context),0);
  assert.equal(vm.runInContext('trackDimmingFraction(500,700,selectedRanges())',context),1);
  assert.equal(vm.runInContext('trackDimmingFraction(1650,1700,selectedRanges())',context),0);
});


test('optional 3D overlay marks single and multiple selected classifications separately', () => {
  const {context}=contextWithTracks();
  vm.runInContext(`
    state.key='af';
    state.selectedCategories=new Set(['pathogenic','benign']);
    state.byPos=new Map([
      [1,[{germline_classification:'Pathogenic'}]],
      [2,[{germline_classification:'Pathogenic'},{germline_classification:'Benign'}]]
    ]);
    state.model={selectedAtoms:()=>[
      {chain:'A',resi:1,x:0,y:0,z:0},{chain:'A',resi:2,x:1,y:1,z:1}
    ]};
    state.viewer={addShape:()=>({spheres:[],addSphere(s){this.spheres.push(s);}})};
    addOverlapMarkers([1,2],true);
  `,context);
  assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(state.markerShapes.map(s=>s.spheres.map(x=>x.color)))',context)),
    [['#c84746'],['#c84746','#2e6fb5']]);
  vm.runInContext('state.markerShapes=[];addOverlapMarkers([1,2],false)',context);
  assert.equal(vm.runInContext('state.markerShapes.length',context),1);
});

test('missing model confidence is gray rather than a low-confidence score', () => {
  const {context}=contextWithTracks();
  vm.runInContext('state.data={model:{plddt:[null]}}',context);
  assert.equal(vm.runInContext('confidenceColor(1)',context),'#d0d4d8');
});
