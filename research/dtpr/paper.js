(() => {
'use strict';
const D = window.DTPR_SITE;
if (!D) return;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nameOf=(x)=>x.name_en;
const methods=Object.fromEntries(D.metrics.methods.map(m=>[m.id,m]));
const shortNames={native6:'YOLO-World · 6 prompts',native:'YOLO-World',rrf_fp32:'DTPR',yoloe11l:'YOLOE-11L',pfrpn:'PF-RPN',mtp:'MTP-Rail',gdino:'Grounding DINO',gt_quality_only:'Source-GT quality',yolo11s_source1024_e24:'YOLO11s · source',yoloe26s:'YOLOE-26S · 6 prompts · common NMS',yoloe26s13:'YOLOE-26S · 13 prompts · common NMS',calibrated_max:'Source-calibrated max'};
const publicOrder=['native','rrf_fp32','yoloe11l','pfrpn','mtp'];
const selected=new Set(publicOrder);
let caseIndex=0,mode='focus',showGT=true,dataset='rod_val',diagram='framework';
const publicCases=D.publicCases;
const publicCase=()=>publicCases[caseIndex];
function percent(x){return Number.isFinite(x)?(100*x).toFixed(2):'—';}
function compactSetting(id){return id==='rrf_fp32'?'Source GT + offline teacher':id==='mtp'?'ROD-domain supervision':id==='pfrpn'?'Released weights · online':'Released pretrained weights';}
function box(b,color,dash='',label='',view=[0,0,640,640]){
  const scale=view[2]/640,sw=2.6*scale,font=14*scale;
  let s=`<rect x="${b[0]}" y="${b[1]}" width="${Math.max(0,b[2]-b[0])}" height="${Math.max(0,b[3]-b[1])}" fill="none" stroke="#111827" stroke-width="${sw+1.5*scale}" ${dash?`stroke-dasharray="${dash}"`:''}/><rect x="${b[0]}" y="${b[1]}" width="${Math.max(0,b[2]-b[0])}" height="${Math.max(0,b[3]-b[1])}" fill="none" stroke="${color}" stroke-width="${sw}" ${dash?`stroke-dasharray="${dash}"`:''}/>`;
  if(label){
    const width=label.length*font*.62+12*scale;
    const x=Math.max(view[0]+4*scale,Math.min(b[0]+3*scale,view[0]+view[2]-width-4*scale));
    const y=Math.max(view[1]+4*scale,Math.min(b[1]-font-9*scale,view[1]+view[3]-font-10*scale));
    s+=`<rect x="${x}" y="${y}" width="${width}" height="${font+9*scale}" rx="${2*scale}" fill="#111827e6"/><text x="${x+5*scale}" y="${y+font+1*scale}" fill="${color}" font-size="${font}" font-family="Arial,sans-serif" font-weight="600">${esc(label)}</text>`;
  }
  return s;
}
function publicSvg(c,id,viewMode=mode,gt=showGT){
  const m=c.methods[id],v=[0,0,c.width,c.height];let overlays='';
  if(viewMode==='all') for(const p of m.predictions) overlays+=box(p.box,'#56B4E9','',`#${p.rank}`,v);
  if(viewMode==='focus'){
    const p=m.hit?{box:m.matchedBox,rank:m.matchedRank}:m.predictions.find(p=>p.rank===m.bestRank);
    if(p) overlays+=box(p.box,m.hit?'#56B4E9':'#E69F00',m.hit?'':'6 5',m.hit?`#${p.rank} | IoU ${m.matchedIoU.toFixed(2)}`:`best #${p.rank} | ${m.bestIoU.toFixed(2)}`,v);
  }
  if(gt) {
    if(viewMode==='all') c.gt.forEach((b,i)=>{overlays+=box(b,'#45b37c','8 5',i===c.target?'GT':'',v);});
    else overlays+=box(c.gt[c.target],'#45b37c','8 5','GT',v);
  }
  const w=c.width, h=c.height;
  const grid=[.25,.5,.75].map(f=>`<path d="M ${w*f} 0 v ${h} M 0 ${h*f} h ${w}" stroke="#b8c3ce" stroke-width="1.5" fill="none"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${c.width} ${c.height}" role="img" aria-label="${esc(c.id+' '+shortNames[id]+' detection boxes on an image-coordinate grid')}"><rect width="${w}" height="${h}" fill="#f4f6f8"/>${grid}${overlays}</svg>`;
}
function renderCaseTabs(){
  $('#case-tabs').innerHTML=publicCases.map((c,i)=>`<button class="case-tab ${c.failure?'failure':''} ${i===caseIndex?'active':''}" role="tab" aria-selected="${i===caseIndex}" data-case="${i}"><span class="case-id" aria-hidden="true">${esc(c.id)}</span><span><strong>${esc(nameOf(c))}</strong><small>${c.id} · ${c.failure?'Failure analysis':'Retained example'}</small></span></button>`).join('');
  $('#case-tabs').querySelectorAll('button').forEach(b=>{
    b.onclick=()=>{caseIndex=Number(b.dataset.case);renderPublic();};
    b.onkeydown=e=>{if(['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(e.key)){e.preventDefault();caseIndex=(caseIndex+(e.key==='ArrowRight'||e.key==='ArrowDown'?1:-1)+publicCases.length)%publicCases.length;renderPublic();$(`[data-case="${caseIndex}"]`).focus();}};
  });
}
function renderPicks(){
  $('#method-picks').innerHTML=publicOrder.map(id=>`<label class="method-pick"><input type="checkbox" value="${id}" ${selected.has(id)?'checked':''}>${shortNames[id]}</label>`).join('');
  $('#method-picks').querySelectorAll('input').forEach(i=>i.onchange=()=>{
    if(i.checked) selected.add(i.value);
    else if(selected.size>1)selected.delete(i.value);
    else {i.checked=true;toast('Keep at least one method selected.');}
    renderGrid();
  });
}
function meta(m){return m.hit?`<strong class="hit">Retained</strong><span class="rank-meta">#${m.matchedRank} · IoU ${m.matchedIoU.toFixed(3)}</span>`:`<strong class="miss">Missed</strong><span class="rank-meta">Best IoU ${m.bestIoU.toFixed(3)}</span>`;}
function renderGrid(){
  const c=publicCase();
  $('#prediction-grid').innerHTML=publicOrder.filter(id=>selected.has(id)).map(id=>`<article class="prediction-card ${id==='rrf_fp32'?'ours':''}"><div class="card-heading"><strong>${shortNames[id]}</strong>${id==='rrf_fp32'?`<span class="method-tag">Proposed</span>`:''}</div><div class="svg-wrap" role="button" tabindex="0" data-open="${id}" aria-label="${esc('Enlarge '+shortNames[id])}">${publicSvg(c,id)}<span class="zoom-button" aria-hidden="true">+</span></div><div class="result-meta">${meta(c.methods[id])}</div><p class="card-setting">${compactSetting(id)}</p></article>`).join('');
  $('#prediction-grid').querySelectorAll('[data-open]').forEach(e=>{e.onclick=()=>openPublic(e.dataset.open);e.onkeydown=k=>{if(k.key==='Enter'||k.key===' '){k.preventDefault();openPublic(e.dataset.open);}};});
}
function renderPublic(){
  const c=publicCase();renderCaseTabs();
  $('#case-category').textContent='ROD / '+c.id+' · '+(c.failure?'Failure analysis':'Saved predictions');
  $('#case-title').textContent=nameOf(c);
  $('#case-note').textContent=c.note_en;renderPicks();renderGrid();
}
function openDialog(title,subtitle,svg,note){$('#dialog-title').textContent=title;$('#dialog-subtitle').textContent=subtitle;$('#dialog-image').innerHTML=svg;$('#dialog-note').textContent=note;$('#image-dialog').showModal();}
function openPublic(id){const c=publicCase(),m=c.methods[id];openDialog(shortNames[id]+' / '+nameOf(c),'ROD · '+c.id+' · K = 25',publicSvg(c,id),m.hit?`Retained at K = 25 · rank ${m.matchedRank} · IoU ${m.matchedIoU.toFixed(3)}`:`Missed at K = 25 · Best overlap within budget ${m.bestIoU.toFixed(3)}`);}
function highlightColumns(table, direction) {
  const rows = [...table.tBodies[0].rows];
  if (!rows.length) return;
  for (let index = 1; index < rows[0].cells.length; index++) {
    const cells = rows.map(row => row.cells[index]);
    const values = cells.map(c => Number(c.textContent));
    const best = direction === 'min' ? Math.min(...values) : Math.max(...values);
    cells.forEach((cell, i) => {
      if (values[i] === best) {
        const strong = document.createElement('strong');
        strong.textContent = cell.textContent;
        cell.replaceChildren(strong);
      }
    });
  }
}
function renderResults(){
  $('#dataset-tabs').innerHTML=D.metrics.datasets.map(d=>`<button class="dataset-tab ${d.id===dataset?'active':''}" data-dataset="${d.id}" role="tab" aria-selected="${d.id===dataset}"><strong>${d.id==='syn_test'?'SynRailObs':d.id==='rod_val'?'ROD':'T1800 · TEST'}</strong><small>${d.role_en}</small></button>`).join('');
  wireTabs('#dataset-tabs','dataset',id=>{dataset=id;renderResults();});
  const d=D.metrics.datasets.find(d=>d.id===dataset);
  $('#dataset-title').textContent=nameOf(d);
  $('#dataset-count').textContent=`${d.images.toLocaleString()} images · ${d.targets.toLocaleString()} reported targets · percent`;
  $('#dataset-note').textContent=d.annotation_scope_en+' '+(D.metrics.extension_note_en||'');
  const scopeFor = id => methods[id].supervision_group === 'released_pretrained' ? 'released' : id === 'mtp' ? 'reference' : 'source';
  const datasetRows = D.metrics.main_table.rows.filter(r => r.dataset === dataset);
  function scoreCell(row, key, isCount = false) {
    const group = scopeFor(row.method);
    const comparable = datasetRows.filter(r => scopeFor(r.method) === group);
    const value = r => isCount ? r[key] : Number(percent(r[key]));
    const best = group !== 'reference' && value(row) === Math.max(...comparable.map(value));
    const label = isCount ? row[key] + ' / ' + row.targets : percent(row[key]);
    return best ? '<td><strong>' + label + '</strong></td>' : '<td>' + label + '</td>';
  }
  let rows='';
  for(const g of D.metrics.supervision_groups){
    rows+=`<tr class="group-row"><td colspan="6">${esc(nameOf(g))}</td></tr>`;
    for(const id of g.methods){
      const r=D.metrics.main_table.rows.find(r=>r.dataset===dataset&&r.method===id);if(!r)continue;
      rows+=`<tr class="results-row ${id==='rrf_fp32'?'ours':''}"><td>${esc(nameOf(methods[id]))}</td>${scoreCell(r, 'AP50')}${scoreCell(r, 'AP50_95')}${scoreCell(r, 'R50_at25')}${scoreCell(r, 'R75_at25')}${scoreCell(r, 'TP50_at25', true)}</tr>`;
    }
  }
  $('#results-body').innerHTML=rows;
  const labels={native:'Native semantics',native_gt_rrf:'Semantics + source quality',rrf_fp32:'Semantics + source + teacher'};
  $('#ablation-table').innerHTML=`<div class="table-scroll"><table><thead><tr><th>Ranking configuration</th><th>SynRailObs</th><th>ROD</th><th>T1800 TEST</th></tr></thead><tbody>${['native','native_gt_rrf','rrf_fp32'].map(id=>`<tr class="${id==='rrf_fp32'?'results-row ours':''}"><td>${labels[id]}</td>${D.metrics.datasets.map(d=>{const r=D.metrics.ablation.rows.find(r=>r.dataset===d.id&&r.method===id);return `<td>${percent(r.R50_at25)}</td>`;}).join('')}</tr>`).join('')}</tbody></table></div><p class="muted" style="margin-top:12px">R50@25 (%). Bold values mark column maxima.</p>`;
  highlightColumns($('#ablation-table table'), 'max');
}
const diagrams = {
  framework: {
    image: 'paper-assets/paper-figures/framework.webp?v=770eebdf6724',
    fullSize: 'downloads/DTPR-framework.pdf?v=770eebdf6724',
    alt: 'DTPR training and inference, with SynRailObs and T1800 image panels showing candidate boxes and the retained obstacle box.',
    caption: 'Figure 1. Offline supervision and online ranking in DTPR. In the T1800 example, box 8288 ranks fifth and has an IoU of 0.959 with the reference annotation.'
  },
  'quality-head': {
    alt: 'Quality head from the region-context descriptor and box scalars to a sigmoid estimate.',
    caption: 'Each head learns a separate overlap target and uses 242,305 parameters. Both read the same frozen region–context descriptor.'
  }
};
function renderDiagram(){
  const path = diagrams[diagram].image || 'paper-assets/paper-figures/' + diagram + '.webp';
  $('#method-diagram').src = path;
  $('#method-diagram').alt = diagrams[diagram].alt;
  $('#diagram-link').href = diagrams[diagram].fullSize || path;
  $('#diagram-caption').textContent = diagrams[diagram].caption;
}
function renderCost(){
  const rows=[...D.metrics.independent_cost.rows].sort((a,b)=>a.mean_ms-b.mean_ms);
  const unmeasured=D.metrics.independent_cost.unmeasured_main_table_methods||[];
  const missing=unmeasured.length?' Independent timing is unavailable for '+unmeasured.map(id=>shortNames[id]||id).join(', ')+'.':'';
  $('#cost-chart').innerHTML=`<div class="table-scroll"><table><caption class="sr-only">Detection latency and peak allocated memory on a common workload</caption><thead><tr><th>Method</th><th>Mean (ms)</th><th>P95 (ms)</th><th>Memory (MiB)</th></tr></thead><tbody>${rows.map(r=>`<tr class="${r.method==='rrf_fp32'?'ours':''}"><td>${esc(shortNames[r.method]||r.method)}</td><td>${r.mean_ms.toFixed(2)}</td><td>${r.p95_ms.toFixed(2)}</td><td>${r.allocated_peak_mib.toFixed(2)}</td></tr>`).join('')}</tbody></table></div><p class="cost-chart-foot">All methods use the same timing workload. Accuracy values are reported separately; latency differences do not establish acceleration at matched accuracy.${esc(missing)}</p>`;
  highlightColumns($('#cost-chart table'), 'min');
}
function wireTabs(selector,key,activate){
  const buttons=[...$(selector).querySelectorAll('button')];
  buttons.forEach((b,i)=>{
    b.tabIndex=b.getAttribute('aria-selected')==='true'?0:-1;
    const choose=j=>{const value=buttons[j].dataset[key];activate(value);$(selector).querySelector(`[data-${key}="${value}"]`).focus({preventScroll:true});};
    b.onclick=()=>choose(i);
    b.onkeydown=e=>{let j=i;if(e.key==='ArrowRight'||e.key==='ArrowDown')j=(i+1)%buttons.length;else if(e.key==='ArrowLeft'||e.key==='ArrowUp')j=(i+buttons.length-1)%buttons.length;else if(e.key==='Home')j=0;else if(e.key==='End')j=buttons.length-1;else return;e.preventDefault();choose(j);};
  });
}
function toast(message){const e=$('#toast');e.textContent=message;e.hidden=false;setTimeout(()=>e.hidden=true,3500);}
$('#case-prev').onclick=()=>{caseIndex=(caseIndex-1+publicCases.length)%publicCases.length;renderPublic();};
$('#case-next').onclick=()=>{caseIndex=(caseIndex+1)%publicCases.length;renderPublic();};
$('#view-modes').querySelectorAll('button').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;$('#view-modes').querySelectorAll('button').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b));});renderGrid();});
$('#show-gt').onchange=e=>{showGT=e.target.checked;renderGrid();};
$('#diagram-tabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{diagram=b.dataset.diagram;$('#diagram-tabs').querySelectorAll('button').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b));});renderDiagram();});
$('#dialog-close').onclick=()=>$('#image-dialog').close();
$('#image-dialog').onclick=e=>{if(e.target===$('#image-dialog'))$('#image-dialog').close();};
renderPublic();renderResults();renderDiagram();renderCost();
})();
