'use strict';
// PDB author chain and residue numbers verified against the supplied structures.
const STRUCTURES = {
  af: { title:'Full-length human BRCA1', url:'https://alphafold.ebi.ac.uk/files/AF-P38398-F1-model_v6.pdb', format:'pdb', sha:'b2af213e2ef20f95c349a2159d628321205ad55b64511dd9e891b8a652d8a1a4', chain:'A', first:1, last:1863, partner:null, info:'<strong>AlphaFold v6 · predicted human BRCA1.</strong> Residues 1–1863. Colors indicate pLDDT local confidence; the overall pose is a prediction. <a href="https://alphafold.ebi.ac.uk/entry/P38398" target="_blank" rel="noopener">AlphaFold DB ↗</a>' },
  ring: { title:'RING · human BRCA1 / BARD1', url:'https://files.rcsb.org/download/7LYB.cif', format:'cif', sha:'c1c38a275cfc665ec0a8578fc3191814cf995cccf4b8ec743edc0c44958c59f0', chain:'M', first:4, last:97, partner:'N', info:'<strong>7LYB · human · cryo-EM, 3.28 Å.</strong> BRCA1 author chain M, residues 4–97; BARD1 chain N. The deposited complex has additional partners not displayed here. <a href="https://www.rcsb.org/structure/7LYB" target="_blank" rel="noopener">RCSB PDB ↗</a>' },
  brct: { title:'BRCT · human BRCA1 / RIF1', url:'https://files.rcsb.org/download/8RS8.cif', format:'cif', sha:'aa0e910fddc6766a6879931d22f7eabc1c2a5ed8d5e1182ee2b2ee321d7fa8bc', chain:'A', first:1650, last:1859, partner:'E', info:'<strong>8RS8 · human · X-ray, 1.31 Å.</strong> BRCA1 author chain A, residues 1650–1859, with RIF1 phosphopeptide chain E. <a href="https://www.rcsb.org/structure/8RS8" target="_blank" rel="noopener">RCSB PDB ↗</a>' },
  mouse: { title:'Coiled-coil · mouse BRCA1 / PALB2', url:'https://files.rcsb.org/download/7K3S.pdb', format:'pdb', sha:'f7f6d9137746bd411a7e7e0cacb80c6b883ba2201aed2c5dc6b9ed9b4a4af90e', chain:'A', first:1394, last:1423, offset:1379, partner:'B', info:'<strong>7K3S · mouse · solution NMR.</strong> First conformer; mouse BRCA1 chain A construct positions 15–44 align to human residues 1394–1423 (24/30 identical). Mouse PALB2 chain B. This is a homologous comparison, not a human experimental structure. <a href="https://www.rcsb.org/structure/7K3S" target="_blank" rel="noopener">RCSB PDB ↗</a>' }
};
const PALETTE = {pathogenic:'#c84746',benign:'#2e6fb5',uncertain:'#c88d25',conflicting:'#895caf',other:'#787d85'};
const LABELS = {pathogenic:'Pathogenic / likely pathogenic',benign:'Benign / likely benign',uncertain:'Uncertain significance',conflicting:'Conflicting classifications',other:'Other / unclassified'};
const SPLIT_COLORS = {train:'#0072b2',validation:'#d18100',test:'#a4458a'};
const SPLIT_LABELS = {train:'Train',validation:'Validation',test:'Test'};
const $ = id => document.getElementById(id);
const REGIONS = {
  // Inclusive navigation ranges based on the approximate course-guide boundaries.
  ring: [[1,110]], middle: [[110,371],[391,848],[864,1389],[1421,1640]], coil: [[1390,1420]], brct: [[1640,1863]],
  // Candidate helices in the AlphaFold model; these are not experimentally confirmed.
  helices: [[372,390],[849,863]]
};
const state = {data:null, conservation:null, split:null, byPos:new Map(), viewer:null, model:null, key:'af', position:null, loadId:0, available:new Set(), selectedRegions:new Set(), customRange:null, selectedCategories:new Set(['pathogenic','benign']), markerShapes:[], selectedLabel:null, zoomPositions:[], zoomSet:new Set(), zoomHasVisible:false, trackStart:1, trackEnd:1863};
function category(value) {
  let text = value.toLowerCase();
  if (text.includes('conflicting')) return 'conflicting';
  if (text.includes('uncertain')) return 'uncertain';
  if (text.includes('pathogenic')) return 'pathogenic';
  if (text.includes('benign')) return 'benign';
  return 'other';
}
function humanPos(atom) {
  const s = STRUCTURES[state.key];
  if (atom.chain !== s.chain || !Number.isInteger(Number(atom.resi))) return null;
  const pos = Number(atom.resi) + (s.offset || 0);
  return pos >= s.first && pos <= s.last ? pos : null;
}
function structurePos(position) {
  const s = STRUCTURES[state.key];
  return position >= s.first && position <= s.last ? position - (s.offset || 0) : null;
}
function matchingRecords(pos) {
  return (state.byPos.get(pos) || []).filter(row => state.selectedCategories.has(category(row.germline_classification)));
}
function positionCategories(pos) {
  const present = new Set(matchingRecords(pos).map(row => category(row.germline_classification)));
  return Object.keys(PALETTE).filter(key=>present.has(key));
}
function positionColor(pos) {
  const cats = positionCategories(pos);
  // A position with multiple classes gets separate colored markers instead of an arbitrary mixed color.
  return cats.length===1 ? PALETTE[cats[0]] : '#d0d4d8';
}
function updateFilterSummary() {
  let records=0, positions=0, targets=0, displayedRecords=0, displayedPositions=0;
  const visible=new Set(visiblePositions());
  for (const [pos] of state.byPos) {
    const matches=matchingRecords(pos);
    if (!matches.length) continue;
    records+=matches.length; positions++;
    targets+=matches.filter(row=>row.project_set==='predict').length;
    if (visible.has(pos)) {displayedRecords+=matches.length;displayedPositions++;}
  }
  $('filter-summary').textContent=`Frozen snapshot: ${records} matching records at ${positions} positions, including ${targets} of 4,606 prediction targets. Current structure and shown regions: ${displayedRecords} records at ${displayedPositions} positions.`;
}
function clearOverlapMarkers() {
  for (const shape of state.markerShapes) state.viewer.removeShape(shape);
  state.markerShapes=[];
}
function addOverlapMarkers(positions, allMatches=false) {
  // The dots are display annotations arranged around CA, not mutant coordinates.
  const s=STRUCTURES[state.key];
  const atoms=state.model.selectedAtoms({chain:s.chain,atom:'CA',resi:positions.map(structurePos)});
  const seen=new Set();
  for (const atom of atoms) {
    const p=humanPos(atom), cats=positionCategories(p);
    if (!p || seen.has(p) || !cats.length || (!allMatches && cats.length<2) || dimZoomPosition(p)) continue;
    seen.add(p);
    const shape=state.viewer.addShape({clickable:true,callback:()=>selectPosition(p,false)});
    cats.forEach((key,i)=>{
      const angle=(2*Math.PI*i/cats.length), radius=1.65;
      shape.addSphere({center:{x:atom.x+radius*Math.cos(angle),y:atom.y+radius*Math.sin(angle),z:atom.z},radius:0.75,color:PALETTE[key],quality:1});
    });
    // Preserve each sphere's vertex color; 3Dmol otherwise overrides them with the shape color.
    shape.color=undefined;
    state.markerShapes.push(shape);
  }
}
function confidenceColor(pos) {
  const n = state.data.model.plddt[pos-1];
  if (!Number.isFinite(n)) return '#d0d4d8';
  return n >= 90 ? '#345eac' : n >= 70 ? '#71c7cf' : n >= 50 ? '#ebc95c' : '#e79958';
}
// Distinct color bands, ordered from low to high agreement; gray marks unavailable coverage.
const CONSERVATION_BANDS = [
  {color:'#440154', label:'0–<20%'},
  {color:'#3b528b', label:'20–<40%'},
  {color:'#21918c', label:'40–<60%'},
  {color:'#e76f00', label:'60–<80%'},
  {color:'#fde725', label:'80–100%'}
];
function agreementColor(score) {
  return CONSERVATION_BANDS[Math.min(4, Math.max(0, Math.floor(score*5)))].color;
}
function conservationColor(position, requireFullCoverage) {
  const row=state.conservation?.positions[position-1];
  if (!row || row.score===null || (requireFullCoverage && row.observed<row.total)) return '#d0d4d8';
  return agreementColor(row.score);
}
function dimZoomPosition(position) {
  return state.zoomHasVisible && $('dim-zoom').checked && !state.zoomSet.has(position);
}
function residueColor(atom) {
  const p = humanPos(atom);
  if (!p) return '#b0b8c0';
  if (dimZoomPosition(p)) return '#a9afb5';
  if ($('mode').value === 'variants') return positionColor(p);
  if ($('mode').value === 'conservation') return conservationColor(p,$('full-coverage').checked);
  if ($('mode').value === 'split') return SPLIT_COLORS[state.split?.positions[p]] || '#d0d4d8';
  return state.key === 'af' ? confidenceColor(p) : '#667788';
}
function legend() {
  const mode = $('mode').value;
  let entries, explanation='';
  if (mode==='conservation') {
    entries=CONSERVATION_BANDS.map(band=>[band.color,band.label]);
    entries.push(['#d0d4d8', $('full-coverage').checked ? 'Unavailable / incomplete coverage' : 'Unavailable']);
    explanation=$('full-coverage').checked ? 'Exploratory reference agreement; incomplete coverage is gray.' : 'Exploratory reference agreement; some colors use incomplete coverage.';
  } else if (mode==='split') {
    entries=Object.entries(SPLIT_LABELS).map(([k,v])=>[SPLIT_COLORS[k],v]).concat([['#d0d4d8','No labelled reference assignment']]);
  } else if (mode==='confidence') {
    entries=state.key==='af' ? [['#345eac','Very high ≥90'],['#71c7cf','Confident 70–90'],['#ebc95c','Low 50–70'],['#e79958','Very low <50']] : [['#667788','Experimental BRCA1'],['#b0b8c0','Binding partner']];
  } else {
    entries=Object.entries(LABELS).filter(([k])=>state.selectedCategories.has(k)).map(([k,v])=>[PALETTE[k],v]).concat([['#d0d4d8','No match / overlap']]);
    explanation='Multiple colored dots = multiple selected classifications at one position';
  }
  if (state.zoomHasVisible && $('dim-zoom').checked) entries.push(['#a9afb5','Outside zoom focus']);
  if (state.position) entries.push(['#d414b3','Selected residue']);
  $('legend').innerHTML = entries.map(([color,name])=>`<span><i style="background:${color}"></i>${name}</span>`).join('') + (explanation ? `<span>${explanation}</span>` : '');
}
// A screen column represents a position or a group of adjacent positions.
function trackColumnRange(x, width, start, end) {
  const count=end-start+1;
  const a=start+Math.floor(x*count/width);
  return [a, Math.max(a, start+Math.floor((x+1)*count/width)-1)];
}
// Preserve mixed selection boundaries when several residues share one screen column.
function trackDimmingFraction(start,end,ranges) {
  const covered=ranges.reduce((sum,[a,b])=>sum+Math.max(0,Math.min(end,b)-Math.max(start,a)+1),0);
  return 1-Math.min(1,covered/(end-start+1));
}
function setTrackWindow(start,end) {
  state.trackStart=Math.max(1,start); state.trackEnd=Math.min(1863,end);
  drawTracks();
}
function focusTracks(start,end=start) {
  const padding=Math.max(10, Math.ceil((end-start+1)*0.1));
  setTrackWindow(start-padding,end+padding);
}
function trackLegend(entries) {
  return entries.map(([color,label])=>`<span class="key-item"><i style="background:${color}"></i>${label}</span>`).join('');
}
function drawTracks() {
  if (!state.data) return;
  const start=state.trackStart, end=state.trackEnd, ranges=selectedRanges();
  $('track-window').textContent=`Positions ${start}–${end}`;
  $('track-start').textContent=start; $('track-end').textContent=end;
  const kinds=['conservation','confidence','clinvar'];
  for (const kind of kinds) {
    const canvas=$(`track-${kind}`), box=canvas.getBoundingClientRect();
    const width=Math.max(1, Math.floor(box.width-2)), height=kind==='clinvar'?25:16;
    canvas.width=width; canvas.height=height;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=kind==='clinvar'?'#f4f5f6':'#d0d4d8'; ctx.fillRect(0,0,width,height);
    for (let x=0; x<width; x++) {
      const [a,b]=trackColumnRange(x,width,start,end);
      if (kind==='clinvar') {
        const cats=new Set();
        for (let p=a;p<=b;p++) for (const cat of positionCategories(p)) cats.add(cat);
        Object.keys(PALETTE).forEach((key,i)=>{if(cats.has(key)){ctx.fillStyle=PALETTE[key];ctx.fillRect(x,i*5,1,5);}});
      } else {
        const colors=new Set();
        for (let p=a;p<=b;p++) colors.add(kind==='conservation' ? conservationColor(p,$('full-coverage').checked) : confidenceColor(p));
        const stripes=[...colors];
        stripes.forEach((color,i)=>{const top=Math.floor(i*height/stripes.length), bottom=Math.floor((i+1)*height/stripes.length);ctx.fillStyle=color;ctx.fillRect(x,top,1,bottom-top);});
      }
      const dim=trackDimmingFraction(a,b,ranges);
      if (dim>0) {ctx.fillStyle=`rgba(104, 112, 120, ${0.6*dim})`;ctx.fillRect(x,0,1,height);}
    }
    if (state.position>=start && state.position<=end) {
      const x=Math.floor((state.position-start)/(end-start+1)*width);
      ctx.fillStyle='#111'; ctx.fillRect(x,0,1,height);
    }
  }
  document.querySelector('.conservation-key').innerHTML=trackLegend(CONSERVATION_BANDS.map(b=>[b.color,b.label]));
  document.querySelector('.confidence-key').innerHTML=trackLegend([['#345eac','≥90'],['#71c7cf','70–<90'],['#ebc95c','50–<70'],['#e79958','<50']]);
  document.querySelector('.clinvar-key').innerHTML=trackLegend(Object.entries(LABELS).map(([k,v])=>[PALETTE[k],v]));
}
function inspectTrack(event) {
  const box=event.currentTarget.getBoundingClientRect(), width=Math.max(1,Math.floor(box.width-2));
  const x=Math.min(width-1,Math.max(0,Math.floor((event.clientX-box.left-1)/width*width)));
  const [start,end]=trackColumnRange(x,width,state.trackStart,state.trackEnd);
  if (start===end) selectPosition(start,true);
  else focusTracks(start,end);
}
function selectedRanges() {
  const ranges = [...state.selectedRegions].flatMap(key => REGIONS[key]);
  if (state.customRange) ranges.push(state.customRange);
  if (!ranges.length) return [[1,1863]];
  const merged=[];
  for (const [start,end] of ranges.slice().sort((a,b)=>a[0]-b[0])) {
    const last=merged[merged.length-1];
    if (last && start <= last[1]+1) last[1]=Math.max(last[1],end);
    else merged.push([start,end]);
  }
  return merged;
}
function isSelected(position) {
  return selectedRanges().some(([start,end])=>position>=start && position<=end);
}
function visiblePositions() {
  const ranges=selectedRanges();
  return [...state.available].filter(p=>ranges.some(([start,end])=>p>=start && p<=end)).sort((a,b)=>a-b);
}
function showRangeStatus() {
  const el = $('range-status');
  if (!state.model) { el.textContent = ''; el.classList.remove('warning'); return; }
  const positions=visiblePositions(), ranges=selectedRanges();
  const total=ranges.reduce((n,[start,end])=>n+end-start+1,0);
  const description=ranges.map(([start,end])=>start===end ? `${start}` : `${start}–${end}`).join(', ');
  if (!positions.length) {
    el.textContent = `None of the selected BRCA1 residues (${description}) are available in this structure. Change the selection or structure.${STRUCTURES[state.key].partner && $('partners').checked ? ' The partner may still be displayed.' : ''}`;
  } else if (positions.length < total) {
    el.textContent = `Showing ${positions.length} of ${total} selected BRCA1 residues (${description}); the rest are not represented in this structure.`;
  } else {
    el.textContent = `Showing ${total} BRCA1 residues (${description}).`;
  }
  el.classList.toggle('warning', positions.length < total);
}
function drawSelection(preview=null) {
  const band=$('sequence-selection'); band.replaceChildren();
  function addBand(start,end,cls) {
    const span=document.createElement('span');span.className=cls;
    span.style.left=`${(start-1)/1863*100}%`;
    span.style.width=`${(end-start+1)/1863*100}%`;
    band.appendChild(span);
  }
  for (const [start,end] of selectedRanges()) addBand(start,end,'sequence-selection');
  if (preview) addBand(preview[0],preview[1],'sequence-preview');
  document.querySelectorAll('[data-region]').forEach(button=>button.setAttribute('aria-pressed',String(state.selectedRegions.has(button.dataset.region))));
  $('remove-custom').hidden=!state.customRange;
}
function focusRange() {
  const positions = visiblePositions();
  if (!state.model || !positions.length) return;
  const sel = {chain:STRUCTURES[state.key].chain, resi:positions.map(structurePos)};
  if (positions.length === 1) sel.expand = 12;
  state.viewer.zoomTo(sel, 500);
  state.viewer.render();
}
function parseZoomPositions(input) {
  const positions=new Set();
  for (const part of input.split(',')) {
    const match=part.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!match) throw new Error('Enter positions or ranges separated by commas, for example 61, 1650-1700.');
    const start=Number(match[1]), end=match[2] === undefined ? start : Number(match[2]);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start<1 || end>1863 || start>end) {
      throw new Error('Use human BRCA1 positions from 1 to 1863, with each range in increasing order.');
    }
    for (let position=start;position<=end;position++) positions.add(position);
  }
  return [...positions].sort((a,b)=>a-b);
}
function formatPositions(positions) {
  const ranges=[];
  for (const position of positions) {
    const last=ranges[ranges.length-1];
    if (last && position===last[1]+1) last[1]=position;
    else ranges.push([position,position]);
  }
  return ranges.map(([start,end])=>start===end ? `${start}` : `${start}–${end}`).join(', ');
}
function clearZoomStatus() {
  $('zoom-status').textContent='';
  $('zoom-status').classList.remove('warning');
}
function renderZoomList() {
  const panel=$('zoom-details'), list=$('zoom-list');
  panel.hidden=state.zoomPositions.length<2;
  if (panel.hidden) { list.replaceChildren(); return; }
  $('zoom-list-count').textContent=`${state.zoomPositions.length} residues`;
  const fragment=document.createDocumentFragment();
  for (const p of state.zoomPositions) {
    const button=document.createElement('button'); button.type='button';
    button.dataset.zoomPosition=p;
    button.setAttribute('aria-pressed',String(state.position===p));
    const name=document.createElement('strong'); name.textContent=`${state.data.model.sequence[p-1]}${p}`;
    const status=document.createElement('span');
    status.textContent=!state.model ? 'Structure unavailable' : !state.available.has(p) ? 'Not in structure' : !isSelected(p) ? 'Hidden by region' : '';
    button.append(name,status); fragment.appendChild(button);
  }
  list.replaceChildren(fragment);
}
function updateZoomListSelection() {
  $('zoom-list').querySelectorAll('button[data-zoom-position]').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.zoomPosition)===state.position)));
}
function clearZoomFocus() {
  state.zoomPositions=[]; state.zoomSet=new Set(); state.zoomHasVisible=false; state.position=null;
  $('clear-zoom').hidden=true; $('dim-zoom').disabled=true; $('zoom-residues').value='';
  $('details').innerHTML='<p class="empty">Click a residue or zoom to a single position to view its ClinVar records.</p>';
  clearZoomStatus(); renderZoomList(); redraw();
}
function zoomToPositions(input) {
  const status=$('zoom-status');
  let positions;
  try { positions=parseZoomPositions(input); }
  catch (error) { status.textContent=error.message; status.classList.add('warning'); return; }
  if (!state.model) {
    status.textContent='The structure is not available yet. Wait for it to load and try again.';
    status.classList.add('warning');
    return;
  }
  state.zoomPositions=positions; state.zoomSet=new Set(positions);
  $('dim-zoom').disabled=false; $('clear-zoom').hidden=false;
  if (positions.length===1) selectPosition(positions[0],false);
  else { state.position=null; $('details').innerHTML='<p class="empty">Choose a zoomed residue to view its details.</p>'; redraw(); }
  renderZoomList();
  const missing=positions.filter(p=>!state.available.has(p));
  const hidden=positions.filter(p=>state.available.has(p) && !isSelected(p));
  const visible=positions.filter(p=>state.available.has(p) && isSelected(p));
  if (visible.length) {
    const sel={chain:STRUCTURES[state.key].chain,resi:visible.map(structurePos)};
    if (visible.length===1) sel.expand=12;
    state.viewer.zoomTo(sel,700);
    state.viewer.render();
  }
  const notes=[];
  if (missing.length) notes.push(`Not in this structure: ${formatPositions(missing)}.`);
  if (hidden.length) notes.push(`Hidden by region selection: ${formatPositions(hidden)}.`);
  status.textContent=(visible.length ? `Zoomed to ${visible.length} requested residue${visible.length===1?'':'s'}.` : 'No requested residues are visible; the camera was not moved.') + (notes.length ? ` ${notes.join(' ')}` : '');
  status.classList.toggle('warning',notes.length>0);
}
function updateSelection() {
  clearZoomStatus(); drawSelection(); redraw(); showRangeStatus(); renderZoomList(); if (state.position) showDetails();
}
function applyRange(start, end) {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end > 1863 || start > end) {
    $('range-status').textContent = 'Enter a valid range: whole numbers from 1 to 1863, with the start no greater than the end.';
    $('range-status').classList.add('warning');
    drawSelection();
    return;
  }
  state.customRange = [start,end];
  $('range-start').value = start; $('range-end').value = end;
  updateSelection();
}
function redraw() {
  if (!state.model) return;
  const s = STRUCTURES[state.key], visible = visiblePositions(), resi = visible.map(structurePos);
  state.zoomHasVisible=visible.some(p=>state.zoomSet.has(p));
  if (state.selectedLabel) {state.viewer.removeLabel(state.selectedLabel);state.selectedLabel=null;}
  clearOverlapMarkers();
  state.viewer.setStyle({}, {});
  state.viewer.setClickable({chain:s.chain},false,()=>{});
  if (resi.length) {
    state.viewer.setStyle({chain:s.chain, resi}, {cartoon:{colorfunc:residueColor}});
    if ($('mode').value==='split' && state.split) {
      for (const [set,color] of Object.entries(SPLIT_COLORS)) {
        const assigned=visible.filter(p=>state.split.positions[p]===set && !dimZoomPosition(p)).map(structurePos);
        if (assigned.length) state.viewer.addStyle({chain:s.chain,resi:assigned,atom:'CA'},{sphere:{radius:0.8,color}});
      }
    }
    // A cartoon needs neighbouring residues; show an isolated residue as a sphere.
    if (resi.length === 1) state.viewer.addStyle({chain:s.chain, resi, atom:'CA'}, {sphere:{radius:1.1,colorfunc:residueColor}});
    state.viewer.setClickable({chain:s.chain, resi},true, atom=>{const pos=humanPos(atom);if(pos) selectPosition(pos,false);});
  }
  if (resi.length && ($('mode').value==='variants' || $('show-clinvar-markers').checked)) addOverlapMarkers(visible,$('show-clinvar-markers').checked);
  if (s.partner && $('partners').checked) state.viewer.setStyle({chain:s.partner},{cartoon:{color:'#b0b8c0'},stick:{radius:0.12,color:'#b0b8c0'}});
  if (state.position && visible.includes(state.position)) {
    const selection={chain:s.chain,resi:structurePos(state.position),atom:'CA'};
    state.viewer.addStyle(selection, {sphere:{radius:1.3,color:'#d414b3'}});
    const atom=state.model.selectedAtoms(selection)[0];
    if (atom) state.selectedLabel=state.viewer.addLabel(`${state.data.model.sequence[state.position-1]}${state.position}`, {position:{x:atom.x,y:atom.y,z:atom.z},fontColor:'white',backgroundColor:'#26232b',backgroundOpacity:0.95,borderColor:'#d414b3',borderThickness:2,fontSize:16,inFront:true});
  }
  state.viewer.render();
  legend();
  const summary=$('split-summary');
  summary.hidden=$('mode').value!=='split';
  if (!summary.hidden && state.split) {
    const counts={train:0,validation:0,test:0};
    for (const p of visible) if (state.split.positions[p]) counts[state.split.positions[p]]++;
    summary.textContent=`Proposal pending team approval · labelled reference positions visible: ${counts.train} train, ${counts.validation} validation, ${counts.test} test. Colors do not assign prediction targets. Classification filters do not change this overlay.`;
  }
  updateFilterSummary();
  drawTracks();
}
function safe(t) { const span=document.createElement('span');span.textContent=t || '';return span.innerHTML; }
function conservationPanel(position) {
  const row=state.conservation?.positions[position-1];
  if (!row) return `<p class="conservation-summary">Exploratory conservation: unavailable.</p>`;
  const identity=row.observed ? `${(100*row.score).toFixed(1)}% agreement (${row.matches}/${row.observed} match)` : 'unavailable';
  const coverage=`${row.observed}/${row.total} sequences observed`;
  const reason=row.ambiguous ? ` · ${row.gaps} gaps, ${row.ambiguous} ambiguous` : ` · ${row.gaps} gaps`;
  return `<p class="conservation-summary"><strong>Exploratory conservation:</strong> ${identity} · ${coverage}${reason}. Position-level evidence, not a variant classification.</p>`;
}
function validConservation(data, sequence) {
  if (!Array.isArray(data.positions) || data.positions.length !== sequence.length) return false;
  return data.positions.every((r,i)=>r.position===i+1 && r.reference===sequence[i] &&
    [r.matches,r.observed,r.total,r.gaps,r.ambiguous].every(Number.isInteger) &&
    r.total>0 && r.matches>=0 && r.matches<=r.observed && r.observed<=r.total &&
    r.gaps>=0 && r.ambiguous>=0 && r.observed+r.gaps+r.ambiguous===r.total &&
    (r.observed===0 ? r.score===null : typeof r.score==='number' && Math.abs(r.score-r.matches/r.observed)<1e-10));
}
async function loadConservation() {
  try {
    const response=await fetch('conservation.json', {cache:'no-cache'});
    if (!response.ok) return;
    const data=await response.json();
    if (validConservation(data,state.data.model.sequence)) state.conservation=data;
  } catch (_) { /* Other viewer features remain usable without conservation data. */ }
}
function showDetails() {
  const p = state.position;
  if (!p) return;
  const records = matchingRecords(p), all = state.byPos.get(p) || [], aa=state.data.model.sequence[p-1];
  let note = '';
  const split=state.split?.positions[p];
  if ($('mode').value==='split') note=`<p class="split-summary">Proposed labelled-reference assignment: <strong>${split ? SPLIT_LABELS[split] : 'none at this position'}</strong>. This does not assign other variants at the residue.</p>`;
  if (!state.available.has(p)) note+='<p class="warning">This residue is not represented in the selected structure. Switch to full-length AlphaFold to see it.</p>';
  else if (!isSelected(p)) note+='<p class="warning">This residue is outside the selected display regions. Change the selection to see it in the structure.</p>';
  if (state.key==='mouse' && state.available.has(p)) {
    const diff={1398:'A',1401:'K',1402:'Y',1413:'H',1421:'R',1423:'N'};
    note += `<p class="warning">Mouse homolog: construct residue ${p-1379}${diff[p] ? ` is ${diff[p]}, while human is ${aa}` : ' matches the human reference amino acid'}. Human variant records are shown for comparison, not as a mouse mutation structure.</p>`;
  }
  const list = records.map(row=>`<tr><td><strong>${safe(row.aa_ref)}${p}${safe(row.aa_alt)}</strong><small>${safe(row.hgvs_c)}<br>${safe(row.hgvs_p)}</small></td><td>${safe(row.germline_classification || 'Not classified')}<small>${safe(row.review_status || 'Review status unavailable')}</small></td><td><a target="_blank" rel="noopener" href="https://www.ncbi.nlm.nih.gov/clinvar/variation/${encodeURIComponent(row.variation_id)}/">${safe(row.variation_id)}</a></td></tr>`).join('');
  const confidence=state.data.model.plddt[p-1];
  $('details').innerHTML=`<div class="res-header"><h3>${safe(aa)}${p}</h3> <span class="small">Human reference residue</span><p class="small">${records.length} matching record${records.length===1?'':'s'} · ${all.length} total at this position</p></div>${note}<div class="records">${list ? `<table><thead><tr><th scope="col">Variant</th><th scope="col">Classification</th><th scope="col">ClinVar</th></tr></thead><tbody>${list}</tbody></table>` : '<p class="no-records">No records match the current filter.</p>'}</div>${conservationPanel(p)}<p class="conservation-summary"><strong>Human AlphaFold confidence:</strong> ${Number.isFinite(confidence) ? confidence.toFixed(1) + ' pLDDT' : 'unavailable'}. This is model confidence, not pathogenicity.</p>`;
}
function selectPosition(p, zoom=true) {
  if (!Number.isInteger(p) || p<1 || p>1863) return;
  state.position=p; redraw(); showDetails(); updateZoomListSelection();
  if (zoom && state.available.has(p) && isSelected(p)) {state.viewer.zoomTo({chain:STRUCTURES[state.key].chain,resi:structurePos(p),expand:12},700);state.viewer.render();}
}
async function sha256(text) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function loadStructure(key) {
  const ticket=++state.loadId, s=STRUCTURES[key];state.key=key;state.model=null;state.available.clear();
  if ($('mode').value==='split') $('split-summary').textContent='Checking visible split positions for this structure…';
  clearZoomStatus();
  $('viewer-status').textContent='Loading and verifying structure…';$('range-status').textContent='Checking coverage for selected structure…';$('range-status').classList.remove('warning');$('view-title').textContent=s.title.toUpperCase();$('structure-info').innerHTML=s.info;
  $('partners').disabled=!s.partner; $('mode').querySelector('option[value="confidence"]').textContent=key==='af'?'Model confidence':'Structure / partners';
  if(state.selectedLabel){state.viewer.removeLabel(state.selectedLabel);state.selectedLabel=null;}
  clearOverlapMarkers();state.viewer.removeAllModels();state.viewer.render();updateFilterSummary();if(state.position)showDetails();
  try {
    const response=await fetch(s.url);if(!response.ok)throw new Error(`Structure download failed (HTTP ${response.status}).`);
    const text=await response.text();if(await sha256(text)!==s.sha)throw new Error('The structure file differs from the verified version. Mapping has been disabled.');
    if(ticket!==state.loadId)return;
    state.model=state.viewer.addModel(text,s.format);
    const atoms=state.model.selectedAtoms({chain:s.chain,atom:'CA'});
    for(const atom of atoms){const p=humanPos(atom);if(p)state.available.add(p);}
    if(state.available.size!==s.last-s.first+1)throw new Error(`Expected ${s.last-s.first+1} mapped residues, found ${state.available.size}. Check chain numbering before use.`);
    redraw();showRangeStatus();focusRange();renderZoomList();$('viewer-status').textContent='';if(state.position)showDetails();
  } catch(e) {if(ticket!==state.loadId)return;state.viewer.removeAllModels();state.model=null;state.available.clear();state.viewer.render();$('viewer-status').textContent=`Unable to display this structure: ${e.message}`;$('range-status').textContent='Structure coverage unavailable.';if($('mode').value==='split')$('split-summary').textContent='Visible split positions unavailable because the structure could not be loaded.';renderZoomList();if(state.position)showDetails();}
}
async function init() {
  if(!window.$3Dmol){$('viewer-status').textContent='3D viewer library could not load. Check your internet connection and reload.';return;}
  try {
    const response=await fetch('variants.json');if(!response.ok)throw new Error('Prepared variants.json is missing. Follow viewer/README.md.');
    state.data=await response.json();
    await loadConservation();
    for(const row of state.data.variants){if(!state.byPos.has(row.aa_pos))state.byPos.set(row.aa_pos,[]);state.byPos.get(row.aa_pos).push(row);}
    try {
      const response=await fetch('split.json?v=8aa654a');if(!response.ok)throw new Error('Split data unavailable');
      const split=await response.json(), entries=Object.entries(split.positions || {});
      if (split.status!=='proposal' || split.source_commit!=='8aa654af391948154051040a62cce6255463a356' || entries.length!==497 || entries.some(([p,s])=>!Number.isInteger(Number(p)) || Number(p)<1 || Number(p)>1863 || !Object.hasOwn(SPLIT_COLORS,s))) throw new Error('Invalid split data');
      state.split=split;
    } catch(e) {
      const option=$('mode').querySelector('option[value="split"]'); option.disabled=true; option.textContent='Proposed data split unavailable';
    }
    state.viewer=$3Dmol.createViewer($('viewer'),{backgroundColor:'#f4f5f6',antialias:true,disableFog:true});
    if(!state.viewer)throw new Error('WebGL is unavailable in this browser.');
    $('structure').addEventListener('change',e=>loadStructure(e.target.value));
    $('mode').addEventListener('change',()=>{redraw();if(state.position)showDetails();});$('show-clinvar-markers').addEventListener('change',redraw);$('dim-zoom').addEventListener('change',redraw);$('full-coverage').addEventListener('change',redraw);document.querySelectorAll('input[name=classification]').forEach(input=>input.addEventListener('change',()=>{state.selectedCategories=new Set([...document.querySelectorAll('input[name=classification]:checked')].map(box=>box.value));redraw();if(state.position)showDetails();}));$('partners').addEventListener('change',()=>{redraw();showRangeStatus();});
    document.querySelectorAll('.evidence-row canvas').forEach(canvas=>canvas.addEventListener('click',inspectTrack));
    $('track-reset').addEventListener('click',()=>setTrackWindow(1,1863));
    $('clear-zoom').addEventListener('click',clearZoomFocus);
    $('zoom-list').addEventListener('click',event=>{const button=event.target.closest('button[data-zoom-position]');if(button)selectPosition(Number(button.dataset.zoomPosition));});
    $('zoom-form').addEventListener('submit',e=>{e.preventDefault();zoomToPositions($('zoom-residues').value);});
    $('zoom-residues').addEventListener('input',clearZoomStatus);
    $('reset').addEventListener('click',focusRange);
    $('range-form').addEventListener('submit',e=>{e.preventDefault();applyRange(Number($('range-start').value), Number($('range-end').value));});
    document.querySelectorAll('[data-zoom]').forEach(button=>button.addEventListener('click',()=>selectPosition(Number(button.dataset.zoom))));
    document.querySelectorAll('[data-region]').forEach(button=>button.addEventListener('click',()=>{
      const key=button.dataset.region;
      if(state.selectedRegions.has(key)) state.selectedRegions.delete(key); else state.selectedRegions.add(key);
      updateSelection();
    }));
    $('show-all').addEventListener('click',()=>{state.selectedRegions.clear();state.customRange=null;$('range-start').value=1;$('range-end').value=1863;updateSelection();});
    $('remove-custom').addEventListener('click',()=>{state.customRange=null;updateSelection();});
    const track = $('sequence-track'); let dragStart = null;
    const point = event => {
      const box=track.getBoundingClientRect(), ratio=Math.max(0,Math.min(1,(event.clientX-box.left)/box.width));
      return Math.min(1863, Math.floor(ratio*1863)+1);
    };
    track.addEventListener('pointerdown',event=>{ if(event.button!==0)return; event.preventDefault(); dragStart=point(event); track.setPointerCapture(event.pointerId); drawSelection([dragStart,dragStart]); });
    track.addEventListener('pointermove',event=>{if(dragStart!==null){const p=point(event);drawSelection([Math.min(dragStart,p),Math.max(dragStart,p)]);}});
    track.addEventListener('pointerup',event=>{if(dragStart===null)return;const p=point(event);applyRange(Math.min(dragStart,p),Math.max(dragStart,p));dragStart=null;});
    track.addEventListener('pointercancel',()=>{dragStart=null;drawSelection();});
    drawSelection();
    window.addEventListener('resize',()=>{state.viewer.resize();drawTracks();});
    await loadStructure('af');
  } catch(e){$('viewer-status').textContent=`Unable to start viewer: ${e.message}`;}
}
init();
