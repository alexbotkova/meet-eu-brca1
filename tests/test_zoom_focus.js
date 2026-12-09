'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../viewer/app.js'), 'utf8');

class Element {
  constructor(){this.children=[];this.dataset={};this.attributes={};this.textContent='';this.hidden=false;this.checked=false;}
  append(...items){this.children.push(...items);}
  appendChild(item){this.children.push(item);}
  replaceChildren(...items){this.children=items.flatMap(item=>item.fragment ? item.children : [item]);}
  setAttribute(name,value){this.attributes[name]=value;}
  querySelectorAll(){return this.children;}
}
function makeContext(){
  const elements=Object.fromEntries(['zoom-details','zoom-list','zoom-list-count','dim-zoom','mode','full-coverage'].map(id=>[id,new Element()]));
  const document={getElementById:id=>elements[id],createElement:()=>new Element(),createDocumentFragment:()=>Object.assign(new Element(),{fragment:true})};
  const context=vm.createContext({document});
  vm.runInContext(source.replace(/\binit\(\);\s*$/, ''),context);
  return {context,elements};
}

test('range list includes every requested residue with hidden and missing statuses',()=>{
  const {context,elements}=makeContext();
  vm.runInContext(`
    state.data={model:{sequence:'ACDE',plddt:[80,80,80,80]}};
    state.model={}; state.available=new Set([1,2,4]);
    state.customRange=[2,3];state.zoomPositions=[1,2,3,4];state.position=2;
    renderZoomList();
  `,context);
  const rows=elements['zoom-list'].children;
  assert.equal(elements['zoom-details'].hidden,false);
  assert.equal(elements['zoom-list-count'].textContent,'4 residues');
  assert.deepEqual(rows.map(row=>[row.children[0].textContent,row.children[1].textContent]),[
    ['A1','Hidden by region'],['C2',''],['D3','Not in structure'],['E4','Hidden by region']
  ]);
  assert.deepEqual(rows.map(row=>row.attributes['aria-pressed']),['false','true','false','false']);
});

test('large ranges retain all positions and single positions hide the range list',()=>{
  const {context,elements}=makeContext();
  vm.runInContext(`
    state.data={model:{sequence:'A'.repeat(1863)}};state.model={};
    state.available=new Set(Array.from({length:1863},(_,i)=>i+1));
    state.zoomPositions=Array.from({length:1863},(_,i)=>i+1);renderZoomList();
  `,context);
  assert.equal(elements['zoom-list'].children.length,1863);
  assert.equal(elements['zoom-list'].children.at(-1).children[0].textContent,'A1863');
  vm.runInContext('state.zoomPositions=[1];renderZoomList()',context);
  assert.equal(elements['zoom-details'].hidden,true);
  assert.equal(elements['zoom-list'].children.length,0);
});

test('gray focus applies only outside requested positions and can be disabled',()=>{
  const {context,elements}=makeContext();
  elements['dim-zoom'].checked=true;elements.mode.value='confidence';
  vm.runInContext(`state.data={model:{plddt:[95,95]}};state.zoomHasVisible=true;state.zoomSet=new Set([1]);`,context);
  assert.equal(vm.runInContext("residueColor({chain:'A',resi:1})",context),'#345eac');
  assert.equal(vm.runInContext("residueColor({chain:'A',resi:2})",context),'#a9afb5');
  elements['dim-zoom'].checked=false;
  assert.equal(vm.runInContext("residueColor({chain:'A',resi:2})",context),'#345eac');
  elements['dim-zoom'].checked=true;
  vm.runInContext('state.zoomHasVisible=false',context);
  assert.equal(vm.runInContext("residueColor({chain:'A',resi:2})",context),'#345eac');
});
