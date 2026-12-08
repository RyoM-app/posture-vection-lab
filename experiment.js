import {lab} from './core.js?v=0.5.0';
import {StimulusRenderer,MODES,motionFactor,REVERSE_AT} from './stimulus.js?v=0.5.0';
const $=id=>document.getElementById(id);
const stage=$('experimentStage');
let run=null,renderer=null,phase='idle',phaseAt=0,lastDraw=0,lastSample=0,valid=false,reason='',deviationSince=null,trial=null,index=0,trialCount=0,starting=false;
const fields=['runMode','taskMode','holdSeconds','threshold','deviation','mode','direction','speed','density','motion','layout','shape','axisR','hub','clearing','dotSize','renderFov','compare','stimSeconds','restSeconds','repeats','useGate','pitchMin','pitchMax','readingText','subjectId','runLabel','syncNod','syncVoice','preSeconds','blockSeconds','v1Set','v2Metric','cvaOn','cvaOff','estL','estK'];
function settings(skipId){
 const c={};for(const id of fields){const el=$(id);c[id]=['number','range'].includes(el.type)?Number(el.value):el.value;}
 for(const id of fields){const el=$(id);if(['number','range'].includes(el.type)&&(!Number.isFinite(c[id])||!el.checkValidity()))throw Error(`${el.parentElement.firstChild.textContent}の入力を確認してください。`);}
 if(c.pitchMin>=c.pitchMax)throw Error('角度範囲の下限は上限より小さくしてください。');
 if(c.runMode==='random'&&c.speed===0&&c.compare==='speed')throw Error('速さを比較するときは、速さを0より大きくしてください。');
 if(c.taskMode==='reading'&&!c.readingText.trim())throw Error('読ませる文章を入力してください。');
 if(c.cvaOff>=c.cvaOn)throw Error('V2 の終了のしきい値は、開始のしきい値より小さくしてください。');
 c.subjectId=c.subjectId.trim();c.runLabel=c.runLabel.trim();
 if(!skipId&&['v1','v2'].includes(c.runMode)){
  if(!/^[A-Za-z0-9_-]{1,16}$/.test(c.subjectId))throw Error('被験者IDを英数字・ハイフン・アンダースコアで入力してください（例：P01）。');
  if(!/^[A-Za-z0-9_-]{0,16}$/.test(c.runLabel))throw Error('回の名前は英数字・ハイフン・アンダースコアで入力してください（例：fixed1）。');
 }
 return c;
}
function log(type,data={}){lab.log(type,{...data,experimentPhase:phase,trialId:trial?.id??null});}
function seeded(seed){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
const LEVELS={motion:['const','accel','reverse','osc'],mode:['drum','wheel','stream'],layout:['random','grid'],shape:['cloud','tube'],hub:['up','down'],density:['1','2','3'],clearing:[0,0.55,0.85],speed:[1/3,2/3,1]};
function plan(c,rng){const out=[];for(let r=0;r<c.repeats;r++){const block=[{label:'static',overrides:{speed:0},repeat:r+1}];for(const lv of LEVELS[c.compare]){const o=c.compare==='speed'?{speed:c.speed*lv}:{[c.compare]:lv};if(c.compare==='shape'||c.compare==='hub')o.mode='wheel';block.push({label:`${c.compare}=${c.compare==='speed'?(c.speed*lv).toFixed(0):lv}`,overrides:o,repeat:r+1});}for(let i=block.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[block[i],block[j]]=[block[j],block[i]];}out.push(...block);}return out;}
function shuffle(a,rng){for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function hash(str){let h=2166136261>>>0;for(const ch of str){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)>>>0;}return h>>>0;}
const med=a=>{const x=[...a].sort((p,q)=>p-q),m=x.length>>1;return x.length%2?x[m]:(x[m-1]+x[m])/2;};
// V1：形3×動き方4（前進）12＋後退（等速）3＋ホイール上部1＋静止対照4＝20試行。被験者IDと回から順序を決める。静止が連続しないようにする。
// 0.5.0：短縮（v1Set = short）は 形3×等速（前進）3＋形3×加速（前進）3＋形3×等速（後退）3＋静止対照3＝12試行。ラベルは全部（20試行）と同じ
function planV1(c,rng){
 const L=[],short=c.v1Set==='short';
 for(const mode of LEVELS.mode)for(const motion of short?['const','accel']:LEVELS.motion)L.push({label:`${mode}_${motion}_fwd`,overrides:{mode,motion,dir:1,hub:'up'}});
 for(const mode of LEVELS.mode)L.push({label:`${mode}_const_back`,overrides:{mode,motion:'const',dir:-1,hub:'up'}});
 if(!short)L.push({label:'wheel_const_fwd_hubdown',overrides:{mode:'wheel',motion:'const',dir:1,hub:'down'}});
 for(let i=1;i<=(short?3:4);i++)L.push({label:`static_${i}`,overrides:{mode:'wheel',motion:'const',speed:0,dir:1,hub:'up'},isStatic:true});
 let out;
 for(let k=0;k<1000;k++){out=shuffle(L.slice(),rng);if(!out.some((x,i)=>i&&x.isStatic&&out[i-1].isStatic))break;}
 return out.map((x,i)=>({...x,repeat:1,order:i+1}));
}
// V2：姿勢連動の3ブロック（ベクション／静止ドット／ドットなし）を被験者ごとの順序で。
function blocksV2(c,rng){return shuffle(['vection','static','none'],rng).map((kind,i)=>({kind,index:i+1,seconds:c.blockSeconds}));}
const isPlan=()=>['random','v1'].includes(run.config.runMode);
const isClosed=()=>['adaptive','v2'].includes(run.config.runMode);
const isScripted=()=>['v1','v2'].includes(run.config.runMode);
function adaptiveSpec(){return run.config.runMode==='v2'?{label:`v2_${run.blockKind}`,overrides:run.blockKind==='vection'?{}:{speed:0},repeat:null,block:run.blockKind,trigger:run.v2Metric}:{label:'adaptive',overrides:{},repeat:null};}
function stimCfg(c){return {mode:c.mode,R:c.axisR,hub:c.hub,layout:c.layout,shape:c.shape,density:Number(c.density),dotSize:c.dotSize,fov:c.renderFov,clearing:Number(c.clearing)};}
const rateOf=(t,tt)=>tt.dir*tt.speedFrac*MODES[tt.mode].max*motionFactor(tt.motion,t);
function phaseTo(next,now=performance.now()){phase=next;phaseAt=now;log('phase',{phase:next});}
let felt=false,feltDir=null,sens=null;
function feedback(){return {felt,feltDirection:feltDir,sensation:sens};}
function renderFeedback(){const b=$('feltBtn');b.setAttribute('aria-pressed',String(felt));b.textContent=felt?'消えた':'感じた';$('feltPanel').hidden=!felt;$('dirFwd').setAttribute('aria-pressed',String(feltDir==='forward'));$('dirBack').setAttribute('aria-pressed',String(feltDir==='backward'));$('sensationValue').textContent=sens===null?'–':String(sens);if(sens===null)$('sensation').value='0';}
function zero(){felt=false;feltDir=null;sens=null;renderFeedback();if(run)log('feedback_reset',feedback());}
const tNow=()=>trial?Number(trial.t.toFixed(3)):null;
$('feltBtn').addEventListener('click',()=>{felt=!felt;if(!felt){feltDir=null;sens=null;}renderFeedback();if(run)log(felt?'felt_on':'felt_off',{trialT:tNow(),...feedback()});});
for(const [id,dir] of [['dirFwd','forward'],['dirBack','backward']])$(id).addEventListener('click',()=>{feltDir=feltDir===dir?null:dir;renderFeedback();if(run)log('felt_direction',{trialT:tNow(),...feedback()});});
$('sensation').addEventListener('input',()=>{sens=Number($('sensation').value);renderFeedback();if(run)log('feedback',{channel:'sensation',trialT:tNow(),...feedback()});});
for(const el of document.querySelectorAll('#experimentSettings input[type="range"]')){
 const output=document.createElement('output');output.setAttribute('for',el.id);output.className='setting-value';el.before(output);
 const update=()=>{output.textContent=el.value;};el.addEventListener('input',update);update();
}
function updateMode(){
 const m=$('runMode').value,scripted=m==='v1'||m==='v2';
 $('stimSeconds').disabled=!(m==='random'||m==='v1');$('repeats').disabled=m!=='random';$('compare').disabled=m!=='random';
 $('blockSeconds').disabled=m!=='v2';$('v1Set').disabled=m!=='v1';for(const id of ['v2Metric','cvaOn','cvaOff'])$(id).disabled=m!=='v2';$('preSeconds').disabled=!scripted;$('syncNod').disabled=!scripted;$('syncVoice').disabled=!scripted;
 $('subjectId').required=scripted;
}
$('runMode').addEventListener('change',updateMode);updateMode();
function quality(row,c){
 if(!Number.isFinite(row.headDelta))return '顔・IMUを確認してください';
 if(performance.now()-row.t>500)return '計測の更新待ち';
 if(c.useGate==='1'&&(row.pitch<c.pitchMin||row.pitch>c.pitchMax))return '顔をカメラの正面に近づけてください';
 return '';
}
function deviates(row){const x=row.headDelta,c=run.config;return c.deviation==='both'?Math.abs(x)>c.threshold:c.deviation==='negative'?x<-c.threshold:x>c.threshold;}
// 0.5.0：V2 の判定。推定 CVA（run.v2Metric = 'cva'）では、cvaDelta = cvaEstSmooth − cva0 が −cvaOn 以下で「悪姿勢」、−cvaOff より上で「戻った」（ヒステリシス）。
// 推定が出ていないフレーム（null）では判定しない。頭の傾き（'head'）は 0.4.0 までと同じ
function devState(row){
 if(run.v2Metric==='cva'){const d=row.cvaDelta;return Number.isFinite(d)?{on:d<=-run.config.cvaOn,recovered:d>-run.config.cvaOff}:null;}
 const dv=deviates(row);return {on:dv,recovered:!dv};
}
window.addEventListener('posture-frame',({detail:row})=>{
 if(!run)return;
 reason=quality(row,run.config);valid=!reason;
 if(phase==='nod_start'||phase==='nod_end')nodUpdate(row);
 const ds=valid?devState(row):null;
 if(ds&&phase==='stim'&&isClosed()&&ds.recovered)finishTrial('posture_recovered',performance.now());
 if(valid&&phase==='watch'){
  if(ds&&ds.on){deviationSince??=row.t;if(row.t-deviationSince>=run.config.holdSeconds*1000)startTrial(adaptiveSpec(),performance.now());}
  else deviationSince=null;
 }else if(!valid){deviationSince=null;}
 Object.assign(row,{experimentMode:run.config.runMode,v2Metric:run.v2Metric??null,block:run.blockKind??null,blockIndex:run.blockIdx>=0?run.blockIdx+1:null,experimentPhase:phase,trialId:trial?.id??null,stimulusMode:trial?.mode??null,stimulusMotion:trial?.motion??null,stimulusLabel:trial?.label??null,stimulusSpeed:phase==='stim'&&valid?trial.rate:0,stimulusSpeedFrac:phase==='stim'&&valid?trial.speedFrac:0,trialT:phase==='stim'?tNow():null,stimulusPaused:phase==='stim'&&!valid,postureEligible:valid,postureRejectReason:reason,deviationElapsedMs:deviationSince===null?0:Math.max(0,row.t-deviationSince),...feedback()});
});
function startTrial(spec,now){
 const c=run.config,eff={...c,...spec.overrides},speedFrac=(spec.overrides.speed!==undefined?spec.overrides.speed:c.speed)/100;
 trial={id:++trialCount,label:spec.label,repeat:spec.repeat,mode:eff.mode,motion:eff.motion,layout:eff.layout,shape:eff.mode==='wheel'?eff.shape:'n/a',density:Number(eff.density),clearing:Number(eff.clearing),R:eff.mode==='wheel'?eff.axisR:eff.mode==='drum'?0:'inf',hub:eff.mode==='wheel'?eff.hub:'n/a',dir:spec.overrides.dir!==undefined?spec.overrides.dir:Number(c.direction),block:spec.block??null,order:spec.order??null,trigger:spec.trigger??null,speedFrac,t:0,rate:0,reversed:false,startRequestedAt:now,firstDrawAt:null,pauseAt:null,pausedMs:0};
 renderer.configure(stimCfg(eff));zero();phaseTo('stim',now);log('stimulus_start',{...trial,units:MODES[eff.mode].unit});deviationSince=null;
}
function finishTrial(cause,now){
 if(!trial)return;
 const pausedMs=trial.pausedMs+(trial.pauseAt===null?0:now-trial.pauseAt);
 log('stimulus_end',{cause,trialT:tNow(),durationMs:now-trial.startRequestedAt,pausedMs,eligibleDurationMs:now-trial.startRequestedAt-pausedMs,firstDrawAt:trial.firstDrawAt,...feedback()});
 if(isPlan())index++;
 phaseTo('rest',now);
}
let taskRng=null,question=null,correct=0,attempts=0;
function nextQuestion(){const a=1+Math.floor(taskRng()*19),b=1+Math.floor(taskRng()*19);question={a,b,answer:a+b};$('question').textContent=`${a} ＋ ${b} ＝ ？`;const opts=[a+b,a+b-1,a+b+2];for(let i=opts.length-1;i>0;i--){let j=Math.floor(taskRng()*(i+1));[opts[i],opts[j]]=[opts[j],opts[i]];}$('answers').replaceChildren(...opts.map(v=>{const btn=document.createElement('button');btn.textContent=v;btn.onclick=()=>{if(!run)return;attempts++;if(v===question.answer)correct++;log('task_answer',{...question,response:v,correct:v===question.answer});$('taskScore').textContent=`回答 ${attempts} 問`;nextQuestion();};return btn;}));log('task_question',question);}
// ---- うなずき同期（CVAカメラと同じ条件：頭が10°以上下がり、山の半分まで戻ったら検出。時刻は山の時刻） ----
const NOD={drop:10,backFraction:.5,baseWindowMs:1000,recentMs:600,skipFirstMs:1000,downMaxMs:3000};
let nod=null;
function nodStart(kind){nod={kind,buf:[],stage:'idle',base:null,peak:0,peakRow:null,downAt:0,startedAt:performance.now(),done:false};}
function nodUpdate(row){
 if(!nod||nod.done||!Number.isFinite(row.headDelta))return;
 const x=row.headDelta;
 if(nod.stage==='idle'){
  nod.buf.push([row.t,x]);while(nod.buf.length&&row.t-nod.buf[0][0]>NOD.baseWindowMs+NOD.recentMs)nod.buf.shift();
  const old=nod.buf.filter(([t])=>row.t-t>NOD.recentMs).map(([,v])=>v);
  if(old.length<3||row.t-nod.startedAt<NOD.skipFirstMs)return;
  const base=med(old);
  if(x-base>=NOD.drop){nod.stage='down';nod.base=base;nod.peak=x-base;nod.peakRow=row;nod.downAt=row.t;}
 }else{
  const v=x-nod.base;
  if(v>nod.peak){nod.peak=v;nod.peakRow=row;}
  if(v<=nod.peak*NOD.backFraction){
   nod.done=true;
   log('nod_detected',{which:nod.kind,peakDeg:Number(nod.peak.toFixed(2)),backDeg:Number((nod.peak-v).toFixed(2)),peakT:nod.peakRow.t,peak_wall_ms:lab.wallMs(nod.peakRow.t)});
  }else if(row.t-nod.downAt>NOD.downMaxMs){nod.stage='idle';nod.buf=[];}
 }
}
const CUE={start:'開始：音声の合図で1回うなずいてください',end:'終了：音声の合図で1回うなずいてください'};
function cue(which){
 log('sync_cue',{which});
 if(run.config.syncVoice==='1'&&window.speechSynthesis){try{speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance('うなずいてください'));}catch{/* optional */}}
}
function afterReady(now){if(run.config.syncNod==='1'){phaseTo('nod_start',now);nodStart('start');cue('start');}else gotoPre(now);}
function gotoPre(now){if(run.config.preSeconds>0)phaseTo('pre',now);else startRun(now);}
function startRun(now){if(isPlan())startTrial(run.plan[index],now);else if(isClosed())startBlock(0,now);else phaseTo('watch',now);}
function endScript(now){
 if(isScripted()&&run.config.syncNod==='1'){trial=null;phaseTo('nod_end',now);nodStart('end');cue('end');return false;}
 finish('completed');return true;
}
function startBlock(i,now){
 run.blockIdx=i;const b=run.blocks[i];run.blockKind=b.kind;run.blockStart=now;deviationSince=null;trial=null;
 log('block_start',{block:b.kind,blockIndex:i+1,seconds:b.seconds});phaseTo('watch',now);
}
function endBlock(now){
 log('block_end',{block:run.blockKind,blockIndex:run.blockIdx+1});run.blockKind=null;
 if(run.blockIdx+1>=run.blocks.length)return endScript(now);
 trial=null;phaseTo('blockgap',now);return false;
}
async function begin(){
 if(run||starting)return;
 const state=lab.state();if(!state.running||!Number.isFinite(state.baseline?.head)){ $('experimentMessage').textContent='カメラ・IMUを開始して、頭部角度の基準を取得してください。';return;}
 let c;try{c=settings();}catch(e){$('experimentMessage').textContent=e.message;return;}
 if(!state.latest||quality(state.latest,c)){$('experimentMessage').textContent='顔とIMUを確認し、設定した角度範囲内に入ってから開始してください。';return;}
 starting=true;$('enterExperiment').disabled=true;
 try{
  await lab.startRecording();if(!lab.state().recording)throw Error('記録を開始できません。上の状態表示を確認してください。');
  const scripted=['v1','v2'].includes(c.runMode);
  const seed=scripted?hash(`${c.subjectId}|${c.runLabel}`):crypto.getRandomValues(new Uint32Array(1))[0],rng=seeded(seed);
  nod=null;
  run={config:c,seed,plan:c.runMode==='random'?plan(c,rng):c.runMode==='v1'?planV1(c,rng):[],blocks:c.runMode==='v2'?blocksV2(c,rng):[],blockIdx:-1,blockKind:null,blockStart:0,first:true,startedAt:performance.now(),
   v2Metric:c.runMode!=='v2'?null:c.v2Metric==='cva'&&state.baseline?.est?'cva':'head',v2Rule:c.runMode!=='v2'?null:{requested:c.v2Metric,fallback:c.v2Metric==='cva'&&!state.baseline?.est?'推定の基準を作れなかったので、頭の傾きで判定':null,onDeg:-c.cvaOn,offDeg:-c.cvaOff,holdSeconds:c.holdSeconds,cva0Deg:state.session?.meta.estimate?.cva0Deg??null,headThresholdDeg:c.threshold}};
  lab.state().session.meta.experiment={...run,version:'0.5.0',scriptDesign:'V1: seeded shuffle of 20 trials (12 shape x motion forward, 3 backward const, 1 wheel hub-down, 4 static) or, with v1Set = short, 12 trials (3 shapes x const/accel forward, 3 backward const, 3 static), no adjacent statics. V2: 3 posture-triggered blocks (vection/static/none) in seeded order. seed = FNV-1a(subjectId|runLabel); no Latin-square counterbalancing across participants',syncDesign:'start/end nod on headDelta (drop>=10deg, back to 0.5 of peak, time = peak); wall_ms = clock.dateNowMs + (t - clock.perfNowMs)',feedbackScale:{felt:'tap 感じた when self-motion is felt, tap again (消えた) when it disappears; absent = not felt',feltDirection:'forward/backward self-motion, optional',sensation:'0 weak, 100 strongest self-motion feeling, null = not rated; unsigned intensity only'},stimulusModel:'static random 3D dots, camera orbits rotation axis offset R: drum R=0, wheel finite R, stream R=inf',postResponseTiming:'retrospective per-trial directions and perceived body movement after experiment',adaptiveStopRule:'V2 with v2Metric = cva: start when cvaDelta (cvaEstSmooth - cva0) <= -cvaOn for holdSeconds, stop when cvaDelta > -cvaOff; v2Metric = head (and the old adaptive mode): valid headDelta returns within the configured threshold; no fixed stimulus duration',presentationTiming:'requestAnimationFrame software times, not measured photon onset',randomization:'LCG seed, shuffled 7-condition blocks',postureMetric:'head inclination relative to baseline, not anatomical CVA'};
  document.body.classList.add('in-experiment');stage.hidden=false;
  $('passage').textContent=c.readingText;$('readingPanel').hidden=c.taskMode!=='reading';$('arithmeticPanel').hidden=c.taskMode!=='arithmetic';
  renderer=new StimulusRenderer($('stimulus'),stimCfg(c),seed^0x9e3779b9);index=0;trialCount=0;trial=null;deviationSince=null;valid=true;reason='';zero();correct=0;attempts=0;taskRng=seeded(seed^0x85ebca6b);
  if(c.taskMode==='arithmetic')nextQuestion();
  phaseTo('ready');log('experiment_start',{config:c,seed,subject:lab.state().session.meta.subject});if(scripted)log('script_plan',{plan:run.plan.map(p=>p.label),blocks:run.blocks.map(b=>b.kind)});lab.checkpoint();lastDraw=performance.now();lastSample=lastDraw;requestAnimationFrame(draw);
 }catch(e){if(run)finish('start_error');else if(lab.state().recording)lab.endRecord('experiment_start_error');$('experimentMessage').textContent=e.message;stage.hidden=true;document.body.classList.remove('in-experiment');}
 finally{starting=false;}
}
const PHASE_LABEL={ready:'準備・静止',nod_start:'うなずきの合図を待っています',nod_end:'終了：うなずきの合図を待っています',pre:'文章を読み続けてください',watch:'文章を読み続けてください',stim:'文章を読み続けてください',rest:'休憩',blockgap:'休憩'};
function draw(now){
 if(!run)return;
 if(!lab.state().recording){finish('recording_stopped',false);return;}
 const row=lab.state().latest;
 reason=row?quality(row,run.config):'顔・IMUを確認してください';valid=!reason;
 const planned=isPlan(),closed=isClosed();
 if(!valid){
  deviationSince=null;
  if(phase==='stim'&&planned)finishTrial('tracking_invalid',now);
  if(phase==='ready'||phase==='pre')phaseAt=now;
 }
 if(phase==='ready'&&valid&&now-phaseAt>=3000){
  if(run.first){run.first=false;if(isScripted())afterReady(now);else if(planned)startTrial(run.plan[index],now);else phaseTo('watch',now);}
  else if(planned)startTrial(run.plan[index],now);else phaseTo('watch',now);
 }
 else if(phase==='nod_start'&&nod?.done)gotoPre(now);
 else if(phase==='nod_end'&&(nod?.done||now-phaseAt>=90000)){if(!nod?.done)log('nod_timeout',{which:'end'});finish('completed');return;}
 else if(closed&&run.blockIdx>=0&&['watch','stim','rest'].includes(phase)&&now-run.blockStart>=run.config.blockSeconds*1000){if(phase==='stim')finishTrial('block_end',now);if(endBlock(now))return;}
 else if(phase==='pre'&&valid&&now-phaseAt>=run.config.preSeconds*1000)startRun(now);
 else if(phase==='stim'&&planned&&now-phaseAt>=run.config.stimSeconds*1000)finishTrial('duration',now);
 else if(phase==='blockgap'&&now-phaseAt>=10000)startBlock(run.blockIdx+1,now);
 else if(phase==='rest'&&now-phaseAt>=run.config.restSeconds*1000&&valid){
  if(planned){if(index>=run.plan.length){if(endScript(now))return;}else{trial=null;phaseTo('ready',now);}}
  else{trial=null;phaseTo('watch',now);}
 }
 if(phase==='stim'){
  if(!valid&&trial.pauseAt===null){trial.pauseAt=now;log('stimulus_pause',{reason});}
  else if(valid&&trial.pauseAt!==null){trial.pausedMs+=now-trial.pauseAt;trial.pauseAt=null;log('stimulus_resume');}
 }
 const dt=(now-lastDraw)/1000;
 if(phase==='stim'&&valid){trial.t+=dt;trial.rate=rateOf(trial.t,trial);if(trial.motion==='reverse'&&!trial.reversed&&trial.t>=REVERSE_AT){trial.reversed=true;log('stimulus_reversal',{trialT:tNow(),rate:trial.rate,...feedback()});}}
 const speed=phase==='stim'&&valid?trial.rate:0;
 if(run.blockKind==='none')renderer.ctx.clearRect(0,0,renderer.W,renderer.H);else renderer.draw(dt,speed);
 if(phase==='stim'&&valid&&trial.firstDrawAt===null){trial.firstDrawAt=now;log('stimulus_first_draw',{rafTimestamp:now,speed});}
 if(now-lastSample>=1000){log('presentation_sample',{rafTimestamp:now,frameGapMs:now-lastDraw,speed,eligible:valid,...feedback()});lastSample=now;}
 $('phaseLabel').textContent=PHASE_LABEL[phase]??'休憩';
 const cueEl=$('cue');cueEl.hidden=!(phase==='nod_start'||phase==='nod_end');if(!cueEl.hidden)cueEl.textContent=phase==='nod_start'?CUE.start:CUE.end;
 $('trackingLabel').textContent=valid?'記録中':reason;
 // 実験者用（段階表示を3回タップしたときだけ出る）：推定 CVA の変化と、いまの判定の方法
 if(!$('opPanel').hidden){const f=v=>Number.isFinite(v)?`${v>=0?'+':''}${v.toFixed(1)}°`:'—';$('opInfo').textContent=`推定CVAの変化 ${f(row?.cvaDelta)}／頭の傾き ${f(row?.headDelta)}${run.v2Metric?`／判定：${run.v2Metric==='cva'?'推定CVA':'頭の傾き'}`:''}`;}
 lastDraw=now;requestAnimationFrame(draw);
}
function finish(reason='user',stopRecord=true){
 if(!run)return;
 if(phase==='stim')finishTrial(reason,performance.now());
 log('experiment_end',{reason,attempts,correct});run=null;nod=null;$('cue').hidden=true;$('opPanel').hidden=true;renderer=null;phase='idle';deviationSince=null;
 stage.hidden=true;document.body.classList.remove('in-experiment');if(stopRecord)lab.endRecord(reason);
 $('experimentMessage').textContent=`実験を終了しました（${reason==='completed'?'全条件完了':reason==='user'?'操作による終了':'中断'}）。感覚の方向などを回答してから、CSVとJSONを保存してください。`;
 $('exportEvents').disabled=false;lab.checkpoint();refreshResponses();$('postResponses').scrollIntoView({behavior:'smooth',block:'start'});
}

