import { ACOUSTICS, DELAY_BEATS, LIMITS, PITCH_SYSTEMS, PRESETS, experimentalSound, pitchTable, preset, validateComposition } from './composition.mjs';
import { CYCLE_SECONDS, LIVE_SOUND, WAVES, clone } from './core.mjs';
import { exportComposition, parseComposition } from './settings.mjs';
import { pitchCsv, scoreDraft, scoreText } from './score.mjs';

export const TIME_PRESETS = {
  'START':0,'1 MINUTE':60,'10 MINUTES':600,'1 HOUR':3600,'1 DAY':86400,
  '1 YEAR':365.25*86400,'HALF COMMON CYCLE':CYCLE_SECONDS/2,'NEAR END':CYCLE_SECONDS-15.5
};
const $=id=>document.getElementById(id);
function option(select,value,label) {
  const item=document.createElement('option');item.value=value;item.textContent=label;select.append(item);
}
function download(name,content,type) {
  const url=URL.createObjectURL(new Blob([content],{type}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function setupLab({readLegacy,apply,seek,audition}) {
  let composition=preset('pentatonic'),base='pentatonic';
  const slots={};
  const message=value=>{$('composition-message').textContent=value;};
  function currentSound(){return experimentalSound(composition,readLegacy());}
  function commit(next,legacy=readLegacy()) {
    composition=next;apply(next,legacy);render();
  }
  function renderTable(){
    const rows=pitchTable(currentSound());
    const table=document.createElement('table');
    const head=document.createElement('thead'), headings=document.createElement('tr');
    for(const text of ['Ring','Beats','Period (s)','Hz','Ratio','Nearest note','Cents','Wave','Hits','Gain']){
      const th=document.createElement('th');th.scope='col';th.textContent=text;headings.append(th);
    }
    head.append(headings);table.append(head);
    const body=document.createElement('tbody');
    for(const row of rows){
      const tr=document.createElement('tr');
      for(const [key,value] of Object.entries(row)){
        const cell=document.createElement('td');
        cell.textContent=['frequencyHz','ratio','cents','gain'].includes(key)?value.toFixed(4):value;
        tr.append(cell);
      }
      body.append(tr);
    }
    table.append(body);$('pitch-table').replaceChildren(table);
  }
  function field(label,key,choices) {
    const row=document.createElement('label');row.className='control';
    const title=document.createElement('span');title.textContent=label;row.append(title);
    const input=document.createElement(choices?'select':'input');
    const value=key.startsWith('gain-')?composition.gains[Number(key.slice(5))]:composition[key];
    const range=LIMITS[key]??[0,1];
    if(choices)for(const [v,name] of choices)option(input,v,name);
    else if(typeof value==='boolean'){input.type='checkbox';input.checked=value;}
    else {input.type='number';input.min=range[0];input.max=range[1];input.step=range[2]??'any';}
    input.value=value;row.append(input);$('composition-controls').append(row);
    input.addEventListener('change',()=>{
      try{
        const next=clone(composition);
        const newValue=typeof value==='boolean'?input.checked:typeof value==='number'?Number(input.value):input.value;
        if(input.value===''&&typeof value==='number')throw Error('Enter a number');
        if(key.startsWith('gain-'))next.gains[Number(key.slice(5))]=newValue;
        else next[key]=newValue;
        commit(validateComposition(next));message('');
      }catch(error){input.value=value;message(error.message);}
    });
  }
  const choices=values=>values.map(value=>[value,String(value).toUpperCase()]);
  function render(){
    const matched=Object.keys(PRESETS).find(key=>JSON.stringify(preset(key))===JSON.stringify(composition));
    $('composition-preset').value=matched??'custom';
    $('composition-active').textContent='ACTIVE PRESET · '+(matched?PRESETS[matched]:'CUSTOM');
    $('composition-controls').replaceChildren();
    if(composition){
      field('PITCH SYSTEM','pitch',Object.entries(PITCH_SYSTEMS));
      if(composition.pitch==='pentatonic'){
        field('ROOT','root',['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'].map((n,i)=>[i,n]));
        field('OCTAVE FOLD','fold');
      }
      if(composition.pitch==='harmonic')field('BASE FREQUENCY · Hz','harmonicBase');
      if(composition.pitch==='subharmonic')field('BASE FREQUENCY · Hz','subharmonicBase');
      if(composition.pitch==='single')field('FREQUENCY · Hz','singleHz');
      if(composition.pitch==='equal'||(composition.pitch==='pentatonic'&&composition.fold)){
        field('MINIMUM FREQUENCY · Hz','minHz');field('MAXIMUM FREQUENCY · Hz','maxHz');
      }
      if(composition.pitch==='equal')field('DESCENDING','descending');
      field('OCTAVE TRANSPOSE','octave');field('WAVEFORM','wave',choices(WAVES));field('HITS','hits');
      const phase=document.createElement('p');phase.textContent='OSCILLATOR PHASE · RESET';$('composition-controls').append(phase);
      field('ATTACK · BEATS','attack');field('DECAY · BEATS','decay');field('ENVELOPE CURVE','curve',choices(['exponential','linear']));
      field('GAIN MODE','gainMode',[['uniform','UNIFORM'],['compensation','LOUDNESS COMPENSATION'],['custom','CUSTOM']]);field('GLOBAL GAIN','gain');
      if(composition.gainMode==='custom')for(let i=0;i<30;i++)field('RING '+(i+1)+' GAIN','gain-'+i);
      if(composition.gainMode==='compensation'){
        const rule=document.createElement('p');rule.textContent='Gain multiplier = clamp((Hz / 220)^−0.18, 0.35, 1).';$('composition-controls').append(rule);
      }
      field('ACOUSTIC MODE','acoustic',Object.entries(ACOUSTICS));
      if(composition.acoustic==='common')field('REVERB RT60 · BEATS','rt60');
      if(composition.acoustic==='periodic')field('PERIODIC COEFFICIENT','periodicFactor',choices([.25,.5,1,2]));
      if(['common','periodic'].includes(composition.acoustic))field('REVERB WET','wet');
      if(composition.acoustic==='delay'){
        field('DELAY TIME · BEATS','delayBeats',DELAY_BEATS.map((v,i)=>[v,['1/16','1/8','1/4','1/3','1/2','2/3','1','2','4','8','16','31'][i]]));
        field('DELAY FEEDBACK','feedback');field('DELAY WET','delayWet');
      }
      field('FILTER','filter');if(composition.filter)field('FILTER CUTOFF · Hz','cutoff');
    }
    renderTable();
  }
  for(const [key,label] of Object.entries(PRESETS))option($('composition-preset'),key,label);
  option($('composition-preset'),'custom','CUSTOM');
  $('composition-preset').addEventListener('change',()=>{
    const key=$('composition-preset').value;if(key==='custom')return;
    base=key;commit(preset(key));
  });
  $('composition-reset').addEventListener('click',()=>commit(preset(base),base==='legacy'?clone(LIVE_SOUND):readLegacy()));
  option($('time-preset'),'','SELECT');
  for(const label of Object.keys(TIME_PRESETS))option($('time-preset'),label,label);
  $('time-preset').addEventListener('change',()=>{
    const label=$('time-preset').value;
    if(Object.hasOwn(TIME_PRESETS,label))seek(TIME_PRESETS[label]);
    $('time-preset').value='';
  });
  $('start-audition').addEventListener('click',async()=>{try{await audition();}catch(error){message(error.message);}});
  for(const key of ['a','b']){
    $('save-'+key).addEventListener('click',()=>{
      slots[key]={composition:clone(composition),legacy:clone(readLegacy()),base};
      $('recall-'+key).disabled=false;message('Saved '+key.toUpperCase());
    });
    $('recall-'+key).addEventListener('click',()=>{
      const slot=slots[key];base=slot.base;commit(clone(slot.composition),clone(slot.legacy));message('Playing '+key.toUpperCase());
    });
  }
  $('export-composition').addEventListener('click',()=>download('COMPOSITION.json',JSON.stringify(exportComposition(composition,readLegacy()),null,2),'application/json'));
  $('export-pitch').addEventListener('click',()=>download('PITCH-TABLE.csv',pitchCsv(pitchTable(currentSound())),'text/csv'));
  $('export-score-json').addEventListener('click',()=>download('SCORE-DRAFT.json',JSON.stringify(scoreDraft(currentSound()),null,2),'application/json'));
  $('export-score-text').addEventListener('click',()=>download('SCORE-DRAFT.txt',scoreText(scoreDraft(currentSound())),'text/plain'));
  $('import-composition').addEventListener('change',async()=>{
    const input=$('import-composition'),file=input.files[0];if(!file)return;
    try{
      if(file.size>100000)throw Error('Settings file is too large');
      const data=parseComposition(JSON.parse(await file.text()));
      if($('composition-lab').disabled)throw Error('Switch to TEST before importing composition');
      base=data.composition?.pitch??'legacy';commit(data.composition,data.testSound??readLegacy());message('Composition imported');
    }catch(error){message(error.message);}finally{input.value='';}
  });
  render();
  return {render, value:()=>composition, load(next){composition=next;base=next?.pitch??'legacy';render();},
    update(audio){
      const {peak,reduction}=audio.levels();
      $('audio-meter').textContent='PEAK '+(peak>0?(20*Math.log10(peak)).toFixed(1)+' dBFS':'—')+' · COMPRESSION '+(reduction??0).toFixed(1)+' dB';
      const max=Math.min(20001,(audio.ctx?.sampleRate??48000)/2);
      const out=composition?currentSound().rings.filter(r=>r.frequency<20||r.frequency>=max).length:0;
      $('frequency-warning').textContent=out?`${out} rings outside playback range. Adjust pitch or transpose. Unsupported frequencies are skipped.`:'';
    }};
}
