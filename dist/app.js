'use strict';
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let stage='initial',assessment=null,rx=null,snapshot=null,validation=null,isDemo=false;
const stageNames={initial:'初始處方（無 PET）',follow:'治療中調整',pet:'PET 後最佳化'};
const option=(v,label,selected)=>`<option value="${esc(v)}" ${String(v)===String(selected)?'selected':''}>${esc(label)}</option>`;
function data(){const d={stage};document.querySelectorAll('.inputs input,.inputs select').forEach(el=>{if(el.id)d[el.id]=el.type==='checkbox'?el.checked:el.value;});d.symptoms=[...document.querySelectorAll('[data-symptom]:checked')].map(el=>el.dataset.symptom);d.symptom=d.symptoms.length?(d.symptoms.some(x=>x!=='none')?'yes':'none'):'';if(!d.symptoms.some(x=>x!=='none')){d.symptomSeverity='';d.symptomAttribution='';}if(stage==='initial')d.infection=false;return d;}
function callouts(items,kind='warning'){return items.map(x=>`<div class="callout ${kind}">${esc(x)}</div>`).join('');}
function invalidate(){assessment=null;rx=null;snapshot=null;validation=null;$('prescriptionPanel').hidden=true;$('resultStatus').textContent='待重新評估';$('assessment').innerHTML='<div class="empty"><h3>資料已更新</h3><p>按「評估方式與產生草案」以更新建議。</p></div>'; $('reviewed').checked=false;}
function timing(){const start=$('start').value;if(!start){$('petTiming').textContent='初始處方不要求 PET；首次 PET 建議於開始 PD 後 6–12 週安排。';return;}const date=new Date(start+'T00:00:00+08:00');const display=days=>new Date(date.getTime()+days*86400000).toLocaleDateString('zh-TW',{timeZone:'Asia/Taipei'});$('petTiming').textContent=`首次 PET 建議安排：${display(42)}–${display(84)}（開始 PD 後 6–12 週）；依臨床需要調整。`;}
function symptomControls(){const present=[...document.querySelectorAll('[data-symptom]:checked')].some(el=>el.dataset.symptom!=='none');$('symptomDetails').hidden=!present;}
function setStage(value){stage=value;document.querySelectorAll('[data-stage]').forEach(el=>el.setAttribute('aria-selected',el.dataset.stage===stage));document.querySelectorAll('.follow-panel').forEach(el=>el.hidden=stage==='initial');document.querySelectorAll('.pet-panel').forEach(el=>el.hidden=stage!=='pet');invalidate();if(stage==='pet')renderPet();}
function renderPet(){const p=PD.pet(data());$('petResults').innerHTML=p.ratio!==null?`<div class="metrics"><div class="metric">運輸型態<b>${esc(p.label)}</b></div><div class="metric">D/P Cr<b>${p.ratio.toFixed(3)}</b></div><div class="metric">淨超濾<b>${p.uf===null?'—':p.uf+' mL'}</b></div></div>${p.glucose!==null?`<p>D/D₀ glucose：${p.glucose.toFixed(3)}</p>`:''}${p.dip!==null?`<p>1 小時 sodium dip：${p.dip.toFixed(1)} mmol/L</p>`:''}${p.lowUf?callouts(['標準 2 L PET 超濾低於 '+p.threshold+' mL，需再評估。']):''}`:'<p class="hint">輸入 D/P Cr 或原始 Cr 數值後計算。</p>';}
function evaluate(){
  for(const el of document.querySelectorAll('.inputs input[type=number]')){if(el.closest('[hidden]')||!el.value)continue;if(!el.checkValidity()){el.reportValidity();return;}}
  snapshot=data();assessment=PD.assess(snapshot);rx=null;validation=null;$('prescriptionPanel').hidden=true;
  const a=assessment;
  if(a.missing.length||a.blocks.length){$('resultStatus').textContent=a.blocks.length?'需先處理':'資料不足';$('assessment').innerHTML=callouts(a.blocks,'danger')+(a.missing.length?`<h3>請補齊以下資料</h3><ul>${a.missing.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'');return;}
  $('resultStatus').textContent='已產生建議';
  $('assessment').innerHTML=(isDemo?'<div class="demo-banner">示範個案，非真實病人</div>':'')+`<div class="recommendation">優先考慮 ${a.mode}</div><p>${a.alternate?`可接受替代方式：${a.alternate}，需依留置與生活需求調整。`:'目前另一方式的執行條件不足，需先建立支持。'}</p><h3>判定理由</h3><ul>${a.reasons.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`+(a.pet?`<div class="callout">PET：${esc(a.pet.label)}；D/P Cr ${a.pet.ratio.toFixed(3)}；淨超濾 ${a.pet.uf} mL</div>`:'')+`<div class="metrics"><div class="metric">BSA<b>${a.bsa.toFixed(2)} m²</b></div><div class="metric">每日尿量<b>${snapshot.urine} mL</b></div><div class="metric">${stage==='initial'?'初始腎功能':'總 weekly Kt/V'}<b>${stage==='initial'?(a.kidney.mean!==null?a.kidney.mean.toFixed(2)+' mL/min':a.kidney.egfr!==null?'eGFR '+a.kidney.egfr:a.kidney.ccr!==null?'CCr '+a.kidney.ccr:a.kidney.kru!==null?'Kru '+a.kidney.kru:'Cr '+a.kidney.cr):(a.ktv===null?'未完整提供':a.ktv.toFixed(2))}</b></div></div>`+callouts(a.warnings)+`<h3>治療指導</h3><ul>${(a.adjustments.length?a.adjustments:['依目標體重、每日超濾、症狀與生化變化追蹤；維持病人可執行的最低有效治療負擔。']).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;
  rx=PD.initialRx(snapshot,a);$('prescriptionPanel').hidden=false;$('reviewed').checked=false;renderRx();refreshRx();
}
function input(label,key,value,min,max,step=1){return `<label>${label}<input data-rx="${key}" type="number" min="${min}" max="${max}" step="${step}" value="${value??''}"></label>`;}
function select(label,key,value,opts){return `<label>${label}<select data-rx="${key}">${opts.map(x=>option(x[0],x[1],value)).join('')}</select></label>`;}
// Keep a long-dwell row (icodextrin/Nutrineal) and its dwell; split the remaining time over glucose exchanges.
function resizeRows(n){const longRows=rx.rows.filter(r=>r.kind!=='glucose').slice(0,Math.max(0,n-1)),glucose=rx.rows.filter(r=>r.kind==='glucose');const template=glucose[0]||{volume:Number(snapshot.fill),kind:'glucose',concentration:snapshot.volume==='overload'?2.5:1.5,lowCa:snapshot.calcium==='low'};const total=snapshot.dose==='incremental'?Math.min(24,rx.rows.reduce((t,r)=>t+r.dwell,0)):24;const kept=glucose.slice(0,n-longRows.length);while(kept.length<n-longRows.length)kept.push({...template});const longDwell=longRows.reduce((t,r)=>t+r.dwell,0);const each=kept.length?Math.max(0.5,(total-longDwell)/kept.length):0;kept.forEach(r=>r.dwell=each);rx.rows=[...kept,...longRows];}
function renderRx(){
  const modeChooser=select('處方模式（可比較替代方案）','mode',rx.mode,[['CAPD','CAPD'],['APD','APD']]);
  let html=`<p class="hint">${snapshot.dose==='incremental'?'增量式':'一般'}草案模板；不是療效保證。用液濃度為容量導向的起點，須以實測超濾調整。修改下方處方會即時更新總量與醫令。</p><div class="grid">${modeChooser}</div>`;
  if(rx.mode==='CAPD'){
    html+=`<div class="grid">${input('交換次數','count',rx.rows.length,1,6)}</div>`;
    rx.rows.forEach((row,i)=>{const product=PD.chooseProduct(CATALOG,'CAPD',row);const products=CATALOG.filter(x=>x.mode==='CAPD'&&x.bag>=row.volume);html+=`<div class="rx-row"><div class="rx-row-title">第 ${i+1} 次交換</div><div class="grid"><label>透析液<select data-row="${i}" data-field="product">${product?'':option('','（無符合此灌注量的品項）','')}${products.map(p=>option(p.code,p.name+(p.lowCa?'（Low Ca）':''),product?.code)).join('')}</select></label><label>灌注量（mL）<input data-row="${i}" data-field="volume" type="number" min="500" max="${snapshot.fill}" step="100" value="${row.volume}"></label><label>留置時間（小時）<input data-row="${i}" data-field="dwell" type="number" min="0.5" max="16" step="0.1" value="${Number(row.dwell.toFixed(2))}"></label></div></div>`;});
  }else{
    html+=`<div class="grid">${input('夜間治療時間（小時）','hours',rx.hours,4,snapshot.sleep,0.5)}${input('每循環灌注量（mL）','fill',rx.fill,500,snapshot.fill,100)}${input('夜間循環次數','cycles',rx.cycles,1,12)}${select('夜間葡萄糖濃度','nightConcentration',rx.nightConcentration,[[1.5,'1.5%'],[2.5,'2.5%']])}${input('每循環灌入＋引流（分鐘）*','fillDrain',rx.fillDrain,1,90)}${input('初始引流時間（分鐘）*','initialDrain',rx.initialDrain,0,90)}${input('最後灌注時間（分鐘）*','lastFillTime',rx.lastFillTime,0,90)}${input('管路預充／額外準備量（mL）*','prime',rx.prime,0,2000,50)}${select('最後灌注／日間留置','lastKind',rx.lastKind,[['dry','日間乾腹'],['glucose','葡萄糖液'],['ico','Icodextrin 7.5%']])}${input('最後灌注量（mL）','lastVolume',rx.lastVolume,0,snapshot.fill,100)}${select('最後灌注葡萄糖濃度','lastConcentration',rx.lastConcentration,[[1.5,'1.5%'],[2.5,'2.5%']])}</div><p class="hint">時間欄位需依實際機器紀錄／院內設定輸入。循環數為規劃值；Claria 的實際顯示、四捨五入與特殊模式仍需核對。第一版提供常規完整引流循環；tidal 與額外日間手動交換需另行人工設計。</p>`;
  }
  $('prescription').innerHTML=html;
}
function refreshRx(){
  if(!rx)return;validation=PD.validateRx(rx,snapshot,assessment,CATALOG);const v=validation;$('reviewed').checked=false;
  $('rxWarnings').innerHTML=callouts(v.errors,'danger')+callouts(v.warnings);
  let dwell='',machine='';
  if(rx.mode==='CAPD')dwell=`<div class="timeline">${rx.rows.map((r,i)=>`<span style="flex:${r.dwell}">${i+1}</span>`).join('')}${v.dwell<24?`<span class="dry" style="flex:${24-v.dwell}">乾腹</span>`:''}</div><p class="hint">總留置 ${v.dwell.toFixed(1)} 小時／日；${v.dwell<24?`乾腹 ${(24-v.dwell).toFixed(1)} 小時。`:'涵蓋 24 小時。'}交換操作時間請在實際排程內核對。</p>`;
  else {const net=rx.hours*60-rx.cycles*rx.fillDrain-rx.initialDrain-rx.lastFillTime;machine=`<div class="callout">Claria 核對摘要：夜間循環灌入 ${rx.fill*rx.cycles} mL；最後灌注 ${rx.lastKind==='dry'?0:rx.lastVolume} mL；治療灌入總量 ${v.total} mL（不含預充）。${Number.isFinite(net)?`估算每循環留置 ${Math.round(net/rx.cycles)} 分鐘。`:''}日間${rx.lastKind==='dry'?'乾腹':'留置'} ${24-rx.hours} 小時。</div>`;}
  $('totals').innerHTML=`<div class="metric">每日灌入量<b>${(v.total/1000).toFixed(1)} L</b></div><div class="metric">灌入葡萄糖<b>${v.glucose.toFixed(0)} g</b></div><div class="metric">袋數合計<b>${v.bags.reduce((n,x)=>n+x.count,0)} 袋</b></div>`;
  $('bags').innerHTML=v.bags.map(x=>`<tr><td>${esc(x.product.name)}<small>${esc(x.product.code)}${x.product.lowCa?' · Ca 2.5 mEq/L':''}</small></td><td>${x.count}</td><td>${(x.used/1000).toFixed(1)} / ${(x.count*x.product.bag/1000).toFixed(1)} L</td></tr>`).join('');
  $('followup').innerHTML=dwell+machine+`<h3>追蹤與加量條件</h3><ul><li>每日記錄體重、血壓、尿量、PD 淨超濾與完成治療量。</li><li>處方變更後由團隊安排早期容量與生化追蹤；症狀或異常檢驗提前處理。</li><li>穩定後評估 24 小時尿液／透析液收集，確認實測清除。</li><li>殘餘清除下降、持續水腫、尿毒症症狀或生化控制不佳時，重新評估加量／方式調整。</li>${stage==='initial'?'<li>首次 PET 安排於開始 PD 後 6–12 週。</li>':''}</ul><p class="hint">灌入葡萄糖克數不等於吸收量或攝取熱量。Low Ca 不自動套用到 icodextrin／Nutrineal，該品項鈣濃度另核對。</p>`;
  const g=PD.goals(snapshot,assessment,rx,v.total);
  $('goalResults').innerHTML='<h3>處方量與達標檢核</h3><div class="table-wrap"><table><thead><tr><th>項目</th><th>目前結果</th><th>依據／下一步</th></tr></thead><tbody>'+g.checks.map(x=>`<tr><td>${esc(x.name)}</td><td>${esc(x.status)}</td><td>${esc(x.detail)}</td></tr>`).join('')+'</tbody></table></div>'+callouts(g.errors,'danger')+(g.ufGoal===null&&g.missing.length?callouts(['脫水估計需補齊：'+g.missing.join('、')]):'')+callouts(g.notes)+'<p class="hint">初始處方及新草案尚未實測，不能標示整體達標。以上實測值屬目前治療，處方改變後需再次測量。</p>';
  $('exportStatus').textContent='';
}
function report(){
  if(!rx||!validation)return null;
  if(validation.errors.length){$('exportStatus').textContent='處方尚有待補／不一致欄位，請先完成上方紅色提示。';return null;}
  const goalCheck=PD.goals(snapshot,assessment,rx,validation.total);if(goalCheck.errors.length){$('exportStatus').textContent='治療目標有不一致欄位，請先核對上方提示。';return null;}
  if(!$('reviewed').checked){$('exportStatus').textContent='請完成醫師核對勾選後再輸出。';return null;}
  const d=snapshot,a=assessment,v=validation,date=new Date().toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false});
  let lines=['腹膜透析方式評估與處方草案',`日期：${date}（台灣時間）`,isDemo?'【示範個案，非真實病人】':`個案代號：${d.patient||'未填'}`,`階段：${stageNames[stage]}`,`年齡 ${d.age} 歲；身高 ${d.height} cm；體重 ${d.weight} kg；目標體重 ${d.target||'未提供'} kg`, `尿量 ${d.urine} mL/day；容量 ${$('volume').selectedOptions[0].text}；K ${d.potassium}；HCO3 ${d.bicarb}`,`血壓 ${d.bp||'未提供'}；BUN ${d.bun||'未提供'}；Albumin ${d.albumin||'未提供'}；Ca ${d.ca||'未提供'}；P ${d.phos||'未提供'}`,`血清 Cr ${d.serumCr||'未提供'} mg/dL；eGFR ${d.egfr===''?'未提供':d.egfr} mL/min/1.73 m²；CCr ${d.ccr===''?'未提供':d.ccr} mL/min；Kru ${d.kru===''?'未提供':d.kru} mL/min`, `平均腎臟清除率：${a.kidney.mean===null?'未取得可靠完整資料':a.kidney.mean.toFixed(2)+' mL/min'}；收集品質：${d.collection}；腎功能狀態：${d.renalStability}`, stage==='initial'?'初始處方：尚無腹膜／總 Kt/V，未假定或預測此數值。':`實測總 weekly Kt/V：${a.ktv===null?'未完整提供':a.ktv.toFixed(2)}`,`症狀：${PD.symptoms(d).labels.join('、')}；嚴重度：${({mild:'輕度',moderate:'中度',severe:'重度'}[d.symptomSeverity]||'不適用')}；臨床歸因：${({likely:'可能與尿毒症相關',uncertain:'尚未確定',other:'主要為其他原因'}[d.symptomAttribution]||'不適用')}`,`優先模式：${a.mode}；草案選用：${rx.mode}`,`理由：${a.reasons.join('；')}`,a.pet?`PET ${d.petDate}；${d.petConcentration}%；D/P Cr ${a.pet.ratio.toFixed(3)}；${a.pet.label}；淨 UF ${a.pet.uf} mL`:'尚無 PET，未假定運輸型態。','', '處方：'];
  if(rx.mode==='CAPD')rx.rows.forEach((r,i)=>{const p=PD.chooseProduct(CATALOG,'CAPD',r);lines.push(`第${i+1}次：${p?.name||r.kind}；灌注 ${r.volume} mL；留置 ${r.dwell.toFixed(1)} h`);});
  else {lines.push(`Baxter HomeChoice Claria：夜間 ${rx.hours} h；${rx.cycles} 循環；每循環 ${rx.fill} mL；夜間 dextrose ${rx.nightConcentration}%`,`每循環灌入＋引流 ${rx.fillDrain} min；初始引流 ${rx.initialDrain} min；最後灌注 ${rx.lastFillTime} min`,`估算每循環留置 ${Math.round((rx.hours*60-rx.cycles*rx.fillDrain-rx.initialDrain-rx.lastFillTime)/rx.cycles)} min`,`最後灌注：${rx.lastKind==='dry'?'乾腹':rx.lastKind==='ico'?'icodextrin 7.5%':`dextrose ${rx.lastConcentration}%`}；${rx.lastKind==='dry'?0:rx.lastVolume} mL；日間 ${24-rx.hours} h`,`夜間循環灌入 ${rx.fill*rx.cycles} mL；含最後灌注之治療灌入總量 ${v.total} mL；預充／額外準備 ${rx.prime} mL`);}
  lines.push(`葡萄糖液鈣配方：${d.calcium==='low'?'Low Ca 2.5 mEq/L':'一般配方，實際鈣濃度另核對'}`,'','用液與醫令：',...v.bags.map(x=>`${x.product.code}｜${x.product.name}｜${x.count} 袋/day`),'',`每日灌入 ${v.total} mL；灌入葡萄糖 ${v.glucose.toFixed(0)} g（非吸收量）`,...a.adjustments,...a.warnings,...v.warnings,'','追蹤：每日體重、血壓、尿量、淨超濾及完成量；處方調整後容量／生化複評；穩定後實測清除。',stage==='initial'?'首次 PET：開始 PD 後 6–12 週。':'依臨床需要再評估 PET。',`醫師補充：${$('note').value||'無'}`,'已勾選醫師核對；本草案需依實際療效調整。');
  const g=PD.goals(d,a,rx,v.total);lines.push('','治療目標與達標追蹤：',...g.checks.map(x=>x.name+'：'+x.status+'；'+x.detail),g.calculated===null?'水分收支估計未完整提供。':'水分收支估計 '+Math.round(g.calculated)+' mL/day；攝取 '+d.intake+'、尿量 '+d.urine+'、腎外淨流失 '+d.otherLoss+' mL/day；多餘水分 '+d.excessFluid+' kg／'+(Number(d.excessFluid)>0?d.correctionDays:'不需矯正')+' 天',...g.errors,...g.notes,'新草案需治療後實測確認，未宣稱整體達標。');
  return lines.join('\n');
}
document.querySelectorAll('[data-stage]').forEach(el=>el.addEventListener('click',()=>setStage(el.dataset.stage)));
document.querySelector('.inputs').addEventListener('input',e=>{if(e.target.id!=='fluidGoalSafe')$('fluidGoalSafe').checked=false;if(e.target.dataset.symptom){if(e.target.checked){if(e.target.dataset.symptom==='none')document.querySelectorAll('[data-symptom]').forEach(el=>{if(el!==e.target)el.checked=false;});else $('sym-none').checked=false;}symptomControls();}if(e.target.id==='start')timing();if(e.target.id!=='calculatePet'&&assessment)invalidate();if(stage==='pet'&&['dp','petIn','petOut','petConcentration','petClass','g0','g4','na0','na1'].includes(e.target.id))renderPet();});
$('calculatePet').addEventListener('click',()=>{const d=Number($('dCr').value),p=Number($('pCr').value);if(!$('dCr').value||!$('pCr').value||p<=0){$('petResults').textContent='請填入兩個 Cr 原始值，血液 Cr 必須大於 0。';return;}$('dp').value=(d/p).toFixed(3);invalidate();renderPet();});
$('evaluate').addEventListener('click',evaluate);
$('prescription').addEventListener('change',e=>{const el=e.target;if(!rx)return;
  if(el.dataset.rx){const key=el.dataset.rx;if(key==='mode'){if(snapshot[key==='mode'&&el.value==='APD'?'apdReady':'capdReady']!=='yes'){el.value=rx.mode;$('exportStatus').textContent='該方式目前不具備執行條件。';return;}if(el.value==='APD'&&!snapshot.sleep){el.value=rx.mode;$('exportStatus').textContent='請先補齊可用夜間時間，重新評估。';return;}rx=PD.initialRx(snapshot,{...assessment,mode:el.value});renderRx();}else if(key==='count'){const n=Number(el.value);if(!Number.isInteger(n)||n<1||n>6){el.value=rx.rows.length;return;}resizeRows(n);renderRx();}else{rx[key]=el.tagName==='SELECT'&&['lastKind'].includes(key)?el.value:PD.num(el.value);if(key==='lastKind'){if(el.value==='dry'){rx.lastVolume=0;rx.lastFillTime=0;}else if(el.value==='ico')rx.lastVolume=Math.min(rx.lastVolume||Number(snapshot.fill),PD.ICO_MAX);else if(!rx.lastVolume)rx.lastVolume=Number(snapshot.fill);renderRx();}}}
  if(el.dataset.row){const row=rx.rows[Number(el.dataset.row)],field=el.dataset.field;if(field==='product'){const p=CATALOG.find(x=>x.code===el.value);if(!p)return;row.kind=p.kind;row.concentration=p.concentration;row.lowCa=p.lowCa;row.productCode=p.code;if(p.kind!=='glucose'&&row.volume>p.bag)row.volume=p.bag;renderRx();}else{row[field]=Number(el.value);if(field==='volume')renderRx();}}
  refreshRx();
});
$('note').addEventListener('input',()=>{$('reviewed').checked=false;});
$('copy').addEventListener('click',async()=>{const text=report();if(!text)return;try{await navigator.clipboard.writeText(text);$('exportStatus').textContent='已複製會診文字。';}catch{$('exportStatus').textContent='瀏覽器未允許複製，請改用下載文字。';}});
$('download').addEventListener('click',()=>{const text=report();if(!text)return;const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='PD-consultation.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
function paperRenderLines(node,text,kind){
  const lines=text.split(/\r?\n/);
  const fragment=document.createDocumentFragment();
  const headings={
    pd:/^(?:處方|治療目標|評估與追蹤|追蹤|安全核對|處方摘要|產品盤點)[：:]$/,
    nirs:/^治療後複評[：:]$/,
    incremental:/^(?:輸入資料|判斷依據|下一步)[：:]$/,
    tpn:/^[一二三四五六七八九十]+、/
  };
  const isKey={
    pd:/^(?:優先模式|平均腎臟清除率|實測總 weekly Kt\/V|初始處方)[：:]|^實測總 weekly Kt\/V[：:]/,
    nirs:/^(?:參考目標 SpO₂|P\/F)[：:]/,
    incremental:/^$/,
    tpn:/^(?:合計約|總熱量約)/
  };
  const isDecision=/^(?:優先模式|結論|評估)[：:]/;
  const isWarning=/^(?:【示範個案|警示|待補|未經|本工具未經|本試算供|門檻屬|尚無 PET|尚無腹膜)/;
  const plain=[];
  function line(text, cls){
    const span=document.createElement('span');
    span.className=cls||'paper-line';
    span.textContent=text;
    fragment.append(span);
  }
  const keys=[];
  lines.forEach((content,i)=>{
    if((kind==='pd'&&/^優先模式[：:]|^理由[：:]/.test(content))||
       (kind==='nirs'&&/^(?:評估|參考目標 SpO₂|P\/F|待補)[：:]/.test(content))){
      keys.push(content);
    } else plain.push([content,i]);
  });
  const keyClass=x=>isDecision.test(x)?'paper-decision':isWarning.test(x)?'paper-warning':isKey[kind].test(x)?'paper-key':'paper-line';
  for(const [content,i] of plain){
    if(i===0&&content.trim())line(content+(lines.some(x=>/虛構教學病例|【示範個案，非真實病人】/.test(x))?'｜示範資料':''),'paper-title');
    else if(content==='')fragment.append(document.createTextNode('\n'));
    else if(headings[kind].test(content.trim()))line(content,'paper-section-title');
    else if(i<=2&&(/^(?:日期[：:]|\d{4})/.test(content)||/台北時間/.test(content)))line(content,'paper-meta');
    else line(content,keyClass(content));
    if(i===0)for(const k of keys)line(k,keyClass(k));
  }
  if(!plain.some(([,i])=>i===0))for(const k of keys)line(k,keyClass(k));
  node.replaceChildren(fragment);
}
$('print').addEventListener('click',()=>{const text=report();if(!text)return;const out=document.createElement('pre');paperRenderLines(out,text,'pd');$('printReport').replaceChildren(out);window.print();});
function clear(){document.querySelectorAll('.inputs input').forEach(el=>{if(el.type==='checkbox')el.checked=false;else el.value='';});document.querySelectorAll('.inputs select').forEach(el=>el.selectedIndex=0);$('note').value='';isDemo=false;symptomControls();setStage('initial');timing();}
$('reset').addEventListener('click',clear);
$('demo').addEventListener('click',()=>{clear();isDemo=true;const vals={patient:'DEMO-01',intake:1800,otherLoss:500,excessFluid:2,correctionDays:7,dialysateCollection:'valid',age:65,height:165,weight:62,serumCr:7.8,egfr:6.5,ccr:5,kru:3,collection:'valid',renalStability:'stable',target:60,urine:600,volume:'overload',access:'healed',preference:'APD',apdReady:'yes',capdReady:'yes',sleep:8,potassium:4.6,bicarb:23,bun:55,albumin:3.5,ca:9.2,phos:4.8,renalKtv:0.6,pdKtv:1.3,fill:2000,calcium:'low',currentMode:'CAPD',uf:400,currentFill:2000,currentCycles:4,adherence:'good',petDate:new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Taipei'}),petConcentration:'2.5',petIn:2000,petOut:2080,dp:0.86,crCorrection:'yes',g0:2200,g4:450};for(const [key,value]of Object.entries(vals))$(key).value=value;$('sym-none').checked=true;symptomControls();$('icoSafe').checked=true;setStage('pet');evaluate();if(rx&&rx.mode==='APD'){rx.fillDrain=25;rx.initialDrain=15;rx.lastFillTime=10;rx.prime=500;renderRx();refreshRx();}});
window.PDApp={loadCase(c){clear();isDemo=true;for(const [key,value]of Object.entries(c.input)){const el=$(key);if(!el)continue;if(el.type==='checkbox')el.checked=!!value;else el.value=value;}for(const code of c.symptoms||[]){const el=document.querySelector(`[data-symptom="${code}"]`);if(el)el.checked=true;}$('symptomSeverity').value=c.severity||'';$('symptomAttribution').value=c.attribution||'';symptomControls();timing();setStage(c.stage);evaluate();if(rx&&rx.mode==='APD'&&c.machine){Object.assign(rx,c.machine);renderRx();refreshRx();}}};
$('catalog').innerHTML='<table><thead><tr><th>模式／品項</th><th>醫令碼</th></tr></thead><tbody>'+CATALOG.map(p=>`<tr><td>${p.mode} · ${esc(p.name)}${p.lowCa?' · Ca 2.5 mEq/L':''}</td><td>${p.code}</td></tr>`).join('')+'</tbody></table>';