// ---- カメラ・記録なしで刺激だけ試すプレビュー ----
let preview=null;
const PV=['mode','density','motion','layout','shape','hub'];
function openPreview(){
 if(run||preview||starting)return;
 let c;try{c=settings(true);}catch(e){$('experimentMessage').textContent=e.message;return;}
 preview={t:0,last:performance.now()};
 document.body.classList.add('in-experiment');stage.hidden=false;stage.classList.add('pv');$('previewBar').hidden=false;
 $('passage').textContent=c.readingText;$('readingPanel').hidden=false;$('arithmeticPanel').hidden=true;
 for(const id of PV)$('pv_'+id).value=$(id).value;
 $('pv_speed').value=$('speed').value;$('pv_speedV').textContent=$('speed').value+'%';
 renderer=new StimulusRenderer($('stimulus'),stimCfg(c),1);zero();
 $('phaseLabel').textContent='プレビュー（記録なし）';$('trackingLabel').textContent='プレビュー';
 requestAnimationFrame(drawPreview);
}
function closePreview(){if(!preview)return;preview=null;renderer=null;stage.hidden=true;stage.classList.remove('pv');$('previewBar').hidden=true;document.body.classList.remove('in-experiment');zero();}
for(const id of PV)$('pv_'+id).addEventListener('change',()=>{if(!preview)return;$(id).value=$('pv_'+id).value;try{const c=settings(true);renderer.configure(stimCfg(c));preview.t=0;}catch(e){}});
// 速さは描画ループが毎フレーム settings() から読むので、設定側のスライダーに書き戻すだけでよい
$('pv_speed').addEventListener('input',()=>{const s=$('speed');s.value=$('pv_speed').value;s.dispatchEvent(new Event('input'));$('pv_speedV').textContent=s.value+'%';});
function drawPreview(now){
 if(!preview)return;
 const dt=(now-preview.last)/1000;preview.last=now;
 let c;try{c=settings(true);}catch(e){requestAnimationFrame(drawPreview);return;}
 const loop=Math.max(12,c.stimSeconds);preview.t=(preview.t+dt)%loop;
 const tt={dir:Number(c.direction),speedFrac:c.speed/100,mode:c.mode,motion:c.motion};
 renderer.draw(dt,rateOf(preview.t,tt));
 requestAnimationFrame(drawPreview);
}
$('previewBtn').addEventListener('click',openPreview);
$('enterExperiment').addEventListener('click',begin);
$('finishExperiment').addEventListener('click',()=>{if(preview)closePreview();else finish();});
$('emergencyStop').addEventListener('click',()=>{if(preview)closePreview();else finish('participant_stop');});
window.addEventListener('keydown',e=>{if(e.key==='Escape'){if(preview)closePreview();else finish('participant_stop');}});
window.addEventListener('posture-record-ended',e=>{if(run)finish(e.detail,false);});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&run)finish('page_hidden');});
window.addEventListener('resize',()=>{if(renderer){renderer.resize();log('viewport_changed',{width:innerWidth,height:innerHeight});}});
setInterval(()=>{const s=lab.state();$('enterExperiment').disabled=starting||!!run||!s.running||!Number.isFinite(s.baseline?.head)||s.recording||!!s.collect;$('exportEvents').disabled=s.recording||!lab.selectedSession();refreshResponses();},300);
$('exportEvents').addEventListener('click',()=>{
 const s=lab.selectedSession();if(!s||lab.state().recording)return;
 const keys=['sessionId','t','wall_ms','elapsedSeconds','type','trialId','experimentPhase','detailsJson'];
 const rows=s.events.map(e=>[s.meta.id,e.t,e.wall_ms??'',(e.t-s.meta.start)/1000,e.type,e.trialId??'',e.experimentPhase??'',JSON.stringify(e)]);
 lab.download(`${s.meta.id}-events.csv`,'\ufeff'+[keys,...rows].map(r=>r.map(lab.csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8');
});

let responseSession=null;
const directionOptions=[['','未回答'],['forward','前へ'],['backward','後ろへ'],['both','前後両方'],['none','感じなかった'],['other','その他'],['unsure','分からない'],['not_recalled','覚えていない']];
function refreshResponses(){
 const session=lab.selectedSession();const target=!lab.state().recording&&session?.meta.experiment?session:null;
 if(target===responseSession)return;
 responseSession=target;$('postResponses').hidden=!target;$('responseFields').replaceChildren();
 if(!target)return;
 const trials=target.events.filter(e=>e.type==='stimulus_start');
 if(!trials.length){$('responseFields').textContent='この記録には刺激提示がありません。';return;}
 const saved=target.meta.experiment.postResponses?.trials??[];
 for(const entry of trials){
  const id=entry.id??entry.trialId;const answer=saved.find(a=>a.trialId===id)??{};
  const field=document.createElement('fieldset');field.dataset.trialId=id;
  const legend=document.createElement('legend');legend.textContent=`刺激 ${id}（開始 ${(Math.max(0,entry.t-target.meta.start)/1000).toFixed(1)} 秒）`;field.append(legend);
  for(const [key,label] of [['sensationDirection','自分が動いたと感じた方向'],['bodyDirection','体勢が実際に動いたと感じた方向']]){
   const wrap=document.createElement('label');wrap.textContent=label;const select=document.createElement('select');select.dataset.answer=key;
   for(const [value,text] of directionOptions)select.add(new Option(text,value));select.value=answer[key]??'';wrap.append(select);field.append(wrap);
  }
  const wrap=document.createElement('label');wrap.textContent='補足（任意）';const input=document.createElement('textarea');input.rows=2;input.maxLength=2000;input.dataset.answer='note';input.value=answer.note??'';wrap.append(input);field.append(wrap);$('responseFields').append(field);
 }
 $('responseStatus').textContent='回答は刺激・回答CSVと全記録JSONに含まれます。回答後に保存してください。';
}
function saveResponses(){
 const session=responseSession;if(!session||session!==lab.selectedSession()||lab.state().recording)return;
 const trials=[...$('responseFields').querySelectorAll('fieldset')].map(field=>({trialId:Number(field.dataset.trialId),...Object.fromEntries([...field.querySelectorAll('[data-answer]')].map(el=>[el.dataset.answer,el.value]))}));
 if(!trials.length||JSON.stringify(trials)===JSON.stringify(session.meta.experiment.postResponses?.trials))return;
 lab.updateResponses(session,trials).then(()=>{if(responseSession===session)$('responseStatus').textContent='回答を端末内に記録しました。刺激・回答CSVと全記録JSONを保存してください。';}).catch(()=>{if(responseSession===session)$('responseStatus').textContent='端末内への退避ができません。回答はメモリー上にあるため、このまま全記録JSONを保存してください。';});
}
$('responseFields').addEventListener('change',saveResponses);
for(const id of ['exportCsv','exportJson','exportEvents','enterExperiment','sessionSelect'])$(id).addEventListener('pointerdown',saveResponses);
for(const id of ['exportCsv','exportJson','exportEvents','enterExperiment'])$(id).addEventListener('click',saveResponses,{capture:true});

// ---- 実験者用：フェーズ表示を3回タップすると出る操作（被験者の通常画面には出さない） ----
let taps=[];
$('phaseLabel').addEventListener('click',()=>{const n=performance.now();taps=[...taps.filter(t=>n-t<900),n];if(taps.length>=3){taps=[];$('opPanel').hidden=!$('opPanel').hidden;}});
$('opSkipNod').addEventListener('click',()=>{if(nod&&!nod.done){nod.done=true;log('nod_skipped',{which:nod.kind});}});
$('opSkipTrial').addEventListener('click',()=>{
 if(!run)return;const now=performance.now();
 if(phase==='stim'){log('operator_skip',{what:'trial'});finishTrial('operator_skip',now);}
 else if(phase==='watch'&&isClosed()&&run.blockIdx>=0){log('operator_skip',{what:'block'});endBlock(now);}
});
