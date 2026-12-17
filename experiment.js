import {lab} from './core.js?v=0.17.0';
import './setup.js?v=0.17.0';   // 0.9.0：V1 用のスタンドの設置補助
import * as ST_OLD from './stimulus.js?v=0.17.0';
import * as PR_OLD from './presets.js?v=0.17.0';
import {equalize,PATTERNS} from './equalize.js?v=0.17.0';   // 0.10.0：画面上の粒の数と速さをパターン間でそろえる（旧の版だけ）
// 0.14.0：刺激の版。新（S-20261216：1 つの点の空間でカメラの動きだけを変える）／旧（0.13.0 のまま）。実験の設定の「刺激の版」で選ぶ
import * as ST_NEW from './stimulus2.js?v=0.17.0';
import * as PR_NEW from './presets2.js?v=0.17.0';
import {v22sCells,v26sCells,v20eCells,cellText,measureTable,PAT2} from './measure2.js?v=0.17.0';
let StimulusRenderer,MODES,motionFactor,REVERSE_AT,loadStore,resolveRole,resolveName,renderCfg,ROLES,dirFor,DIR_LEVELS,screenMetrics,dotCap,presetHash,stimVer='new';
function useStim(v){stimVer=v==='old'?'old':'new';const S=stimVer==='old'?ST_OLD:ST_NEW,P=stimVer==='old'?PR_OLD:PR_NEW;
 ({StimulusRenderer,MODES,motionFactor,REVERSE_AT}=S);({loadStore,resolveRole,resolveName,renderCfg,ROLES,dirFor,DIR_LEVELS,screenMetrics,dotCap,presetHash}=P);}
useStim('new');
const $=id=>document.getElementById(id);
const stage=$('experimentStage');
let run=null,renderer=null,phase='idle',phaseAt=0,lastDraw=0,lastSample=0,valid=false,reason='',deviationSince=null,trial=null,index=0,trialCount=0,starting=false;
const fields=['runMode','taskMode','holdSeconds','threshold','deviation','mode','direction','speed','density','motion','layout','shape','axisR','hub','clearing','dotSize','renderFov','compare','stimSeconds','restSeconds','repeats','useGate','pitchMin','pitchMax','readingText','subjectId','runLabel','syncNod','syncVoice','preSeconds','blockSeconds','v1Set','v2Metric','cvaOn','cvaOff','estL','estK','practice','v2Intro','latinOrder','v2Preset','speakIntro','onsetSec','stimVersion'];
function settings(skipId){
 const c={};for(const id of fields){const el=$(id);c[id]=['number','range'].includes(el.type)?Number(el.value):el.value;}
 for(const id of fields){const el=$(id);if(['number','range'].includes(el.type)&&(!Number.isFinite(c[id])||!el.checkValidity()))throw Error(`${el.parentElement.firstChild.textContent}の入力を確認してください。`);}
 if(c.pitchMin>=c.pitchMax)throw Error('角度範囲の下限は上限より小さくしてください。');
 if(c.runMode==='random'&&c.speed===0&&c.compare==='speed')throw Error('速さを比較するときは、速さを0より大きくしてください。');
 if(c.taskMode==='reading'&&!c.readingText.trim())throw Error('読ませる文章を入力してください。');
 if(c.cvaOff>=c.cvaOn)throw Error('V2 の終了のしきい値は、開始のしきい値より小さくしてください。');
 if(!skipId&&c.runMode==='v2'){if(!c.v2Intro)throw Error('「V2 の前の説明」を選んでください。');if($('subjectCondition').value!=='handheld')throw Error('V2 は手持ちで行います。「端末の条件」を「手持ち」にして、基準を取り直してください。');if(c.taskMode!=='arithmetic')throw Error('V2 の課題は足し算です。');}
 if(!skipId&&c.runMode==='v2'&&c.latinOrder==='auto'&&subjectNumber(c.subjectId)===null)throw Error('被験者IDから番号を取れません。「V2 のブロックの順番」で 0〜5 を選んでください。');
 c.subjectId=c.subjectId.trim();c.runLabel=c.runLabel.trim();
 if(!skipId&&['v1','v2'].includes(c.runMode)){
  if(!/^[A-Za-z0-9_-]{1,16}$/.test(c.subjectId))throw Error('被験者IDを英数字・ハイフン・アンダースコアで入力してください（例：P01）。');
  if(!/^[A-Za-z0-9_-]{0,16}$/.test(c.runLabel))throw Error('何回目かは英数字・ハイフン・アンダースコアで入力してください（例：1）。空欄でもかまいません。');
 }
 return c;
}
function log(type,data={}){lab.log(type,{...data,experimentPhase:phase,trialId:trial?.id??null,experimentStage:run?.stage??null,practice:run?.stage==='practice'});}
function seeded(seed){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
const LEVELS={motion:['const','accel','reverse','osc'],mode:['drum','wheel','stream'],layout:['random','grid'],shape:['cloud','tube'],hub:['up','down'],density:['1','2','3'],clearing:[0,0.55,0.85],speed:[1/3,2/3,1]};
function plan(c,rng){const out=[];for(let r=0;r<c.repeats;r++){const block=[{label:'static',overrides:{speed:0},repeat:r+1}];for(const lv of LEVELS[c.compare]){const o=c.compare==='speed'?{speed:c.speed*lv}:{[c.compare]:lv};if(c.compare==='shape'||c.compare==='hub')o.mode='wheel';block.push({label:`${c.compare}=${c.compare==='speed'?(c.speed*lv).toFixed(0):lv}`,overrides:o,repeat:r+1});}for(let i=block.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[block[i],block[j]]=[block[j],block[i]];}out.push(...block);}return out;}
function shuffle(a,rng){for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function hash(str){let h=2166136261>>>0;for(const ch of str){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)>>>0;}return h>>>0;}
const med=a=>{const x=[...a].sort((p,q)=>p-q),m=x.length>>1;return x.length%2?x[m]:(x[m-1]+x[m])/2;};
// V1：形3×動き方4（前進）12＋後退（等速）3＋ホイール上部1＋静止対照4＝20試行。被験者IDと回から順序を決める。静止が連続しないようにする。
// 0.5.0：短縮（v1Set = short）は 形3×等速（前進）3＋形3×加速（前進）3＋形3×等速（後退）3＋静止対照3＝12試行。ラベルは全部（20試行）と同じ
// 0.7.0：28試行。パターン3×向き2（前に倒れる／起き上がる）×量2（少なめ／多め）×提示2（出現／動き出し）＝24＋静止対照4（ホイール、出現・動き出し×少なめ・多め）。
// 静止が連続しない、同じパターンが3回以上続かない（静止はホイールとして数える）
function planV28(rng){
 const L=[];
 for(const mode of LEVELS.mode)for(const dirLevel of ['fall','rise'])for(const amount of ['low','high'])for(const style of ['appear','onset'])
  L.push({label:`${mode}_${dirLevel}_${amount}_${style}`,overrides:{mode,motion:'const',...(mode==='wheel'?{shape:'tube'}:{})},dirLevel,amount,style});
 for(const style of ['appear','onset'])for(const amount of ['low','high'])
  L.push({label:`static_${style}_${amount}`,overrides:{mode:'wheel',motion:'const',shape:'tube',speed:0},dirLevel:'rise',amount,style,isStatic:true});
 const pat=x=>x.overrides.mode;
 let out,ok=false;
 for(let k=0;k<20000&&!ok;k++){out=shuffle(L.slice(),rng);ok=!out.some((x,i)=>(i&&x.isStatic&&out[i-1].isStatic)||(i>1&&pat(x)===pat(out[i-1])&&pat(x)===pat(out[i-2])));}
 return out.map((x,i)=>({...x,repeat:1,order:i+1}));
}
// 0.10.0：V1 v20。ホイール上部（hub = down）× 向き2 × 提示2 × 量2 ＝ 8、ドラム・ストリーム × 向き2 × 提示2（量は大）＝ 8、
// ホイール下部（hub = up）× 向き2（出現・大）＝ 2、静止 2（大・出現、小・動き出し。ホイール上部の粒、速さ 0）＝ 計 20。
// 静止が続かない、同じパターンが3回続かない（ホイール上部と下部は別。静止はホイール上部として数える）
const PAT_OVER={wheelT:{mode:'wheel',hub:'down',shape:'tube',motion:'const'},wheelB:{mode:'wheel',hub:'up',shape:'tube',motion:'const'},drum:{mode:'drum',motion:'const'},stream:{mode:'stream',motion:'const'}};
function planV20(rng){
 const L=[],add=(pattern,label,dirLevel,amount,style,isStatic=false)=>L.push({label,pattern,overrides:{...PAT_OVER[pattern],...(isStatic?{speed:0}:{})},dirLevel,amount,style,isStatic});
 for(const d of ['fall','rise'])for(const st of ['appear','onset'])for(const a of ['low','high'])add('wheelT',`wheel_${d}_${a}_${st}`,d,a,st);
 for(const m of ['drum','stream'])for(const d of ['fall','rise'])for(const st of ['appear','onset'])add(m,`${m}_${d}_high_${st}`,d,'high',st);
 for(const d of ['fall','rise'])add('wheelB',`wheelB_${d}_high_appear`,d,'high','appear');
 add('wheelT','static_appear_high','rise','high','appear',true);add('wheelT','static_onset_low','rise','low','onset',true);
 const pat=x=>x.pattern;
 let out,ok=false;
 for(let k=0;k<20000&&!ok;k++){out=shuffle(L.slice(),rng);ok=!out.some((x,i)=>(i&&x.isStatic&&out[i-1].isStatic)||(i>1&&pat(x)===pat(out[i-1])&&pat(x)===pat(out[i-2])));}
 return out.map((x,i)=>({...x,repeat:1,order:i+1}));
}
// 0.14.0（刺激の版 S-20261216）：V1 v22s。ホイール上部・ランダム（向き2×量2×提示2）8、ホイール上部・格子（多め・出現、向き2）2、
// ホイール下部（多め・出現、向き2）2、ドラム・ストリーム（多め、向き2×提示2）8、静止 2（#1 の空間で ω = 0：多め・出現、少なめ・動き出し）＝ 22。
// 順番の決まりは v20 と同じ（静止が続かない、同じパターンが 3 回続かない。格子・静止はホイール上部として数える）
// 0.15.0：v26s（ドラム・格子、ストリーム・格子 各 fall／rise を足して 26）。格子は各パターンとして数える（ホイールの格子はホイール上部）
function planV22S(rng){
 const L=v26sCells().map(x=>({...x,overrides:{...PAT2[x.pattern].over,layout:x.layout,motion:'const',...(x.isStatic?{speed:0}:{})}}));
 const pat=x=>x.pattern;
 let out,ok=false;
 for(let k=0;k<20000&&!ok;k++){out=shuffle(L.slice(),rng);ok=!out.some((x,i)=>(i&&x.isStatic&&out[i-1].isStatic)||(i>1&&pat(x)===pat(out[i-1])&&pat(x)===pat(out[i-2])));}
 return out.map((x,i)=>({...x,repeat:1,order:i+1}));
}
// 0.16.0：V1 v20e（出現だけの 20 試行）。静止が続かない、同じパターンが 3 回続かない（ホイール上部と下部は別。格子は各パターン、静止はホイール上部として数える）
function planV20E(rng){
 const L=v20eCells().map(x=>({...x,overrides:{...PAT2[x.pattern].over,layout:x.layout,motion:'const',...(x.isStatic?{speed:0}:{})}}));
 const pat=x=>x.pattern;
 let out,ok=false;
 for(let k=0;k<20000&&!ok;k++){out=shuffle(L.slice(),rng);ok=!out.some((x,i)=>(i&&x.isStatic&&out[i-1].isStatic)||(i>1&&pat(x)===pat(out[i-1])&&pat(x)===pat(out[i-2])));}
 return out.map((x,i)=>({...x,repeat:1,order:i+1}));
}
function planV1(c,rng){
 if(c.v1Set==='v20')return c.stimVersion==='old'?planV20(rng):planV20E(rng);   // 0.16.0：新の刺激は v20e（0.15.0 の v26s は planV22S に残す）
 if(c.v1Set==='v28')return planV28(rng);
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
// 0.6.0：ラテン方格。被験者IDの数字 n から (n − 1) mod 6、取れなければ設定の番号。A = ベクション、B = 静止ドット、C = ドットなし
const LATIN=['ABC','ACB','BAC','BCA','CAB','CBA'],LATIN_KIND={A:'vection',B:'static',C:'none'};
function subjectNumber(id){const m=String(id??'').match(/\d+/);return m?Number(m[0]):null;}
function latinOf(c){
 const n=subjectNumber(c.subjectId),auto=c.latinOrder==='auto'&&n!==null;
 const index=auto?(((n-1)%6)+6)%6:Number(c.latinOrder==='auto'?0:c.latinOrder);
 return {index,order:LATIN[index],kinds:[...LATIN[index]].map(k=>LATIN_KIND[k]),source:auto?'subjectId':'manual',subjectNumber:n,rule:'index = (n - 1) mod 6; orders ABC, ACB, BAC, BCA, CAB, CBA; A = vection, B = static dots, C = no dots'};
}
function blocksV2(c){return latinOf(c).kinds.map((kind,i)=>({kind,index:i+1,seconds:c.blockSeconds}));}
const isPlan=()=>['random','v1'].includes(run.config.runMode);
const isClosed=()=>['adaptive','v2'].includes(run.config.runMode);
// 0.6.0：練習中は V2 でも決まった試行（姿勢で始まらない・終わらない）
const inPractice=()=>run?.stage==='practice';
const planned=()=>inPractice()||isPlan();
const closedLoop=()=>!inPractice()&&isClosed();
const curPlan=()=>inPractice()?run.practicePlan:run.plan;
const curIdx=()=>inPractice()?run.pIndex:index;
const isScripted=()=>['v1','v2'].includes(run.config.runMode);
function adaptiveSpec(){const P=run.presets?.v2?.preset;return run.config.runMode==='v2'?{label:`v2_${run.blockKind}`,overrides:run.blockKind==='vection'?{}:{speed:0},repeat:null,block:run.blockKind,trigger:run.v2Metric,preset:'v2',style:P.style,amount:P.amount,onsetSec:P.onsetSec,isStatic:run.blockKind!=='vection'}:{label:'adaptive',overrides:{},repeat:null};}
function stimCfg(c){return {mode:c.mode,R:c.axisR,hub:c.hub,layout:c.layout,shape:c.shape,density:Number(c.density),dotSize:c.dotSize,fov:c.renderFov,clearing:Number(c.clearing)};}
// 0.6.0：プリセットを使う試行（V1・V2・練習）は、プリセットの形ごとの速さ（絶対値）と動き方のパラメータで決める
let trialPreset=null;
const ramp=(t,tt)=>tt.style==='onset'?Math.min(1,t/Math.max(0.01,tt.onsetSec)):1;   // 0.7.0：動き出しは onsetSec 秒で 0 → 決めた速さ（一定の加速）
const rateOf=(t,tt)=>tt.presetRole&&trialPreset?tt.dir*tt.speedAbs*motionFactor(tt.motion,t,trialPreset.motionParams)*ramp(t,tt):tt.dir*tt.speedFrac*MODES[tt.mode].max*motionFactor(tt.motion,t);
function phaseTo(next,now=performance.now()){phase=next;phaseAt=now;log('phase',{phase:next});}
let felt=false,feltDir=null,sens=null;
function feedback(){return {felt,feltDirection:feltDir,sensation:sens};}
function renderFeedback(){const b=$('feltBtn');b.setAttribute('aria-pressed',String(felt));b.textContent=felt?'消えた':'感じた';const g=$('feltBig');g.setAttribute('aria-pressed',String(felt));$('feltLabel').textContent=felt?'消えた':'感じた';$('feltHint').textContent=felt?'（感じなくなったら押してもよい）':'動いている感じがしたら押す';$('feltPanel').hidden=!felt||!!run?.v20;$('dirFwd').setAttribute('aria-pressed',String(feltDir==='forward'));$('dirBack').setAttribute('aria-pressed',String(feltDir==='backward'));$('sensationValue').textContent=sens===null?'–':String(sens);if(sens===null)$('sensation').value='0';}
function zero(){felt=false;feltDir=null;sens=null;renderFeedback();if(run)log('feedback_reset',feedback());}
const tNow=()=>trial?Number(trial.elapsed.toFixed(3)):null;
$('feltBtn').addEventListener('click',()=>{felt=!felt;if(!felt){feltDir=null;sens=null;}if(felt&&trial&&phase==='stim')trial.feltPressed=true;renderFeedback();if(run)log(felt?'felt_on':'felt_off',{trialT:tNow(),...feedback()});});
let ackT1=0,ackT2=0;
function feltAck(){const b=$('bandBottom');b.classList.add('ack');$('feltAck').hidden=false;clearTimeout(ackT1);clearTimeout(ackT2);ackT1=setTimeout(()=>b.classList.remove('ack'),300);ackT2=setTimeout(()=>{$('feltAck').hidden=true;},900);}   // 0.16.0：押したことが分かる反応
$('feltBig').addEventListener('click',()=>{feltAck();$('feltBtn').click();});   // 0.10.0：下端の帯の大きなボタン（V1 v20）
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
 $('practice').disabled=m!=='v1';for(const id of ['v2Intro','latinOrder','v2Preset'])$(id).disabled=m!=='v2';
 // 0.8.0：V2 は手持ち・足し算に固定
 if(m==='v2'){$('taskMode').value='arithmetic';if(!lab.state().recording)$('subjectCondition').value='handheld';}$('taskMode').disabled=m==='v2';$('v2Note').hidden=m!=='v2';
 // 0.9.2：V1 は固定に自動で決める。V1・V2 では端末の条件と刺激の欄を隠す（刺激はプリセットから取る）
 if(m==='v1'&&!lab.state().recording)$('subjectCondition').value='fixed';
 $('condLabel').hidden=scripted;$('condNote').hidden=!scripted;$('v2IntroLabel').hidden=m!=='v2';$('practiceLabel').hidden=m!=='v1';
 for(const el of document.querySelectorAll('.legacy-stim'))el.hidden=scripted;
}
// 0.10.1：Safari は開き直したときに前の欄の値を戻すことがある（隠した「V1 の試行」が旧い 28 試行に戻り、v20 にならなかった）。
// 画面から選べない欄と、既定を変えた欄は、開くたびに既定に戻す
function resetHidden(){$('v1Set').value='v20';for(const id of ['preSeconds','onsetSec','stimSeconds'])$(id).value=$(id).defaultValue;$('preSeconds').dispatchEvent(new Event('input'));$('stimSeconds').dispatchEvent(new Event('input'));}   // 0.16.0：提示時間も既定（20 秒）に戻す
resetHidden();addEventListener('pageshow',resetHidden);
$('runMode').addEventListener('change',updateMode);updateMode();
function quality(row,c){
 if(!Number.isFinite(row.headDelta))return '顔・IMUを確認してください';
 if(performance.now()-row.t>500)return '計測の更新待ち';
 // 0.10.0：V1 では顔の向き（pitch）の範囲で止めない（試行は 15 秒を必ず出し切る）。V2 は今までどおり
 if(c.useGate==='1'&&c.runMode!=='v1'&&(row.pitch<c.pitchMin||row.pitch>c.pitchMax))return '顔をカメラの正面に近づけてください';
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
 const ds=valid&&closedLoop()?devState(row):null;
 if(ds&&phase==='stim'&&ds.recovered)finishTrial('posture_recovered',performance.now());
 if(valid&&phase==='watch'){
  if(ds&&ds.on){deviationSince??=row.t;if(row.t-deviationSince>=run.config.holdSeconds*1000)startTrial(adaptiveSpec(),performance.now());}
  else deviationSince=null;
 }else if(!valid){deviationSince=null;}
 const sc=run.screen;
 Object.assign(row,{stimulusStyle:trial?.style??null,stimulusAmount:trial?.amount??null,stimulusDirLevel:trial?.dirLevel??null,screenDots:sc?.dots??null,screenCoveragePct:sc?.coveragePct??null,screenMeanSpeedDegS:sc?.meanSpeedDegS??null,screenFlow:sc?.flow??null});
 Object.assign(row,{experimentStage:run.stage,practice:run.stage==='practice',experimentMode:run.config.runMode,v2Metric:run.v2Metric??null,block:run.blockKind??null,blockIndex:run.blockIdx>=0?run.blockIdx+1:null,experimentPhase:phase,trialId:trial?.id??null,stimulusMode:trial?.mode??null,stimulusMotion:trial?.motion??null,stimulusLabel:trial?.label??null,stimulusSpeed:stimLive()?trial.rate:0,stimulusSpeedFrac:stimLive()?trial.speedFrac:0,trialT:phase==='stim'?tNow():null,stimulusPaused:phase==='stim'&&!stimLive(),postureEligible:valid,postureRejectReason:reason,deviationElapsedMs:deviationSince===null?0:Math.max(0,row.t-deviationSince),...feedback()});
});
// 0.10.0：V1 では顔・IMU が取れなくても提示を止めない（15 秒を必ず出し切る。記録の質は解析で判断する）
const stimLive=()=>phase==='stim'&&(valid||!!run?.v1);
function startTrial(spec,now){
 if(spec.preset)return startPresetTrial(spec,now);
 trialPreset=null;
 const c=run.config,eff={...c,...spec.overrides},speedFrac=(spec.overrides.speed!==undefined?spec.overrides.speed:c.speed)/100;
 trial={id:++trialCount,label:spec.label,repeat:spec.repeat,mode:eff.mode,motion:eff.motion,layout:eff.layout,shape:eff.mode==='wheel'?eff.shape:'n/a',density:Number(eff.density),clearing:Number(eff.clearing),R:eff.mode==='wheel'?eff.axisR:eff.mode==='drum'?0:'inf',hub:eff.mode==='wheel'?eff.hub:'n/a',dir:spec.overrides.dir!==undefined?spec.overrides.dir:Number(c.direction),block:spec.block??null,order:spec.order??null,trigger:spec.trigger??null,speedFrac,elapsed:0,rate:0,reversed:false,startRequestedAt:now,firstDrawAt:null,pauseAt:null,pausedMs:0};
 renderer.configure(stimCfg(eff));zero();phaseTo('stim',now);log('stimulus_start',{...trial,units:MODES[eff.mode].unit});deviationSince=null;
}
// 0.6.0：プリセットの試行。条件の違い（形・動き方・向き・カメラ位置、静止は速さ 0）だけを上書きする
// 0.10.0：V1 v20 は、パターン・量ごとに自動で決めた粒の数と速さ（run.eq）を使う
function trialLook(spec){
 const R=run.presets[spec.preset],P=R.preset,o=spec.overrides;
 const mode=o.mode??P.mode,hub=o.hub??P.hub,shape=o.shape??P.shape,amount=spec.amount??'high',layout=o.layout??P.layout;   // 0.14.0：配置も条件で上書きできる（新の版の格子）
 const eq=run.eq&&spec.pattern?run.eq.results[spec.pattern]?.[amount]??null:null;
 return {R,P,o,mode,hub,shape,amount,eq,layout,cfg:renderCfg(P,{mode,hub,shape,amount,...(o.layout?{layout}:{}),...(eq?{count:eq.count,dotMaxPx:dotCap(P,mode)}:{})})};
}
function startPresetTrial(spec,now){
 const {R,P,o,mode,hub,shape,amount,eq,cfg,layout}=trialLook(spec);
 const motion=o.motion??P.motion,scale=o.speed===0?0:1,speedBase=spec.omegaDegS??(eq?eq.speed:(P.speeds[mode]??0));   // 0.17.0：練習の強い刺激だけ ω を指定（spec.omegaDegS）
 const dir=spec.dirLevel?dirFor(spec.dirLevel,mode,hub):o.dir??P.dir;
 trialPreset=P;
 const practice=inPractice(),id=practice?`practice_${run.pIndex+1}${run.pIndex===0&&run.practiceLog.feltRedo?`_redo${run.practiceLog.feltRedo}`:''}`:++trialCount;   // 0.16.0：やり直した練習は practice_1_redo1・_redo2
 trial={id,label:spec.label,repeat:spec.repeat??null,mode,motion,layout,shape:mode==='wheel'?shape:'n/a',density:null,count:cfg.count,clearing:P.clearing,R:mode==='wheel'?P.R:mode==='drum'?0:'inf',hub:mode==='wheel'?hub:'n/a',dir,block:spec.block??null,order:spec.order??null,trigger:spec.trigger??null,
  presetRole:spec.preset,presetName:R.name,presetSource:R.source,presetHash:presetHash(P),cfgHash:presetHash(cfg),speedAbs:scale*speedBase,speedFrac:scale*speedBase/P.max[mode],practice,
  trialIndex:practice?null:id,pattern:spec.pattern??null,equalized:eq?{count:eq.count,speed:eq.speed,targetDots:eq.target.dots,targetSpeedDegS:eq.target.speedDegS}:null,passageId:run.passageNow??null,stimSec:spec.stimSec??(practice&&run.v1?V1_PRACTICE_STIM_SECONDS:run.config.stimSeconds),feltPressed:false,jitter:P.jitter.axis==='none'?null:{...P.jitter},motionParams:{...P.motionParams},
  style:spec.style??null,amount:spec.amount??null,dirLevel:spec.dirLevel??null,dirLevelLabel:spec.dirLevel?DIR_LEVELS[spec.dirLevel]:null,onsetSec:spec.style==='onset'?(spec.onsetSec??(spec.preset?run.presets[spec.preset]?.preset?.onsetSec:null)??run.config.onsetSec):null,   // 0.9.2：V1 はプリセットの加速の時間（調整ページで変える）isStatic:!!spec.isStatic,
  m:{n:0,dots:0,cov:0,deg:0,degN:0,flow:0,sn:0,sdots:0,scov:0,sdeg:0,sdegN:0,dia:0,diaN:0},
  elapsed:0,rate:0,reversed:false,startRequestedAt:now,firstDrawAt:null,pauseAt:null,pausedMs:0};
 // 準備の間に同じ設定で用意してあれば作り直さない（出現の瞬間の処理落ちを避ける）
 if(run.stimVersion==='S-20261216'){const sp=renderer.space,v=Math.abs(scale*speedBase)*Math.PI/180*P.R;   // 0.14.0：新の版の試行の値（ω は °/s、v = ω × R）
  trial.stim2={stimulusVersion:'S-20261216',pattern:spec.pattern??(mode==='wheel'?(hub==='up'?'wheelB':'wheelT'):mode),R:mode==='wheel'?P.R:mode==='drum'?0:'inf',cameraRadiusM:mode==='wheel'?P.R:0,dirLevel:spec.dirLevel??(dir>0?'fall':'rise'),dirSign:dir,layout,amount,densityPerM3:cfg.density,omegaDegS:scale*speedBase,streamSpeedMS:mode==='stream'?Math.round(v*1000)/1000:null,style:spec.style??null,onsetSec:trial.onsetSec,isStatic:!!spec.isStatic};}
 const key=JSON.stringify(cfg);if(run.preparedKey!==key){renderer.configure(cfg);run.preparedKey=key;}
 if(trial.stim2){const sp=renderer.space;Object.assign(trial.stim2,{spaceCount:sp?.count??null,spaceDensity:sp?.density??null,gridSpacingM:sp?.spacing??null,readySec:run.readySec});if(run.v1)trial.readyBaseline=readyBaseline(now);}
 zero();phaseTo('stim',now);log('stimulus_start',{...trial,units:MODES[mode].unit});deviationSince=null;
}
// 0.10.0：試行ごとの記録の質。顔の見失い（irisValid が偽か、フレームが 250 ms 以上来なかった時間の割合）と、カメラ基準の pitch
function trialFace(t0,t1){
 const fr=lab.state().session?.frames??[],xs=[];for(let i=fr.length-1;i>=0&&fr[i].t>=t0;i--)if(fr[i].t<=t1)xs.push(fr[i]);xs.reverse();
 const dur=Math.max(1,t1-t0);let lost=xs.length?xs[0].t-t0:dur;
 for(let i=0;i<xs.length;i++){const next=i+1<xs.length?xs[i+1].t:t1,d=next-xs[i].t;if(!xs[i].irisValid||d>250)lost+=d;}
 const pv=xs.map(x=>x.pitch).filter(Number.isFinite),r1=v=>Math.round(v*10)/10;
 return {faceLostPct:r1(100*Math.min(1,lost/dur)),pitchMin:pv.length?r1(Math.min(...pv)):null,pitchMax:pv.length?r1(Math.max(...pv)):null,pitchMedian:pv.length?r1(med(pv)):null,faceFrames:xs.length};
}
function finishTrial(cause,now){
 if(!trial)return;
 const pausedMs=trial.pausedMs+(trial.pauseAt===null?0:now-trial.pauseAt);
 const m=trial.m,avg=(a,n)=>n?Number((a/n).toFixed(3)):null;
 log('stimulus_end',{cause,screen:trial.m?{frames:m.n,dotsMean:avg(m.dots,m.n),coveragePctMean:avg(m.cov,m.n),meanSpeedDegSMean:avg(m.deg,m.degN),flowMean:avg(m.flow,m.degN),
  ...(run.stimVersion==='S-20261216'?{meanDiameterPxMean:avg(m.dia,m.diaN)}:{}),steadyFrames:m.sn,steadyDotsMean:avg(m.sdots,m.sn),steadyCoveragePctMean:avg(m.scov,m.sn),steadyMeanSpeedDegSMean:avg(m.sdeg,m.sdegN)}:null,trialT:tNow(),durationMs:now-trial.startRequestedAt,pausedMs,eligibleDurationMs:now-trial.startRequestedAt-pausedMs,firstDrawAt:trial.firstDrawAt,...feedback(),...trialFace(trial.startRequestedAt,now),trialIndex:trial.trialIndex??null,feltPressed:!!trial.feltPressed});
 if(inPractice())run.pIndex++;else if(isPlan())index++;
 if(run.v28)startQuestions(now);else phaseTo('rest',now);
}
let taskRng=null,question=null,correct=0,attempts=0;
// 0.8.0：足し算の回答時間（問題を出してから押すまで）と、ブロックごとの正答数・回答時間（刺激の提示中かどうかも分ける）
function taskTally(v,rt){const k=run.blockIdx>=0&&run.blockKind&&run.stage==='main'?run.blockIdx:null;if(k===null)return;const s=run.task[k]??={block:run.blockKind,blockIndex:k+1,answers:0,correct:0,rtSumMs:0,stimAnswers:0,stimCorrect:0,stimRtSumMs:0};s.answers++;s.correct+=v;s.rtSumMs+=rt;if(phase==='stim'){s.stimAnswers++;s.stimCorrect+=v;s.stimRtSumMs+=rt;}}
function taskSummary(k){const s=run.task[k];if(!s)return {answers:0,correct:0,meanRtMs:null,stimAnswers:0,stimCorrect:0,stimMeanRtMs:null};return {answers:s.answers,correct:s.correct,meanRtMs:s.answers?Math.round(s.rtSumMs/s.answers):null,stimAnswers:s.stimAnswers,stimCorrect:s.stimCorrect,stimMeanRtMs:s.stimAnswers?Math.round(s.stimRtSumMs/s.stimAnswers):null};}
function nextQuestion(){const a=1+Math.floor(taskRng()*19),b=1+Math.floor(taskRng()*19);question={a,b,answer:a+b,shownAt:performance.now()};$('question').textContent=`${a} ＋ ${b} ＝ ？`;const opts=[a+b,a+b-1,a+b+2];for(let i=opts.length-1;i>0;i--){let j=Math.floor(taskRng()*(i+1));[opts[i],opts[j]]=[opts[j],opts[i]];}$('answers').replaceChildren(...opts.map(v=>{const btn=document.createElement('button');btn.textContent=v;btn.onclick=()=>{if(!run)return;const rt=Math.round(performance.now()-question.shownAt);attempts++;if(v===question.answer)correct++;taskTally(v===question.answer?1:0,rt);log('task_answer',{...question,response:v,correct:v===question.answer,rtMs:rt,block:run.blockKind??null,blockIndex:run.blockIdx>=0?run.blockIdx+1:null,duringStim:phase==='stim',stage:run.stage});$('taskScore').textContent=`回答 ${attempts} 問`;nextQuestion();};return btn;}));log('task_question',question);}
// ---- うなずき同期（CVAカメラと同じ条件：頭が10°以上下がり、山の半分まで戻ったら検出。時刻は山の時刻） ----
const NOD={drop:10,backFraction:.5,baseWindowMs:1000,recentMs:600,skipFirstMs:1000,downMaxMs:3000};
let nod=null;
// 0.9.3：うなずきを待っている間は大きく案内し、検出したら音と「確認しました」を 2 秒出す（クリアされたか分かるように）
let nodAudio=null,nodOkAt=-1e9;
function nodBeep(){try{nodAudio??=new (window.AudioContext||window.webkitAudioContext)();const a=nodAudio,t=a.currentTime;[[880,0],[1320,.16]].forEach(([f,d])=>{const o=a.createOscillator(),g=a.createGain();o.frequency.value=f;o.connect(g);g.connect(a.destination);g.gain.setValueAtTime(.25,t+d);g.gain.exponentialRampToValueAtTime(.001,t+d+.15);o.start(t+d);o.stop(t+d+.16);});}catch{}}
function nodBannerUpdate(now){const el=$('nodBanner');if(!el)return;const waiting=run&&(phase==='nod_start'||phase==='nod_end')&&!nod?.done,ok=now-nodOkAt<2000;
 el.hidden=!(waiting||ok);el.className=ok?'ok':'';el.textContent=ok?'✓ うなずきを確認しました':(phase==='nod_end'?(run.v1?CUE.endV1:CUE.end):CUE.start)+'（頭を下げて、すぐ戻す）';}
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
   nodOkAt=performance.now();nodBeep();
  log('nod_detected',{which:nod.kind,peakDeg:Number(nod.peak.toFixed(2)),backDeg:Number((nod.peak-v).toFixed(2)),peakT:nod.peakRow.t,peak_wall_ms:lab.wallMs(nod.peakRow.t)});
  }else if(row.t-nod.downAt>NOD.downMaxMs){nod.stage='idle';nod.buf=[];}
 }
}
const CUE={start:'開始：音声の合図で1回うなずいてください',end:'終了：音声の合図で1回うなずいてください',endV1:'終了：大きく1回うなずいてください'};   // 0.17.0：V1 の終わりは CVAカメラの声の合図がないので、合図を待たせない
function cue(which){
 log('sync_cue',{which});
 if(run.config.syncVoice==='1'&&window.speechSynthesis){try{speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance('うなずいてください'));}catch{/* optional */}}
}
function afterReady(now){if(run.seq.length){run.seqIdx=-1;nextStep(now);}else startSync(now);}
function startSync(now){
 run.stage='main';$('taskArea').hidden=false;hideIntro();trial=null;
 // 練習で見本の刺激に切り替えていたら、本番の刺激（V2 はベクションのブロックのプリセット）に戻す
 if(run.presets){const P=run.presets[run.config.runMode==='v2'?'v2':'main'].preset,cfg=renderCfg(P,run.config.runMode==='v2'?{amount:P.amount}:{});renderer.configure(cfg);run.preparedKey=JSON.stringify(cfg);}if(run.config.syncNod==='1'){phaseTo('nod_start',now);nodStart('start');cue('start');}else gotoPre(now);}
function gotoPre(now){if(run.v20)setPassage('pre1');if(run.v20&&run.config.preSeconds>0){showGuide('pre_start',now);return;}if(run.config.preSeconds>0)phaseTo('pre',now);else if(run.v20)showGuide('main_start',now);else startRun(now);}
// 0.10.2：押さずに進む案内。終わったら次へ（pre_start → 静止読書、main_start → 1 試行目、練習の前後 → 次の段階）
function showGuide(key,now){const g=GUIDES[key];run.guide=key;$('guideText').textContent=g.text;$('guidePanel').hidden=false;phaseTo('guide',now);log('guide_shown',{guide:key,text:g.text,seconds:g.seconds});}
function endGuide(now){
 const key=run.guide;run.guide=null;$('guidePanel').hidden=true;
 if(key==='pre_start')phaseTo('pre',now);else if(key==='main_start')startRun(now);else if(key==='felt_coach'||key==='felt_strong')toReady(now);else nextStep(now);
}
function startRun(now){run.stage='main';if(run.v28){toReady(now);return;}if(isPlan())startTrial(run.plan[index],now);else if(isClosed())startBlock(0,now);else phaseTo('watch',now);}
function endScript(now){
 if(isScripted()&&run.config.syncNod==='1'){trial=null;phaseTo('nod_end',now);nodStart('end');cue('end');return false;}
 finish('completed');return true;
}
function startBlock(i,now){
 run.blockIdx=i;const b=run.blocks[i];run.blockKind=b.kind;run.blockStart=now;deviationSince=null;trial=null;
 log('block_start',{block:b.kind,blockIndex:i+1,seconds:b.seconds});phaseTo('watch',now);
}
function endBlock(now){
 const ts=run.config.runMode==='v2'?taskSummary(run.blockIdx):null;if(ts)run.taskSummary.push({block:run.blockKind,blockIndex:run.blockIdx+1,...ts});
 log('block_end',{block:run.blockKind,blockIndex:run.blockIdx+1,task:ts});run.blockKind=null;
 if(run.blockIdx+1>=run.blocks.length){if(run.config.runMode==='v2'){startPost(now);return false;}return endScript(now);}
 trial=null;phaseTo('blockgap',now);return false;
}

// ---- 0.6.0：説明・見本・練習・確認（教示の文は原文のまま。版を教示 ID で記録する） ----
const INSTRUCTIONS={
 'I-20261209':[
  ['これから、画面に点がたくさん流れる映像を見てもらいます。','止まっている電車に乗っているとき、隣の電車が動き出すと、自分の電車が動いたように感じることがあります。'],
  ['このように、実際には動いていないのに、自分が動いているように感じることがあります。','自分の体が動いている、進んでいる、回っている、と感じたら『感じた』を押してください。感じなくなったら、もう一度押してください。'],
  ['感じ方には個人差があり、まったく感じないこともあります。感じなければ押さなくて大丈夫です。正解はありません。','気分が悪くなったら、すぐに下の『中止』を押してください。'],
 ],
// 0.10.0：V1 v20 の説明（新しい質問と画面の配置に合わせた）
 'I-20261213':[
  ['これから、画面に点がたくさん流れる映像を見てもらいます。','止まっている電車に乗っているとき、隣の電車が動き出すと、自分の電車が動いたように感じることがあります。'],
  ['このように、実際には動いていないのに、自分が動いているように感じることがあります。','自分の体が動いている、進んでいる、回っている、と感じたら、画面の右下の『感じた』を押してください。感じなくなったら、もう一度押してください（ボタンは『消えた』になっています）。'],
  ['点が出ている間も出ていない間も、画面の中央の文章を読み続けてください。読み終わったら、最初から読み直してください。','点が動かない回もあります。そのときも同じように読んで、同じように答えてください。'],
  ['点が消えたあと、質問が出ます。ボタンを押して答えてください。時間の制限はありません。','感じ方には個人差があり、まったく感じないこともあります。感じなければ押さなくて大丈夫です。正解はありません。'],
  ['画面の左下に、計測の状態が出ます。赤くなったら、顔がカメラに映るように座り直してください。','気分が悪くなったら、すぐに右上の『中止』を押してください。'],
 ],
// 0.10.2：質問が 1 問ずつになったので 4 ページ目の文を直した
 'I-20261214':[
  ['これから、画面に点がたくさん流れる映像を見てもらいます。','止まっている電車に乗っているとき、隣の電車が動き出すと、自分の電車が動いたように感じることがあります。'],
  ['このように、実際には動いていないのに、自分が動いているように感じることがあります。','自分の体が動いている、進んでいる、回っている、と感じたら、画面の右下の『感じた』を押してください。感じなくなったら、もう一度押してください（ボタンは『消えた』になっています）。'],
  ['点が出ている間も出ていない間も、画面の中央の文章を読み続けてください。読み終わったら、最初から読み直してください。','点が動かない回もあります。そのときも同じように読んで、同じように答えてください。'],
  ['点が消えたあと、質問が 1 つずつ出ます。当てはまるものを押すと、次の質問に進みます。時間の制限はありません。','感じ方には個人差があり、まったく感じないこともあります。感じなければ押さなくて大丈夫です。正解はありません。'],
  ['画面の左下に、計測の状態が出ます。赤くなったら、顔がカメラに映るように座り直してください。','気分が悪くなったら、すぐに右上の『中止』を押してください。'],
 ],
 // 0.16.0：「感じた」が幅いっぱいのボタンになり、押すと反応が出る。休憩が 2 回。計測の状態は下の帯（案。設計担当の確認待ち）
 'I-20261216':[
  ['これから、画面に点がたくさん流れる映像を見てもらいます。','止まっている電車に乗っているとき、隣の電車が動き出すと、自分の電車が動いたように感じることがあります。'],
  ['このように、実際には動いていないのに、自分が動いているように感じることがあります。','自分の体が動いている、進んでいる、回っている、と感じたら、その時点ですぐに、画面の下の『感じた』のボタンを押してください。押すと、ボタンの色が変わって「受け付けました」と出ます。'],
  ['点が出ている間も出ていない間も、画面の中央の文章を読み続けてください。読み終わったら、最初から読み直してください。','点が動かない回もあります。そのときも同じように読んで、同じように答えてください。'],
  ['点が消えたあと、質問が 1 つずつ出ます。当てはまるものを押すと、次の質問に進みます。時間の制限はありません。','感じ方には個人差があり、まったく感じないこともあります。感じなければ押さなくて大丈夫です。正解はありません。'],
  ['途中で 2 回休憩があり、そのときに気分の悪さを聞きます。','画面の下の帯に、計測の状態が出ます。赤くなったら、顔がカメラに映るように座り直してください。','気分が悪くなったら、すぐに右上の『中止』を押してください。'],
 ],
 // 0.16.1：I-20261216 の 5 ページ目の順番を直した（計測の状態 → 休憩 → 気分が悪くなったら）。ほかのページは同じ
 'I-20261217':[
  ['これから、画面に点がたくさん流れる映像を見てもらいます。','止まっている電車に乗っているとき、隣の電車が動き出すと、自分の電車が動いたように感じることがあります。'],
  ['このように、実際には動いていないのに、自分が動いているように感じることがあります。','自分の体が動いている、進んでいる、回っている、と感じたら、その時点ですぐに、画面の下の『感じた』のボタンを押してください。押すと、ボタンの色が変わって「受け付けました」と出ます。'],
  ['点が出ている間も出ていない間も、画面の中央の文章を読み続けてください。読み終わったら、最初から読み直してください。','点が動かない回もあります。そのときも同じように読んで、同じように答えてください。'],
  ['点が消えたあと、質問が 1 つずつ出ます。当てはまるものを押すと、次の質問に進みます。時間の制限はありません。','感じ方には個人差があり、まったく感じないこともあります。感じなければ押さなくて大丈夫です。正解はありません。'],
  ['画面の下の帯に、計測の状態が出ます。赤くなったら、顔がカメラに映るように座り直してください。','途中で 2 回休憩があり、そのときに気分の悪さを聞きます。','気分が悪くなったら、すぐに右上の『中止』を押してください。'],
 ],
 'I-20261209-V2':[
  ['今度は、文章を読み続けてください。','途中で画面に点が出ることがあります。気にせず読み続けてください。','自分が動いているように感じたら、さっきと同じように押してください。'],
 ],
};
const CHECK={question:'練習で、自分が動いているように感じましたか',answers:{felt:'感じた',not_felt:'感じなかった',unsure:'よく分からなかった'}};
const DEMO_SECONDS=20;
// 練習：見本のプリセットで、動く刺激 1 回 → 静止 1 回（全員同じ順番）
const PRACTICE_PLAN=[{label:'practice_moving',overrides:{},preset:'demo'},{label:'practice_static',overrides:{speed:0},preset:'demo'}];
// 0.7.0（28試行の V1）：練習も本番と同じ流れ（出現・多め、提示のあとに質問）
const PRACTICE_PLAN_V28=[{label:'practice_moving',overrides:{},preset:'demo',style:'appear',amount:'high'},{label:'practice_static',overrides:{speed:0},preset:'demo',style:'appear',amount:'high'}];
// 0.10.0：練習も新しい質問で答える。文章は pr1・pr2
const PRACTICE_PLAN_V20=PRACTICE_PLAN_V28.map((x,i)=>({...x,passageId:`pr${i+1}`}));
function introSeq(c){
 const full=['pages:I-20261209','demo','practice','check'];
 if(c.runMode==='v1')return c.practice==='1'?(c.v1Set==='v20'?[c.stimVersion==='old'?'pages:I-20261214':'pages:I-20261217','demo','guide:practice_start','practice','guide:practice_end','check']:full):[];
 if(c.runMode==='v2')return c.v2Intro==='full'?[...full,'pages:I-20261209-V2']:['pages:I-20261209-V2'];
 return [];
}
function usedPresets(c){
 const main=resolveRole('main'),demo=resolveRole('demo'),named=c.v2Preset?resolveName(c.v2Preset):null;
 // 0.8.0：V2 は「V2 用」のプリセット（無ければ本番の基準）。実験者が設定で別のプリセットを選んだときはそれを使う
 const r2=resolveRole('v2'),v2=named?{role:'v2',...named,override:true}:{...r2,role:'v2',note:c.v2Preset?`「${c.v2Preset}」が見つからないので「V2 用」を使用`:r2.fallback?'「V2 用」の指定が無いので本番の基準を使用':null};
 return {main,demo,v2};
}
function demoRate(t){const P=run.presets.demo.preset;return P.dir*(P.speeds[P.mode]??0)*motionFactor(P.motion,t,P.motionParams);}
function say(text){if(run?.config.speakIntro!=='1'||!window.speechSynthesis)return;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='ja-JP';speechSynthesis.speak(u);}catch{/* optional */}}
function hideIntro(){$('introPanel').hidden=true;$('demoCaption').hidden=true;}
const curAttempt=()=>run.practiceLog.attempts[run.practiceLog.attempts.length-1];
function newAttempt(){run.practiceLog.attempts.push({attempt:run.practiceLog.attempts.length+1,pages:[],demo:null,practiceTrials:[],check:null,decision:null});}
function nextStep(now=performance.now()){
 if(run.seqIdx<0&&!run.practiceLog.attempts.length)newAttempt();
 run.seqIdx++;
 const step=run.seq[run.seqIdx];
 hideIntro();trial=null;
 if(step===undefined){log('prelude_end',{attempts:run.practiceLog.attempts.length});startSync(now);return;}
 if(step.startsWith('guide:')){run.stage='intro';$('taskArea').hidden=true;showGuide(step.slice(6),now);}
 else if(step.startsWith('pages:')){run.stage='intro';$('taskArea').hidden=true;phaseTo('intro',now);showPage(step.slice(6),0);}
 else if(step==='demo'){
  const R=run.presets.demo;run.stage='demo';$('taskArea').hidden=true;$('demoCaption').hidden=false;
  renderer.configure(renderCfg(R.preset));run.demoT=0;run.demoRate=0;zero();phaseTo('demo',now);
  curAttempt().demo={presetName:R.name,presetSource:R.source,seconds:DEMO_SECONDS};log('demo_start',{presetName:R.name,presetSource:R.source,seconds:DEMO_SECONDS});
 }
 else if(step==='practice'){run.stage='practice';run.pIndex=0;$('taskArea').hidden=false;log('practice_start',{trials:run.practicePlan.map(x=>x.label)});toReady(now);}
 else if(step==='check'){
  run.stage='check';$('taskArea').hidden=true;phaseTo('check',now);
  run.page={id:'check',shownAt:now};
  $('introText').replaceChildren(Object.assign(document.createElement('p'),{textContent:CHECK.question}));$('introPage').textContent='';
  $('introNav').hidden=true;$('checkButtons').hidden=false;$('checkOp').hidden=true;$('introPanel').hidden=false;say(CHECK.question);
 }
}
function showPage(id,i){
 const pages=INSTRUCTIONS[id],now=performance.now();
 run.page={id,i,shownAt:now};
 $('introText').replaceChildren(...pages[i].map(t=>Object.assign(document.createElement('p'),{textContent:t})));
 $('introPage').textContent=pages.length>1?`${i+1} / ${pages.length}`:'';
 $('introBack').hidden=i===0;$('introNav').hidden=false;$('checkButtons').hidden=true;$('checkOp').hidden=true;$('introPanel').hidden=false;
 log('instruction_page',{instructionId:id,page:i+1,pages:pages.length});say(pages[i].join(''));
}
function leavePage(action){
 const pg=run.page,ms=performance.now()-pg.shownAt;
 const rec={instructionId:pg.id,page:pg.i+1,durationMs:Math.round(ms),action};curAttempt().pages.push(rec);log('instruction_page_leave',rec);
}
$('introNext').addEventListener('click',()=>{
 if(!run||phase!=='intro')return;
 const {id,i}=run.page;leavePage('next');
 if(i+1<INSTRUCTIONS[id].length)showPage(id,i+1);else{log('instruction_done',{instructionId:id});nextStep();}
});
$('introBack').addEventListener('click',()=>{if(!run||phase!=='intro'||run.page.i===0)return;leavePage('back');showPage(run.page.id,run.page.i-1);});
for(const b of $('checkButtons').querySelectorAll('button'))b.addEventListener('click',()=>{
 if(!run||phase!=='check')return;
 const answer=b.dataset.answer,ms=Math.round(performance.now()-run.page.shownAt);
 curAttempt().check={answer,label:CHECK.answers[answer],durationMs:ms};log('practice_check',{question:CHECK.question,answer,label:CHECK.answers[answer],durationMs:ms,attempt:curAttempt().attempt});
 if(answer==='unsure'){$('checkButtons').hidden=true;$('checkOp').hidden=false;say('実験者に声をかけてください');}
 else nextStep();
});
$('opRedo').addEventListener('click',()=>{if(!run||phase!=='check')return;curAttempt().decision='redo';log('practice_check_decision',{decision:'redo'});newAttempt();run.seqIdx=-1;nextStep();});
$('opProceed').addEventListener('click',()=>{if(!run||phase!=='check')return;curAttempt().decision='proceed';log('practice_check_decision',{decision:'proceed'});nextStep();});
// 設定画面：使うプリセットの表示と、V2 のプリセットの選択肢
function refreshPresetUI(){
 const st=loadStore(),names=Object.keys(st.presets).sort(),el=$('v2Preset'),keep=el.value;
 el.replaceChildren(new Option(`本番の基準（${st.roles.main??'組み込みの既定'}）`,''),...names.map(n=>new Option(n,n)));el.value=names.includes(keep)?keep:'';
 $('presetInfo').textContent=`【${stimVer==='new'?'新の版 S-20261216':'旧の版 0.13.0'}】刺激のプリセット：${ROLES.main}＝${st.roles.main??'組み込みの既定'}、${ROLES.demo}＝${st.roles.demo??'組み込みの既定（ストリーム・前進・速め）'}。V1・V2・練習の刺激はプリセットから作ります（形・速さなどの欄は旧モードと「刺激だけ試す」用）。プリセットは「刺激の調整ページ」で作ります。`;
}
refreshPresetUI();addEventListener('focus',refreshPresetUI);addEventListener('pageshow',refreshPresetUI);
$('stimVersion').addEventListener('change',()=>{if(!run){useStim($('stimVersion').value);refreshPresetUI();}});useStim($('stimVersion').value);refreshPresetUI();   // 0.14.0addEventListener('storage',refreshPresetUI);

// ---- 0.7.0：28試行の V1。準備（出現は粒なし・動き出しは止まった粒）→ 提示 → 質問 → 14試行目のあとに休憩と気分の悪さ ----
const QUESTIONS={id:'Q-20261209',q1:{text:'今の映像で、自分が動いている感じはどのくらいでしたか',scale:['まったくない','少し','ある程度','かなり','とても']},
 q2:{text:'文章を読むのに、どのくらい邪魔になりましたか',textArithmetic:'足し算をするのに、どのくらい邪魔になりましたか',scale:['まったくない','少し','かなり','読めなかった']},timeoutSec:15,afterAnswerSec:2};
// 0.10.2（V1 v20）：Q-20261214。1 画面に 1 問、選んだらすぐ次へ。提示中に「感じた」を押した試行は 1 問目を出さない。向きは 4 択。文は原文のまま記録する
// 0.10.3：向きの「上か下へ」を「上へ」「下へ」に分けた（5 択、Q-20261214b）
const QUESTIONS_V20={id:'Q-20261214b',
 presence:{text:'動いている感じはありましたか',options:{during:'見ている間にあった',after:'終わってからあった',none:'なかった'},pressed:'提示中に「感じた」を押した（この問いは出さない）'},
 direction:{text:'どちらに動いている感じでしたか',options:{forward:'前の方へ（前に倒れる・前に進む）',backward:'後ろの方へ（後ろに倒れる・後ろに下がる）',up:'上へ',down:'下へ',unsure:'分からない・途中で変わった'}},
 strength:{text:'動いている感じの強さ',min:0,max:10,ends:['まったく感じない','本当に動いているほど強い']},
 interference:{text:'点の動きは、読むのにどのくらい邪魔でしたか',textArithmetic:'点の動きは、足し算をするのにどのくらい邪魔でしたか',min:0,max:10,ends:['まったく邪魔でない','まったく読めない']},
 rules:{display:'one question per screen; the answer moves to the next question at once; "Back" returns to the previous question and the new answer overwrites',timeLimit:'none',
  fromQ20261214:'vertical (up or down) was split into up and down',
  pressed:'if the felt button was pressed during the presentation, presence = pressed and question 1 is not shown (3 questions)',none:'presence = none: direction and strength are not shown; strength = 0, direction = null (2 questions)',otherwise:'4 questions',
  fromQ20261213:'felt_not_pressed -> during; 7 directions -> 4 (pitch_forward/forward -> forward, pitch_backward/backward -> backward, up -> up, down -> down, other -> unsure)'}};
// 0.10.2：押さずに進む案内（文と秒数を meta に記録する）
const GUIDES={practice_start:{text:'まず練習を 2 回します。本番と同じように、文章を読みながら答えてください。',seconds:4},practice_end:{text:'練習はここまでです。',seconds:3},
 pre_start:{text:'はじめに、点が出ない状態で 20 秒、文章を読んでください。楽な姿勢のままで大丈夫です。',seconds:5},main_start:{text:'それでは始めます。点が出ても、そのまま読み続けてください。',seconds:3},
 felt_coach:{text:'動いている感じがしたら、その時点で下のボタンを押してください。もう一度、練習をします。',seconds:6},   // 0.16.0〜0.16.1 で使った（0.17.0 からは使わない）
 felt_strong:{text:'次は、もう少し動きの強い刺激です。自分が動いているように感じたら、そのときにボタンを押してください。感じなければ、押さなくてかまいません。',seconds:9}};   // 0.17.0：練習の動く試行で押さなかったときの 2 回目の前（押すことを求めない言い方）   // 0.16.0：練習の動く試行で押さなかったとき（最大 2 回）
const BREAK_EVERY_NEW=7,SICK_OFFER=5,PRACTICE_FELT_REDO_MAX=1;   // 0.17.0：練習の 2 回目は 1 回だけ（3 回目はない）。0.16.x は同じ刺激を最大 2 回
// 0.17.0（依頼 2026-12-17、P09 の実験中の本人の提案）：練習の動く試行で押さなかったときの 2 回目は、強いベクションの刺激（P07 で一番強かったストリーム前進、ω 22.5°/s、15 秒）
const PRACTICE_STRONG={version:'PR-20261217',label:'practice_moving_strong',pattern:'stream',dir:'forward',amount:'high',style:'appear',omegaDegS:22.5,stimSeconds:15,guide:'felt_strong'};   // 0.16.0：新の版の V1 は 7 試行ごとに休憩。気分の悪さ 5 以上で「終えてよい」画面（7 以上は今までどおり中止を勧める）
const BREAK_AFTER=14,BREAK_SECONDS=30,SICK_Q='いま、気分の悪さはどのくらいですか（0 まったくない 〜 10 とても悪い）',SICK_CALL=7;
// 0.8.0：V2 の終わりの質問（点に気づいたか・気分の悪さ）。答えるまで次へ進まない
const POST_Q={id:'Q-20261210-V2',noticed:'途中で点が出たとき、気づきましたか',noticedScale:{yes:'はい',no:'いいえ',unsure:'分からない'},sickness:SICK_Q};
function startPost(now){trial=null;run.post={noticed:null,sickness:null,noticedMs:null,sicknessMs:null,shownAt:now};for(const b of $('postPanel').querySelectorAll('button'))b.setAttribute('aria-pressed','false');$('postDone').disabled=true;$('postPanel').hidden=false;phaseTo('post',now);log('post_questions_shown',{questionsId:POST_Q.id});}
function toReady(now){
 const spec=planned()?curPlan()[curIdx()]:null;run.readySpec=spec;trial=null;
 // 次の試行の粒を準備の間に用意しておく（動き出しは止まった粒を見せる）
 if(run.v28&&spec?.preset){const {cfg}=trialLook(spec);const key=JSON.stringify(cfg);if(run.preparedKey!==key){renderer.configure(cfg);run.preparedKey=key;}}
 if(run.v20&&spec?.passageId)setPassage(spec.passageId);   // 0.10.0：文章は準備の 3 秒の始めに切り替える
 phaseTo('ready',now);
}
// 0.10.0：読書の文章（文章集 R-20261213）。0.13.0：本番は 2 本をつなげる（passageId = tXX+tYY、間に空行 1 つ。文章集 R-20261216）
function setPassage(id){if(!run?.passages||run.passageNow===id)return;run.passageNow=id;$('passage').textContent=String(id).split('+').map(k=>run.passages.texts[k]??'').join('\n\n');log('passage_shown',{passageId:id,passagesId:run.passages.id});}
function q20Steps(q){return [...(q.presence==='pressed'?[]:['presence']),...(q.presence==='none'?[]:['direction','strength']),'interference'];}
function showQ20(){
 const q=run.q,Q=QUESTIONS_V20,k=q.cur,steps=q20Steps(q),i=steps.indexOf(k),def=Q[k];
 $('q20Count').textContent=`質問 ${i+1}／${steps.length}`;$('q20Back').hidden=i<=0;
 $('q20Text').textContent=k==='interference'&&run.config.taskMode==='arithmetic'?def.textArithmetic:def.text;
 const box=$('q20Choices');box.className=def.options?'choices one':'scale eleven';box.replaceChildren();
 const vals=def.options?Object.entries(def.options):Array.from({length:11},(_,v)=>[String(v),String(v)]);
 for(const [v,label] of vals){const b=document.createElement('button');b.type='button';b.dataset.v=v;b.textContent=label;b.setAttribute('aria-pressed',String(q[k]!==null&&String(q[k])===v));box.append(b);}
 $('q20Ends').hidden=!def.ends;$('q20Ends').replaceChildren(...(def.ends??[]).map((t,j)=>Object.assign(document.createElement('span'),{textContent:`${j?10:0}：${t}`})));
}
$('q20Choices').addEventListener('click',e=>{
 const b=e.target.closest('button[data-v]');if(!b||!run||phase!=='question'||!run.q||run.q.busy)return;
 const q=run.q,k=q.cur,v=b.dataset.v,now=performance.now();
 q[k]=k==='strength'||k==='interference'?Number(v):v;q[k+'Ms']=Math.round(now-q.shownAt);
 log('question_answer',{question:k,value:q[k],trialId:q.trialId,questionsId:QUESTIONS_V20.id});
 for(const x of $('q20Choices').children)x.setAttribute('aria-pressed',String(x===b));
 const steps=q20Steps(q),next=steps[steps.indexOf(k)+1];q.busy=true;
 setTimeout(()=>{if(!run||run.q!==q)return;q.busy=false;if(next){q.cur=next;showQ20();}else{q.doneAt=performance.now();endQuestions(q.doneAt);}},200);   // 選んだ印を少し見せてから次へ
});
$('q20Back').addEventListener('click',()=>{
 if(!run||phase!=='question'||!run.q||run.q.busy)return;const q=run.q,steps=q20Steps(q),i=steps.indexOf(q.cur);if(i<=0)return;
 q.cur=steps[i-1];q.backCount++;log('question_back',{to:q.cur,trialId:q.trialId});showQ20();
});
function startQuestions(now){
 if(run.v20){
  const pressed=!!trial.feltPressed;
  run.q={trialId:trial.id,label:trial.label,presence:pressed?'pressed':null,direction:null,strength:null,interference:null,presenceMs:null,directionMs:null,strengthMs:null,interferenceMs:null,backCount:0,busy:false,doneAt:null,shownAt:now,cur:pressed?'direction':'presence'};
  showQ20();$('q20Panel').hidden=false;phaseTo('question',now);return;
 }
 run.q={trialId:trial.id,label:trial.label,q1:null,q2:null,q1Ms:null,q2Ms:null,doneAt:null,shownAt:now};
 $('q2Text').textContent=run.config.taskMode==='arithmetic'?QUESTIONS.q2.textArithmetic:QUESTIONS.q2.text;
 for(const b of $('qPanel').querySelectorAll('button'))b.setAttribute('aria-pressed','false');
 $('qPanel').hidden=false;phaseTo('question',now);
}
for(const b of $('qPanel').querySelectorAll('.scale button'))b.addEventListener('click',()=>{
 if(!run||phase!=='question'||!run.q)return;
 const k=b.parentElement.dataset.q,v=Number(b.dataset.v),now=performance.now();
 for(const x of b.parentElement.querySelectorAll('button'))x.setAttribute('aria-pressed',String(x===b));
 run.q[k]=v;run.q[k+'Ms']=Math.round(now-run.q.shownAt);log('question_answer',{question:k,value:v,trialId:run.q.trialId});
 if(run.q.q1!==null&&run.q.q2!==null)run.q.doneAt=now;
});
function endQuestions(now){
 const q=run.q;run.q=null;$('qPanel').hidden=true;$('q20Panel').hidden=true;
 const Q=QUESTIONS_V20,none=q.presence==='none';
 const rec=run.v20?{questionsId:Q.id,trialId:q.trialId,label:q.label,presence:q.presence,presenceLabel:q.presence==='pressed'?Q.presence.pressed:Q.presence.options[q.presence]??null,presenceAsked:q.presence!=='pressed',
  direction:none?null:q.direction,directionLabel:none?null:Q.direction.options[q.direction]??null,strength:none?0:q.strength,interference:q.interference,
  presenceMs:q.presenceMs,directionMs:none?null:q.directionMs,strengthMs:none?null:q.strengthMs,interferenceMs:q.interferenceMs,doneMs:q.doneAt===null?null:Math.round(q.doneAt-q.shownAt),backCount:q.backCount,questionsShown:q20Steps(q).length,timedOut:false,q1:null,q2:null}
  :{questionsId:QUESTIONS.id,trialId:q.trialId,label:q.label,q1:q.q1,q2:q.q2,q1Ms:q.q1Ms,q2Ms:q.q2Ms,timedOut:q.doneAt===null,q2Text:$('q2Text').textContent};
 log('trial_questions',rec);run.answers.push({...rec,practice:inPractice()});
 // 0.16.0：練習の動く試行で「感じた」を押さなかったら、案内を出してその練習をもう 1 回（最大 2 回）
 if(inPractice()&&run.feltCoach&&q.label==='practice_moving'&&trial&&!trial.feltPressed&&run.practiceLog.feltRedo<PRACTICE_FELT_REDO_MAX){
  run.practiceLog.feltRedo++;run.pIndex--;run.practiceLog.notPressed.push(trial.id);
  const base=run.practicePlan[run.pIndex];run.practicePlan[run.pIndex]={...base,label:PRACTICE_STRONG.label,overrides:{...base.overrides,mode:'stream',dir:1},amount:PRACTICE_STRONG.amount,style:PRACTICE_STRONG.style,omegaDegS:PRACTICE_STRONG.omegaDegS,stimSec:PRACTICE_STRONG.stimSeconds};
  log('practice_felt_redo',{redo:run.practiceLog.feltRedo,max:PRACTICE_FELT_REDO_MAX,strong:PRACTICE_STRONG,guide:'felt_strong',text:GUIDES.felt_strong.text});trial=null;showGuide('felt_strong',now);return;}
 // 0.17.0：強い刺激の 2 回目でも押さなかったら、繰り返さずに先へ進む（記録に残す）
 if(inPractice()&&q.label===PRACTICE_STRONG.label&&trial&&!trial.feltPressed){run.practiceLog.notPressed.push(trial.id);run.practiceLog.strongNotPressed=true;log('practice_no_press',{trialId:trial.id,note:'練習の強い刺激でも押さなかった。繰り返さずに進む'});}
 if(inPractice()&&curIdx()>=curPlan().length){trial=null;nextStep(now);return;}
 if(!inPractice()&&run.breakEvery&&index%run.breakEvery===0&&index<run.plan.length&&!run.breaksAt.includes(index)){run.breaksAt.push(index);startBreak(now);return;}   // 0.16.0：7・14 試行目のあと
 if(!inPractice()&&!run.breakEvery&&!run.breakDone&&index===run.breakAfter&&run.plan.length>run.breakAfter){startBreak(now);return;}
 if(!inPractice()&&index>=run.plan.length){trial=null;if(run.v20){startFinalSick(now);return;}endScript(now);return;}
 toReady(now);
}
function startBreak(now){
 trial=null;run.brk={value:null,valueMs:null,decision:null,shownAt:now};
 const sc=$('sickScale');if(!sc.children.length)for(let v=0;v<=10;v++){const b=document.createElement('button');b.textContent=v;b.dataset.v=v;b.addEventListener('click',()=>sickAnswer(v));sc.append(b);}
 for(const b of sc.children)b.setAttribute('aria-pressed','false');
 $('sickOp').hidden=true;$('sickNext').hidden=true;$('breakTitle').textContent='休憩です。';$('breakRemain').textContent=`残り ${run.plan.length-index} 試行`;$('breakPanel').hidden=false;phaseTo('break',now);log('break_start',{afterTrial:run.breakEvery?index:run.breakAfter,breakNo:run.breakEvery?run.breaksAt.length:1,seconds:BREAK_SECONDS,remaining:run.plan.length-index});
}
// 0.10.0（V1 v20）：最後（終了のうなずきの前）にも気分の悪さを聞く。中止の目安 7 は休憩と同じ
function startFinalSick(now){
 trial=null;run.brk={value:null,valueMs:null,decision:null,shownAt:now,when:'final'};
 const sc=$('sickScale');if(!sc.children.length)for(let v=0;v<=10;v++){const b=document.createElement('button');b.textContent=v;b.dataset.v=v;b.addEventListener('click',()=>sickAnswer(v));sc.append(b);}
 for(const b of sc.children)b.setAttribute('aria-pressed','false');
 $('sickOp').hidden=true;$('sickNext').hidden=true;$('breakTitle').textContent='お疲れさまでした。最後に 1 つ答えてください。';$('breakRemain').textContent='';$('breakLeft').textContent='';$('breakPanel').hidden=false;phaseTo('final_sick',now);log('final_sickness_start');
}
function endFinalSick(now){Object.assign(run.sicknessFinal,run.brk);log('final_sickness_end',{value:run.brk.value,decision:run.brk.decision});run.brk=null;$('breakPanel').hidden=true;endScript(now);}
$('sickNext').addEventListener('click',()=>{if(!run?.brk||phase!=='final_sick'||run.brk.value===null)return;endFinalSick(performance.now());});
function sickAnswer(v){
 if(!run||!['break','final_sick'].includes(phase)||!run.brk||run.brk.decision)return;
 for(const b of $('sickScale').children)b.setAttribute('aria-pressed',String(Number(b.dataset.v)===v));
 run.brk.value=v;run.brk.valueMs=Math.round(performance.now()-run.brk.shownAt);log('sickness_rating',{value:v,question:SICK_Q,durationMs:run.brk.valueMs,when:phase==='final_sick'?'final':'break'});
 const th=phase==='break'&&run.sickOffer?run.sickOffer:SICK_CALL;   // 0.16.0：休憩では 5 以上で「終えてよい」、7 以上は実験者を呼ぶ（中止を勧める）
 $('sickOpText').textContent=v>=SICK_CALL?'実験者を呼んでください':'ここで終わりにしても大丈夫です。続けるか、終えるかを選んでください。';
 $('sickOp').hidden=v<th;if(phase==='final_sick')$('sickNext').hidden=v>=SICK_CALL;
}
function updateBreak(now){
 const b=run.brk,left=Math.max(0,BREAK_SECONDS-(now-phaseAt)/1000);
 $('breakLeft').textContent=left>0?`あと ${Math.ceil(left)} 秒`:(b.value===null?'答えてから次へ進みます':'');
 if(left<=0&&b.value!==null&&(b.value<(run.sickOffer??SICK_CALL)||b.decision==='continue'))endBreak(now);
}
// 0.8.0：V2 の終わりの質問のボタン
for(let v=0;v<=10;v++){const b=document.createElement('button');b.textContent=v;b.dataset.v=String(v);$('postSick').append(b);}
for(const b of $('postPanel').querySelectorAll('.scale button'))b.addEventListener('click',()=>{
 if(!run||phase!=='post'||!run.post)return;
 const k=b.parentElement.dataset.p,v=k==='sickness'?Number(b.dataset.v):b.dataset.v,now=performance.now();
 for(const x of b.parentElement.querySelectorAll('button'))x.setAttribute('aria-pressed',String(x===b));
 run.post[k]=v;run.post[k+'Ms']=Math.round(now-run.post.shownAt);log('post_answer',{question:k,value:v});
 $('postDone').disabled=run.post.noticed===null||run.post.sickness===null;
});
$('postDone').addEventListener('click',()=>{
 if(!run||phase!=='post'||!run.post||run.post.noticed===null||run.post.sickness===null)return;
 const p=run.post,rec={questionsId:POST_Q.id,noticed:p.noticed,noticedLabel:POST_Q.noticedScale[p.noticed],sickness:p.sickness,noticedMs:p.noticedMs,sicknessMs:p.sicknessMs,texts:{noticed:POST_Q.noticed,sickness:POST_Q.sickness}};
 log('post_questions',rec);run.postAnswers=rec;run.post=null;$('postPanel').hidden=true;
 const meta=lab.state().session?.meta.experiment;if(meta){meta.postAnswers=rec;meta.taskSummary=run.taskSummary;}
 endScript(performance.now());
});
function endBreak(now){run.breakDone=true;Object.assign(run.sickness,run.brk);if(run.breakEvery)run.sicknessBreaks.push({afterTrial:index,...run.brk});log('break_end',{value:run.brk.value,decision:run.brk.decision});run.brk=null;$('breakPanel').hidden=true;toReady(now);}
$('sickContinue').addEventListener('click',()=>{if(!run?.brk)return;run.brk.decision='continue';log('sickness_decision',{decision:'continue',value:run.brk.value});if(phase==='final_sick')endFinalSick(performance.now());});
$('sickStop').addEventListener('click',()=>{if(!run?.brk)return;run.brk.decision='stop';log('sickness_decision',{decision:'stop',value:run.brk.value});Object.assign(phase==='final_sick'?run.sicknessFinal:run.sickness,run.brk);finish('sickness_stop');});
async function begin(){
 if(run||starting)return;
 const state=lab.state();if(!state.running||!Number.isFinite(state.baseline?.head)){ $('experimentMessage').textContent='カメラ・IMUを開始して、頭部角度の基準を取得してください。';return;}
 let c;try{c=settings();}catch(e){$('experimentMessage').textContent=e.message;return;}
 if(!state.latest||quality(state.latest,c)){$('experimentMessage').textContent='顔とIMUを確認し、設定した角度範囲内に入ってから開始してください。';return;}
 if(!(await lab.saveGuard()))return;   // 0.13.0：前の回が未保存なら止める
 if(run||starting)return;
 useStim(c.stimVersion);const neo=stimVer==='new';   // 0.14.0：刺激の版
 starting=true;$('enterExperiment').disabled=true;
 try{
  // 0.10.0：V1 v20 の文章集（記録を始める前に読み込む）
  const v20=c.runMode==='v1'&&c.v1Set==='v20';let passages=null;
  const PASSAGES_URL=neo?PASSAGES_URL_NEW:PASSAGES_URL_OLD;
  if(v20){try{const d=await fetch(PASSAGES_URL,{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error(r.status);return r.json();});passages={id:d.id,file:PASSAGES_URL.split('?')[0],texts:d.passages};}catch(e){throw Error(`文章集を読み込めませんでした（${e.message}）。通信を確認してください。`);}}
  await lab.startRecording();if(!lab.state().recording)throw Error('記録を開始できません。上の状態表示を確認してください。');
  const scripted=['v1','v2'].includes(c.runMode);
  const seed=scripted?hash(`${c.subjectId}|${c.runLabel}`):crypto.getRandomValues(new Uint32Array(1))[0],rng=seeded(seed);
  nod=null;
  const presets=scripted?usedPresets(c):null;
  const plan0=(c.runMode==='random'?plan(c,rng):c.runMode==='v1'?planV1(c,rng):[]).map(x=>scripted?{...x,preset:'main'}:x);
  // 0.10.0：試行の文章は t01〜t32 から seed で選んで並べる（同じ記録で同じ文章を使わない）
  if(v20){const ids=shuffle(Object.keys(passages.texts).filter(k=>/^t\d+$/.test(k)).sort(),seeded(seed^0x2545f491));const per=neo&&c.runMode==='v1'?1:2;if(ids.length<per*plan0.length)throw Error('文章集の文章が足りません。');plan0.forEach((x,i)=>{x.passageId=per===1?ids[i]:`${ids[2*i]}+${ids[2*i+1]}`;});}   // 0.16.0：新の版は提示 20 秒なので 1 試行 1 本   // 0.13.0：提示 30 秒のため 1 試行に 2 本（t01〜t42、重複なし）
  run={config:c,seed,seedRule:'FNV-1a(subjectId|runLabel)。0.12.0 から回の欄をなくしたので runLabel は空（＝被験者IDだけで決まる。中断して始め直しても同じ順番）',plan:plan0,v1:c.runMode==='v1',v20,passages,passageNow:null,eq:null,stimVersion:neo?'S-20261216':'0.13.0',readySec:neo&&c.runMode==='v1'?READY_SEC_NEW:3,breakAfter:v20?(neo&&c.runMode==='v1'?BREAK_EVERY_NEW:10):BREAK_AFTER,breakEvery:v20&&neo&&c.runMode==='v1'?BREAK_EVERY_NEW:null,breaksAt:[],sicknessBreaks:[],sickOffer:v20&&neo&&c.runMode==='v1'?SICK_OFFER:null,feltCoach:v20&&neo&&c.runMode==='v1',sicknessFinal:{},blocks:c.runMode==='v2'?blocksV2(c):[],latin:c.runMode==='v2'?latinOf(c):null,
   presets,stage:'ready',seq:scripted?introSeq(c):[],seqIdx:-1,practicePlan:(v20?PRACTICE_PLAN_V20:c.runMode==='v1'&&c.v1Set==='v28'?PRACTICE_PLAN_V28:PRACTICE_PLAN).map(x=>({...x})),v28:c.runMode==='v1'&&['v28','v20'].includes(c.v1Set),preparedKey:null,readySpec:null,q:null,brk:null,breakDone:false,answers:[],sickness:{},task:{},taskSummary:[],post:null,postAnswers:null,drawStat:{n:0,sumMs:0,over25:0,over50:0,maxMs:0},pIndex:0,demoT:0,demoRate:0,
   practiceLog:{instructionIds:scripted?[...new Set(introSeq(c).filter(x=>x.startsWith('pages:')).map(x=>x.slice(6)))]:[],texts:scripted?Object.fromEntries(introSeq(c).filter(x=>x.startsWith('pages:')).map(x=>[x.slice(6),INSTRUCTIONS[x.slice(6)]])):{},demoSeconds:DEMO_SECONDS,attempts:[],feltRedo:0,notPressed:[],strongNotPressed:false,version:v20&&neo&&c.runMode==='v1'?PRACTICE_STRONG.version:null},blockIdx:-1,blockKind:null,blockStart:0,first:true,startedAt:performance.now(),
   v2Metric:c.runMode!=='v2'?null:c.v2Metric==='cva'&&state.baseline?.est?'cva':'head',v2Rule:c.runMode!=='v2'?null:{requested:c.v2Metric,fallback:c.v2Metric==='cva'&&!state.baseline?.est?'推定の基準を作れなかったので、頭の傾きで判定':null,onDeg:-c.cvaOn,offDeg:-c.cvaOff,holdSeconds:c.holdSeconds,cva0Deg:state.session?.meta.estimate?.cva0Deg??null,headThresholdDeg:c.threshold}};
  lab.state().session.meta.online=window.__vectionOnline?JSON.parse(JSON.stringify(window.__vectionOnline)):null;
  lab.state().session.meta.experiment={...run,passages:passages?{id:passages.id,file:passages.file}:null,questionsV20:v20?QUESTIONS_V20:null,guides:v20?GUIDES:null,presetHashes:presets?Object.fromEntries(Object.entries(presets).map(([k,R])=>[k,presetHash(R.preset)])):null,version:'0.17.0',fovDeg:neo&&presets?presets.main.preset.fov:null,readySeconds:neo&&c.runMode==='v1'?READY_SEC_NEW:3,stimulusVersion:neo?'S-20261216':'0.13.0',stimulusVersionNote:neo?'new stimulus: one periodic dot space, only the camera motion differs (stimulus2.js, presets2.js)':'old stimulus of 0.13.0 (stimulus.js, presets.js, equalize.js; git tag v0.13.0)',v2Design:c.runMode==='v2'?{v1Participated:c.v2Intro==='v2only'?'yes':'no',device:'handheld',metric:'②k (cvaHand = cva0 − k × Δh)',task:'arithmetic',preset:{name:presets.v2.name,source:presets.v2.source,mode:presets.v2.preset.mode,dir:presets.v2.preset.dir,dirLevel:dirFor('fall',presets.v2.preset.mode,presets.v2.preset.hub)===presets.v2.preset.dir?'fall':'rise',amount:presets.v2.preset.amount,style:presets.v2.preset.style,onsetSec:presets.v2.preset.onsetSec},blocks:{vection:'preset as is',static:'same dots, speed 0',none:'no dots'},style:{appear:'no dots outside a presentation; dots appear when the posture rule fires (static block: stationary dots)',onset:'stationary dots shown throughout the block; when the posture rule fires the vection block ramps 0 -> speed over onsetSec, the static block stays still'},questions:'no per-trial questions; post: noticed dots (yes/no/unsure) + sickness 0-10'}:null,v1Design:v20?{set:'v20',trials:20,factors:{pattern:{wheelT:'wheel, camera on the top of the tire (hub = down), tube',wheelB:'wheel, camera on the bottom (hub = up), tube',drum:'drum',stream:'stream'},dirLevel:DIR_LEVELS,amount:{low:'screenDots.low',high:'screenDots.high'},style:{appear:'no dots during the 3 s ready; moving dots appear at full speed at onset',onset:'static dots during the 3 s ready; speed ramps 0 -> full over onsetSec, then constant'}},
  cells:{wheelT:'2 dir x 2 style x 2 amount = 8',drumStream:'2 patterns x 2 dir x 2 style, amount high = 8',wheelB:'2 dir, appear, high = 2',statics:'2: high + appear, low + onset (wheelT dots, speed 0)'},
  order:'seeded shuffle; no adjacent statics; no pattern 3 times in a row (wheelT and wheelB are different patterns; statics count as wheelT)',equalize:'per pattern x amount, count and speed are scaled so that dots on screen and mean screen speed are within 10% of screenDots / screenSpeedDegS (meta.experiment.equalize)',
  passages:'two passages per main trial joined by one blank line (t01-t42, seeded, no repeats; passageId = "tXX+tYY"), switched at the start of the 3 s ready; pre1 for the still reading; pr1/pr2 for practice (one each) (0.13.0; before: one passage per trial, t01-t32)',passagesId:passages?.id??null,practiceStimSeconds:V1_PRACTICE_STIM_SECONDS,gate:'V1 does not stop trials by pitch; stimSeconds always presented; stimulus_end has faceLostPct and pitch min/max/median',
  stimSeconds:c.stimSeconds,onsetSec:c.onsetSec,questions:QUESTIONS_V20,guides:GUIDES,instructions:c.practice==='1'?'I-20261214':null,break:{afterTrial:10,seconds:BREAK_SECONDS,question:SICK_Q,callAt:SICK_CALL,final:'sickness asked again before the end nod'}}
  :c.runMode==='v1'&&c.v1Set==='v28'?{set:'v28',factors:{pattern:['drum','wheel','stream'],dirLevel:DIR_LEVELS,amount:{low:'counts[pattern].low',high:'counts[pattern].high'},style:{appear:'no dots during the 3 s ready; moving dots appear at full speed at onset',onset:'static dots during the 3 s ready; speed ramps 0 -> full over onsetSec, then constant'}},statics:'4 x wheel tube, speed 0: appear/onset x low/high',order:'seeded shuffle; no adjacent statics; no pattern 3 times in a row (statics count as wheel)',wheelShape:'tube (fixed)',stimSeconds:c.stimSeconds,onsetSec:c.onsetSec,questions:QUESTIONS,break:{afterTrial:BREAK_AFTER,seconds:BREAK_SECONDS,question:SICK_Q,callAt:SICK_CALL}}:null,scriptDesign:'V1 v28 (0.7.0): see v1Design. Before V1 (practice = 1) and before V2 when v2Intro = full: instructions I-20261209 (3 pages, Next/Back) -> demo 20 s (demo preset, no text) -> 2 practice trials (demo preset moving, then static; practice = true, trialId practice_1/2) -> check question; V2 adds page I-20261209-V2. All of this happens before the start nod. Stimuli of V1/V2/practice come from presets (meta.experiment.presets): V1 overrides only shape/motion/direction/hub (static = speed 0) on the main preset. V1: seeded shuffle of 20 trials (12 shape x motion forward, 3 backward const, 1 wheel hub-down, 4 static) or, with v1Set = short, 12 trials (3 shapes x const/accel forward, 3 backward const, 3 static), no adjacent statics. V2: 3 posture-triggered blocks (vection/static/none) in Latin-square order (meta.experiment.latin). seed = FNV-1a(subjectId|runLabel); from 0.12.0 runLabel is always empty, so seed = FNV-1a(subjectId|) and a restarted V1 gets the same order',syncDesign:'start/end nod on headDelta (drop>=10deg, back to 0.5 of peak, time = peak); wall_ms = clock.dateNowMs + (t - clock.perfNowMs)',feedbackScale:{felt:'tap 感じた when self-motion is felt, tap again (消えた) when it disappears; absent = not felt',feltDirection:'forward/backward self-motion, optional',sensation:'0 weak, 100 strongest self-motion feeling, null = not rated; unsigned intensity only'},stimulusModel:'static random 3D dots, camera orbits rotation axis offset R: drum R=0, wheel finite R, stream R=inf',postResponseTiming:'retrospective per-trial directions and perceived body movement after experiment',adaptiveStopRule:'V2 with v2Metric = cva: start when cvaDelta (cvaEstSmooth - cva0) <= -cvaOn for holdSeconds, stop when cvaDelta > -cvaOff; v2Metric = head (and the old adaptive mode): valid headDelta returns within the configured threshold; no fixed stimulus duration',presentationTiming:'requestAnimationFrame software times, not measured photon onset',randomization:'LCG seed, shuffled 7-condition blocks',postureMetric:'head inclination relative to baseline, not anatomical CVA'};
  document.body.classList.add('in-experiment');stage.classList.toggle('layout2',v20);stage.hidden=false;stage.classList.toggle('no-intensity',run.v28);
  $('passage').textContent=c.readingText;if(v20){run.passageNow=null;setPassage('pre1');}$('readingPanel').hidden=c.taskMode!=='reading';$('arithmeticPanel').hidden=c.taskMode!=='arithmetic';
  const look=scripted?(c.runMode==='v2'?presets.v2:presets.main).preset:null;
  renderer=new StimulusRenderer($('stimulus'),scripted?renderCfg(look,c.runMode==='v2'?{amount:look.amount}:{}):stimCfg(c),seed^0x9e3779b9);
  // 0.10.0：画面上の粒の数と平均の速さを、パターン・量ごとに目標へそろえる（描かずに計算。使う組だけ）
  if(v20&&neo&&c.runMode==='v1'){   // 0.14.0：新の版はそろえない。22 試行の条件の画面上の量を 1 秒ぶん測って meta に入れる（論文の表）
   const P=presets.main.preset,mt=measureTable(P,{W:renderer.W,H:renderer.H},(seed^0x9e3779b9)>>>0),E=lab.state().session.meta.experiment;
   E.screenTable=mt;log('screen_table',mt);
   E.space={seed:(seed^0x9e3779b9)>>>0,B:2*P.far,periodic:'relative position wrapped into [-B/2, B/2) per axis; B = 2 x far',layout:P.layout,densities:{...P.densities},gridSpacing:{high:Math.cbrt(1/P.densities.high),low:Math.cbrt(1/P.densities.low),note:'requested a = rho^(-1/3); actual spacing = B / round(B / a), see stimulus_start.stim2.gridSpacingM'},randomSubset:'low-density random space = first N_low points of the high-density sequence (same seed)'};
   E.camera={omegaDegS:P.omega,R:P.R,streamSpeedMS:Math.round(P.omega*Math.PI/180*P.R*1000)/1000,far:P.far,near:P.near,fovDeg:P.fov,dmaxMm:P.dmaxMm,d0:P.d0,pxPerCm:P.pxPerCm,dmaxPx:P.dmaxMm/10*P.pxPerCm,clearing:P.clearing,
    axis:'x (left-right) through the origin',signs:'omega > 0 = fall (camera orientation pitches forward); stream: forward. Same sign for all patterns (dirFor(level) = fall ? +1 : -1)',
    patterns:{drum:'camera on the axis, pitches in place',wheelT:'camera R above the axis, rotates with the wheel (fall: pitches forward and moves forward)',wheelB:'camera R below the axis, same rotation (fall: pitches forward and moves backward)',stream:'camera faces forward, moves straight at v = omega x R'},
    opacity:'(1 - d / far) x smoothstep-free ramp (zc - near) / 0.5 x central clearing',size:'screen diameter = min(Dmax, Dmax x d0 / d)',
    dirCheck:'vertical screen flow matches 0.13.0 dirFor for all patterns; the radial component of the wheels is opposite to 0.13.0 (0.13.0 wheel top was a vertical mirror of the bottom)'};
   Object.assign(E.v1Design,{set:'v20e',trials:20,stimulusVersion:'S-20261216',decided:'2026-12-16 21:05: V1 decides what to show (pattern, layout, amount); how to show it (appear / onset) is left to V2',
    style:'appear for every trial (fixed): no dots during the 5 s ready, then the dots appear and move at full omega',
    cells:{wheelTRandom:'2 dir x 2 amount = 4',wheelTGrid:'2 dir x 2 amount = 4',wheelB:'random, 2 dir, high = 2',drum:'random + grid, 2 dir, high = 4',stream:'random + grid, 2 dir, high = 4',statics:'2: wheelT dots, omega = 0, random high + grid high'},
    cellList:v20eCells().map(x=>({label:x.label,pattern:x.pattern,layout:x.layout,dirLevel:x.dirLevel,amount:x.amount,style:x.style,isStatic:x.isStatic,text:cellText(x)})),
    order:'seeded shuffle; no adjacent statics; no pattern 3 times in a row (wheelT and wheelB differ; grid counts as its own pattern; statics count as wheelT)',equalize:'none (screen quantities are measured and recorded: meta.experiment.screenTable, stimulus_end.screen)',
    stimSeconds:c.stimSeconds,practiceStimSeconds:V1_PRACTICE_STIM_SECONDS,omegaDegS:P.omega,streamSpeedMS:Math.round(P.omega*Math.PI/180*P.R*1000)/1000,
    passages:'one passage per main trial (t01-t52, R-20261218, seeded, no repeats; 20 s presentation); pre1 for the still reading; pr1/pr2 for practice',passagesId:passages?.id??null,
    break:{every:BREAK_EVERY_NEW,afterTrials:Array.from({length:Math.floor((plan0.length-1)/BREAK_EVERY_NEW)},(_,k)=>(k+1)*BREAK_EVERY_NEW),seconds:BREAK_SECONDS,question:SICK_Q,offerEndAt:SICK_OFFER,offerEndText:'ここで終わりにしても大丈夫です。続けるか、終えるかを選んでください。',callAt:SICK_CALL,final:'sickness asked again before the end nod (call at 7)',record:'meta.experiment.sicknessBreaks (one per break), break_start.afterTrial'},
    fovDeg:P.fov,cameraR:P.R,clearing:P.clearing,
    feltButton:'full-width button in the bottom band with the hint "動いている感じがしたら押す"; on press the band turns blue for 0.3 s and "受け付けました" is shown; "消えた" (second press) is optional and not stressed',
    practice:'stream forward (high, appear, 15 s) + static (high, appear); if the moving practice trial had no felt press, the guide felt_strong is shown and a stronger stimulus is shown once (label practice_moving_strong: stream forward, high, omega 22.5 deg/s, 15 s; practiceLog.feltRedo = 1). If that is not pressed either, no more repeats (practiceLog.strongNotPressed, event practice_no_press). 0.16.0-0.16.1: the same stimulus was repeated with guide felt_coach (max 2 times)',practiceVersion:PRACTICE_STRONG.version,endNod:{text:CUE.endV1,since:'0.17.0',note:'V1 の終わりは音声の合図を待たせない。頷きを検出したら終了（今と同じ）。CVAカメラは記録を続け、ベクションアプリが終了したあとに止める'},practiceStrong:{...PRACTICE_STRONG,guideText:'see guides.felt_strong'},demo:'stream forward',instructions:c.practice==='1'?'I-20261217':null,
    readySeconds:READY_SEC_NEW,ready:'no dots for 5 s (all trials appear; practice too)',
    readyBaseline:`per trial head baseline = median of valid frames in the last ${READY_SEC_NEW-READY_BASE_SKIP_SEC} s of the ${READY_SEC_NEW} s ready (first ${READY_BASE_SKIP_SEC} s skipped); stimulus_start.readyBaseline`,
    history:'0.14.0 v22s (22 trials, 30 s) -> 0.15.0 v26s (26 trials, 30 s) -> 0.16.0 v20e (20 trials, appear only, 20 s, omega 15, break every 7)'});
  }
  else if(v20){run.eq=equalize(presets.main.preset,{size:{W:renderer.W,H:renderer.H},seed:seed^0x9e3779b9,combos:[['wheelT','low'],['wheelT','high'],['wheelB','high'],['drum','high'],['stream','high']]});lab.state().session.meta.experiment.equalize=run.eq;log('equalize',run.eq);}
  // 文字との重ね方・文章の大きさは本番の基準（V2 は V2 用）のプリセットに合わせる（旧モードは従来どおり）
  $('stimulus').style.mixBlendMode=scripted&&look.blend==='normal'?'normal':'';$('passage').style.fontSize=scripted?look.text.sizePx+'px':'';index=0;trialCount=0;trial=null;deviationSince=null;valid=true;reason='';zero();correct=0;attempts=0;taskRng=seeded(seed^0x85ebca6b);
  if(c.taskMode==='arithmetic')nextQuestion();
  phaseTo('ready');log('experiment_start',{config:c,seed,subject:lab.state().session.meta.subject});if(scripted)log('script_plan',{plan:run.plan.map(p=>p.label),blocks:run.blocks.map(b=>b.kind)});lab.checkpoint();lastDraw=performance.now();lastSample=lastDraw;requestAnimationFrame(draw);
 }catch(e){if(run)finish('start_error');else if(lab.state().recording)lab.endRecord('experiment_start_error');$('experimentMessage').textContent=e.message;stage.hidden=true;document.body.classList.remove('in-experiment');}
 finally{starting=false;}
}
const PASSAGES_URL_OLD='passages_R-20261216.json?v=0.17.0';   // 0.13.0：R-20261216（t33〜t42 を足した）。旧の版はこのまま
const PASSAGES_URL_NEW='passages_R-20261218.json?v=0.17.0';   // 0.15.0：26 試行 × 2 本 = 52 本（t45〜t52 を足した、本人の確認待ち）
// 0.14.0：新の版（22 試行 × 2 本 = 44 本）。R-20261216 に t43・t44 を足した（下書き、本人の確認待ち）
const V1_PRACTICE_STIM_SECONDS=15;
// 0.14.0（追加 16:50）：新の版の V1 の準備（出現は点なし、動き出しは止まった点）は 5 秒。試行ごとの頭の傾きの基準は、準備の終わりの 4 秒（始めの 1 秒を除く）の中央値
const READY_SEC_NEW=5,READY_BASE_SKIP_SEC=1;
function readyBaseline(now){
 const fr=lab.state().session?.frames??[],t0=now-(run.readySec-READY_BASE_SKIP_SEC)*1000,xs=[];
 for(let i=fr.length-1;i>=0&&fr[i].t>=t0;i--)if(fr[i].t<=now&&fr[i].irisValid)xs.push(fr[i]);
 const md=k=>{const v=xs.map(x=>x[k]).filter(Number.isFinite);return v.length?Math.round(med(v)*100)/100:null;};
 return {rule:`median over valid frames in the last ${run.readySec-READY_BASE_SKIP_SEC} s of the ${run.readySec} s ready (first ${READY_BASE_SKIP_SEC} s skipped)`,windowSec:[READY_BASE_SKIP_SEC,run.readySec],frames:xs.length,
  headInclination:md('headInclination'),headDelta:md('headDelta'),pitch:md('pitch'),cvaEstSmooth:md('cvaEstSmooth'),distanceCm:md('distanceCm')};
}   // 0.13.0：V1 の練習の提示は 15 秒のまま（本番は提示時間の欄、既定 30 秒）
const PHASE_LABEL={guide:'',final_sick:'質問',post:'質問',question:'質問',break:'休憩',intro:'説明',demo:'見本',check:'確認',ready:'準備・静止',nod_start:'うなずきの合図を待っています',nod_end:'終了：うなずきの合図を待っています',pre:'文章を読み続けてください',watch:'文章を読み続けてください',stim:'文章を読み続けてください',rest:'休憩',blockgap:'休憩'};
function draw(now){
 if(!run)return;
 if(!lab.state().recording){finish('recording_stopped',false);return;}
 const row=lab.state().latest;
 reason=row?quality(row,run.config):'顔・IMUを確認してください';valid=!reason;
 const planned_=planned(),closed=closedLoop();
 if(!valid){
  deviationSince=null;
  if(phase==='stim'&&planned_&&!run.v1)finishTrial('tracking_invalid',now);   // 0.10.0：V1 では打ち切らない
  if(phase==='ready'||(phase==='pre'&&!run.v1))phaseAt=now;   // 0.10.0：V1 の静止読書はやり直さない（準備の 3 秒だけ待たせる）
 }
 if(phase==='ready'&&valid&&now-phaseAt>=(run.first?3:run.readySec)*1000){   // 0.14.0：新の版の V1 は準備 5 秒（試行と練習）。最初の準備は 3 秒のまま
  if(run.first){run.first=false;if(isScripted())afterReady(now);else if(planned_)startTrial(run.plan[index],now);else phaseTo('watch',now);}
  else if(planned_)startTrial(curPlan()[curIdx()],now);else phaseTo('watch',now);
 }
 else if(phase==='demo'&&now-phaseAt>=DEMO_SECONDS*1000){log('demo_end',{seconds:DEMO_SECONDS});nextStep(now);}
 else if(phase==='nod_start'&&nod?.done)gotoPre(now);
 else if(phase==='nod_end'&&(nod?.done||now-phaseAt>=90000)){if(!nod?.done)log('nod_timeout',{which:'end'});finish('completed');return;}
 else if(closed&&run.blockIdx>=0&&['watch','stim','rest'].includes(phase)&&now-run.blockStart>=run.config.blockSeconds*1000){if(phase==='stim')finishTrial('block_end',now);if(endBlock(now))return;}
 else if(phase==='pre'&&(valid||run.v1)&&now-phaseAt>=run.config.preSeconds*1000){if(run.v20)showGuide('main_start',now);else startRun(now);}
 else if(phase==='guide'&&run.guide&&now-phaseAt>=GUIDES[run.guide].seconds*1000)endGuide(now);
 else if(phase==='stim'&&planned_&&now-phaseAt>=(trial?.stimSec??run.config.stimSeconds)*1000)finishTrial('duration',now);
 else if(phase==='question'&&run.q&&!run.v20&&((run.q.doneAt!==null&&now-run.q.doneAt>=2000)||now-phaseAt>=15000)){endQuestions(now);if(!run)return;}   // 0.10.0：v20 は時間制限なし（「次へ」で進む）
 else if(phase==='break')updateBreak(now);
 else if(phase==='blockgap'&&now-phaseAt>=10000)startBlock(run.blockIdx+1,now);
 else if(phase==='rest'&&now-phaseAt>=run.config.restSeconds*1000&&valid){
  if(inPractice()&&curIdx()>=curPlan().length){trial=null;nextStep(now);}
  else if(inPractice()){trial=null;toReady(now);}   // 0.8.0：V2 の練習で、本番の計画（V2 は空）を見て終わってしまう誤りを直した
  else if(planned_){if(index>=run.plan.length){if(endScript(now))return;}else{trial=null;toReady(now);}}
  else{trial=null;phaseTo('watch',now);}
 }
 if(phase==='stim'){
  if(!stimLive()&&trial.pauseAt===null){trial.pauseAt=now;log('stimulus_pause',{reason});}
  else if(stimLive()&&trial.pauseAt!==null){trial.pausedMs+=now-trial.pauseAt;trial.pauseAt=null;log('stimulus_resume');}
 }
 const dt=(now-lastDraw)/1000;
 if(run.stage==='main'){const g=now-lastDraw,d=run.drawStat;d.n++;d.sumMs+=g;if(g>25)d.over25++;if(g>50)d.over50++;if(g>d.maxMs)d.maxMs=g;}
 if(stimLive()){trial.elapsed+=dt;trial.rate=rateOf(trial.elapsed,trial);if(trial.motion==='reverse'&&!trial.reversed&&trial.elapsed>=(trialPreset&&trial.presetRole?trialPreset.motionParams.reverseSec:REVERSE_AT)){trial.reversed=true;log('stimulus_reversal',{trialT:tNow(),rate:trial.rate,...feedback()});}}
 if(phase==='demo'){run.demoT+=dt;run.demoRate=demoRate(run.demoT);}
 const speed=stimLive()?trial.rate:phase==='demo'?run.demoRate:0;
 // 0.7.0（28試行）：準備の間は「動き出し」だけ止まった粒を出す。質問・休憩・うなずき・静止読書の間は粒を出さない
 // 0.8.0（V2）：出現は提示の間だけ粒を出す。動き出しはブロックの間（提示の前後も）止まった粒を出したまま
 const v2s=run.config.runMode==='v2'&&run.stage==='main'?run.presets.v2.preset.style:null;
 const blank=run.blockKind==='none'||['intro','check','question','break','post','guide'].includes(phase)||(v2s&&phase!=='stim'&&!(v2s==='onset'&&run.blockKind&&['watch','rest'].includes(phase)))||(run.v28&&(['pre','nod_start','nod_end'].includes(phase)||(phase==='ready'&&run.readySpec?.style!=='onset')||phase==='final_sick'));
 if(blank)renderer.ctx.clearRect(0,0,renderer.W,renderer.H);else renderer.draw(dt,speed);
 const sm=blank?null:screenMetrics(renderer.stats,run.presets?.main.preset);run.screen=sm;
 if(stimLive()&&sm&&trial.m){const m=trial.m;m.n++;m.dots+=sm.dots;if(sm.meanRadiusPx!=null){m.dia+=2*sm.meanRadiusPx;m.diaN++;}m.cov+=sm.coveragePct;if(sm.meanSpeedDegS!==null&&dt>0){m.deg+=sm.meanSpeedDegS;m.flow+=sm.flow;m.degN++;}
  if(!trial.onsetSec||trial.elapsed>=trial.onsetSec){m.sn++;m.sdots+=sm.dots;m.scov+=sm.coveragePct;if(sm.meanSpeedDegS!==null&&dt>0){m.sdeg+=sm.meanSpeedDegS;m.sdegN++;}}}
 if(stimLive()&&trial.firstDrawAt===null){trial.firstDrawAt=now;log('stimulus_first_draw',{rafTimestamp:now,speed});}
 if(now-lastSample>=1000){log('presentation_sample',{rafTimestamp:now,frameGapMs:now-lastDraw,speed,eligible:valid,screen:sm,...feedback()});lastSample=now;}
 nodBannerUpdate(now);{let lb=phase==='nod_end'&&run.v1?CUE.endV1:PHASE_LABEL[phase]??'休憩';if(run.config.taskMode==='arithmetic')lb=lb.replace('文章を読み続けてください','足し算を続けてください');
  // 0.9.4：開始前の静止読書は残り時間を出す（粒が出ないので、止まったと思われないように）。顔・IMU が取れない間は時間が進まないので、そう出す
  if(phase==='pre'){const left=Math.max(0,Math.ceil(run.config.preSeconds-(now-phaseAt)/1000));lb=valid||run.v1?`あと ${left} 秒で開始`:'顔・IMU を確認中（一時停止）';}
  {const bar=$('preBar');bar.hidden=phase!=='pre';if(phase==='pre')bar.firstChild.style.width=`${Math.min(100,(now-phaseAt)/10/Math.max(1,run.config.preSeconds))}%`;}$('phaseLabel').textContent=lb;}
 const cueEl=$('cue');cueEl.hidden=true;   // 0.9.3：案内は #nodBanner で大きく出す
 $('trackingLabel').textContent=valid?'記録中':reason;
 if(run.v20)bands(now,row);
 // 実験者用（段階表示を3回タップしたときだけ出る）：推定 CVA の変化と、いまの判定の方法
 if(!$('opPanel').hidden){const f=v=>Number.isFinite(v)?`${v>=0?'+':''}${v.toFixed(1)}°`:'—';$('opInfo').textContent=`${phase}${reason?`（${reason}）`:''}／pitch ${f(row?.pitch)}／推定CVAの変化 ${f(row?.cvaDelta)}／頭の傾き ${f(row?.headDelta)}${run.v2Metric?`／判定：${run.v2Metric==='cva'?'推定CVA':'頭の傾き'}`:''}`;}
 lastDraw=now;requestAnimationFrame(draw);
}
// 0.10.0（V1 v20）：上端の帯（進み具合）と下端の帯（計測の状態）
function bands(now,row){
 const N=run.plan.length,P=run.practicePlan.length;let txt='',w=null;
 if(phase==='pre'){const left=Math.max(0,Math.ceil(run.config.preSeconds-(now-phaseAt)/1000));txt=`あと ${left} 秒で開始`;w=(now-phaseAt)/10/Math.max(1,run.config.preSeconds);}
 else if(phase==='ready'&&run.readySpec)txt=inPractice()?`練習（${curIdx()+1}／${P}）`:`次は ${index+1}／${N} 試行目`;
 else if(phase==='stim'&&trial){txt=inPractice()?`練習（${curIdx()+1}／${P}）`:`${trial.trialIndex}／${N}`;w=(now-phaseAt)/10/Math.max(1,trial.stimSec??run.config.stimSeconds);}
 else if(phase==='question')txt=inPractice()?`練習（${curIdx()}／${P}）`:`${index}／${N}　質問`;
 else txt=phase==='nod_end'&&run?.v1?CUE.endV1:PHASE_LABEL[phase]??'';
 $('bandTop').classList.toggle('practice',run.stage==='practice');   // 0.10.2：練習中は上端の帯を黄色に
 $('progText').textContent=txt;const bar=$('progBar');bar.hidden=w===null;if(w!==null)bar.firstChild.style.width=`${Math.min(100,w)}%`;
 // 計測の状態：異常のときは帯の左側を赤くして、原因を大きく出す
 let main='計測 OK',sub='',ng=false;
 if(!row){ng=true;main='計測が始まっていません';sub='実験者を呼んでください';}
 else if(now-row.t>500){ng=true;main='カメラが止まっています';sub='実験者を呼んでください';}
 else if(!row.imuValid){ng=true;main='センサーが止まっています';sub='実験者を呼んでください';}
 else if(!row.faceValid||!Number.isFinite(row.headDelta)){ng=true;main='顔がカメラに映っていません';sub='顔がカメラに映るようにしてください';}
 const box=$('statusBox');box.classList.toggle('ng',ng);$('statusMain').textContent=main;$('statusSub').textContent=sub;
}
// 0.10.0：右上の小さな「中止」。押すと、中止して保存するか続けるかを聞く
$('stopSmall').addEventListener('click',()=>{if(!run)return;$('stopConfirm').hidden=false;log('stop_requested');});
$('stopCancel').addEventListener('click',()=>{$('stopConfirm').hidden=true;if(run)log('stop_cancelled');});
$('stopYes').addEventListener('click',()=>{$('stopConfirm').hidden=true;if(run)finish('participant_stop');});
$('opFinish').addEventListener('click',()=>{if(run)finish();});
// 0.8.0：除外の判断に使う要約（実験の開始から終了まで）。顔を見失った時間の割合、IMU が途切れた時間、カメラと描画の fps
function qualitySummary(S,r){
 const st=S.events.find(e=>e.type==='experiment_start')?.t??S.meta.start,en=performance.now(),dur=Math.max(1,en-st);
 const fr=S.frames.filter(x=>x.t>=st);let lost=fr.length?fr[0].t-st:dur;
 for(let i=0;i<fr.length;i++){const next=i+1<fr.length?fr[i+1].t:en,d=next-fr[i].t;if(!fr[i].irisValid||d>250)lost+=d;}
 const ori=S.orientation.filter(x=>x.t>=st);let gapMs=0,maxGap=0;
 const ts=[st,...ori.map(x=>x.t),en];for(let i=1;i<ts.length;i++){const d=ts[i]-ts[i-1];if(d>250)gapMs+=d;if(d>maxGap)maxGap=d;}
 const d=r.drawStat,r1=v=>Math.round(v*10)/10;
 return {from:'experiment_start',durationSec:r1(dur/1000),cameraFrames:fr.length,cameraFpsMean:r1(fr.length/(dur/1000)),
  faceLostPct:r1(100*Math.min(1,lost/dur)),faceInvalidFramePct:fr.length?r1(100*fr.filter(x=>!x.irisValid).length/fr.length):null,
  imuSamples:ori.length,imuGapTotalSec:r1(gapMs/1000),imuMaxGapMs:Math.round(maxGap),imuInvalidFramePct:fr.length?r1(100*fr.filter(x=>!x.imuValid).length/fr.length):null,
  drawFrames:d.n,drawFpsMean:d.n?r1(1000*d.n/d.sumMs):null,drawFramesOver25msPct:d.n?r1(100*d.over25/d.n):null,drawFramesOver50msPct:d.n?r1(100*d.over50/d.n):null,drawMaxGapMs:Math.round(d.maxMs),
  rules:{faceLost:'time while the latest frame had irisValid = false, or no camera frame for > 250 ms',imuGap:'time with no deviceorientation event for > 250 ms',draw:'requestAnimationFrame intervals during the main stage'}};
}
function finish(reason='user',stopRecord=true){
 if(!run)return;
 const v2End=run.config.runMode==='v2';
 try{const S=lab.state().session;if(S&&lab.state().recording){const q=qualitySummary(S,run);S.meta.qualitySummary=q;log('quality_summary',q);}}catch(e){console.warn('quality summary',e);}
 if(phase==='stim')finishTrial(reason,performance.now());
 log('experiment_end',{reason,attempts,correct});hideIntro();$('qPanel').hidden=true;$('q20Panel').hidden=true;$('guidePanel').hidden=true;$('bandTop').classList.remove('practice');$('stopConfirm').hidden=true;$('breakPanel').hidden=true;$('postPanel').hidden=true;$('experimentStage').classList.remove('no-intensity','layout2');try{speechSynthesis?.cancel();}catch{/* optional */}run=null;trialPreset=null;nod=null;$('cue').hidden=true;$('opPanel').hidden=true;renderer=null;phase='idle';deviationSince=null;
 stage.hidden=true;document.body.classList.remove('in-experiment');if(stopRecord)lab.endRecord(reason);
 $('experimentMessage').textContent=`実験を終了しました（${reason==='completed'?'全条件完了':reason==='user'?'操作による終了':'中断'}）。${v2End?'':'感覚の方向などを回答してから、'}CSVとJSONを保存してください。`;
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
// ---- 0.16.0：刺激だけ試す（本番と同じ画面。カメラ・記録・質問なし）。本番の描画（StimulusRenderer・renderCfg）と #experimentStage の layout2 をそのまま使う ----
// 並びは本番の V1（v20e）。「一覧の順」と「本番の順番（被験者 ID の seed）」を切り替える。準備 5 秒 → 提示（提示時間の欄、既定 20 秒）→ 止まる。
// 調整ページの「本番と同じ画面で見る」は index.html?try=tune で開き、sessionStorage の下書き（保存前の値）で再生する。長押しで元のページに戻る
const TUNE_DRAFT_KEY='posture-vection-lab.tuneDraft';
let tryS=null;
function tryList(){
 const seed=hash(`${$('subjectId').value.trim()}|`),cells=tryS.order==='seed'?planV20E(seeded(seed)):v20eCells();
 // 本番の順番では、点の空間（seed ^ 0x9e3779b9）と文章の割り当て（seed ^ 0x2545f491、1 試行 1 本）も本番と同じにする
 renderer=new StimulusRenderer($('stimulus'),renderCfg(tryS.P),tryS.order==='seed'?seed^0x9e3779b9:1);
 tryS.pids=tryS.order==='seed'&&tryS.ids.length?shuffle(tryS.ids.slice(),seeded(seed^0x2545f491)):tryS.ids;
 return tryS.extra?[tryS.extra,...cells]:cells;
}
async function openTry(src){
 if(run||tryS||starting||preview)return;
 useStim('new');
 let P,extra=null;
 if(src==='tune'){let d=null;try{d=JSON.parse(sessionStorage.getItem(TUNE_DRAFT_KEY)||'null');}catch{}P=PR_NEW.normalize(d?.preset??PR_NEW.BASE_PRESET);if(d?.cell)extra={...d.cell,label:'tune',fromTune:true};}
 else P=resolveRole('main').preset;
 tryS={src,P,extra,order:'list',list:[],i:0,t:0,ph:'ready',last:performance.now(),ids:[],texts:null};
 try{const d=await fetch(PASSAGES_URL_NEW,{cache:'no-cache'}).then(r=>r.json());tryS.texts=d.passages;tryS.ids=Object.keys(d.passages).filter(k=>/^t\d+$/.test(k)).sort();}catch{}
 document.body.classList.add('in-experiment');stage.hidden=false;stage.classList.add('layout2','try');$('tryBar').hidden=false;
 $('readingPanel').hidden=false;$('arithmeticPanel').hidden=true;$('taskArea').hidden=false;
 $('passage').style.fontSize=P.text.sizePx+'px';$('stimulus').style.mixBlendMode=P.blend==='normal'?'normal':'';
 $('statusBox').classList.remove('ng');$('statusMain').textContent='試すだけ（記録なし）';$('statusSub').textContent='画面を長押しで戻る';
 $('stopSmall').textContent='戻る';$('tryOrder').textContent='一覧の順';
 tryS.list=tryList();tryGo(0);requestAnimationFrame(drawTry);
}
function tryGo(i){
 const n=tryS.list.length;tryS.i=((i%n)+n)%n;const cell=tryS.list[tryS.i];
 renderer.configure(renderCfg(tryS.P,{...PAT2[cell.pattern].over,layout:cell.layout,amount:cell.amount}));
 tryS.t=0;tryS.ph='ready';tryS.last=performance.now();zero();
 if(tryS.texts&&tryS.pids?.length)$('passage').textContent=tryS.texts[tryS.pids[(tryS.i-(tryS.extra?1:0)+tryS.pids.length)%tryS.pids.length]];
}
function tryLabel(){const cell=tryS.list[tryS.i],n=tryS.list.length-(tryS.extra?1:0),no=tryS.extra?tryS.i:tryS.i+1;
 return `${cell.fromTune?'調整ページの条件':`${no}／${n}`}　${cellText(cell)}${cell.style==='onset'?'・動き出し':''}`;}
function drawTry(now){
 if(!tryS)return;
 const dt=Math.min(0.1,(now-tryS.last)/1000);tryS.last=now;tryS.t+=dt;
 const cell=tryS.list[tryS.i],P=tryS.P,stimSec=Number($('stimSeconds').value)||20;
 if(tryS.ph==='ready'&&tryS.t>=READY_SEC_NEW){tryS.ph='stim';tryS.t=0;}
 else if(tryS.ph==='stim'&&tryS.t>=stimSec){tryS.ph='done';tryS.t=0;}
 const rate=tryS.ph==='stim'&&!cell.isStatic?dirFor(cell.dirLevel)*P.omega*(cell.style==='onset'?Math.min(1,tryS.t/Math.max(0.01,P.onsetSec)):1):0;
 const blank=tryS.ph==='done'||(tryS.ph==='ready'&&cell.style!=='onset');
 if(blank)renderer.ctx.clearRect(0,0,renderer.W,renderer.H);else renderer.draw(dt,rate);
 $('progText').textContent=tryLabel()+(tryS.ph==='ready'?`（準備 ${Math.ceil(READY_SEC_NEW-tryS.t)}）`:tryS.ph==='done'?'（終わり）':'');
 const bar=$('progBar');bar.hidden=tryS.ph!=='stim';if(tryS.ph==='stim')bar.firstChild.style.width=`${Math.min(100,tryS.t/stimSec*100)}%`;
 requestAnimationFrame(drawTry);
}
function closeTry(){
 if(!tryS)return;const src=tryS.src;tryS=null;
 if(src==='tune'){location.href='tune.html?v=0.17.0';return;}
 renderer=null;stage.hidden=true;stage.classList.remove('layout2','try');$('tryBar').hidden=true;$('progBar').hidden=true;$('stopSmall').textContent='中止';$('statusMain').textContent='計測 OK';$('statusSub').textContent='';$('passage').style.fontSize='';document.body.classList.remove('in-experiment');zero();useStim($('stimVersion').value);
}
$('tryPrev').addEventListener('click',e=>{e.stopPropagation();if(tryS)tryGo(tryS.i-1);});
$('tryNext').addEventListener('click',e=>{e.stopPropagation();if(tryS)tryGo(tryS.i+1);});
$('tryAgain').addEventListener('click',e=>{e.stopPropagation();if(tryS)tryGo(tryS.i);});
$('tryOrder').addEventListener('click',e=>{e.stopPropagation();if(!tryS)return;
 if(tryS.order==='list'&&!/^[A-Za-z0-9_-]{1,16}$/.test($('subjectId').value.trim())){$('progText').textContent='被験者IDが空なので、本番の順番は出せません';return;}
 tryS.order=tryS.order==='list'?'seed':'list';$('tryOrder').textContent=tryS.order==='list'?'一覧の順':`本番の順番（${$('subjectId').value.trim()}）`;tryS.list=tryList();tryGo(0);});
$('stopSmall').addEventListener('click',e=>{if(tryS){e.stopImmediatePropagation();closeTry();}},true);
{let lp=null,x0=0,y0=0;const clear=()=>{clearTimeout(lp);lp=null;};
 stage.addEventListener('pointerdown',e=>{if(!tryS)return;x0=e.clientX;y0=e.clientY;clear();lp=setTimeout(()=>{lp=null;closeTry();},800);});
 stage.addEventListener('pointermove',e=>{if(lp&&Math.hypot(e.clientX-x0,e.clientY-y0)>12)clear();});
 for(const ev of ['pointerup','pointercancel','pointerleave'])stage.addEventListener(ev,clear);}
$('previewBtn').addEventListener('click',()=>{if($('stimVersion').value==='old')openPreview();else openTry('index');});   // 0.16.0：新の版は本番と同じ画面で試す（旧の版は今までのプレビュー）
if(new URLSearchParams(location.search).get('try')==='tune')openTry('tune');
$('enterExperiment').addEventListener('click',()=>{try{nodAudio??=new (window.AudioContext||window.webkitAudioContext)();nodAudio.resume?.();}catch{}begin();});   // 0.9.3：iPhone で音を出すため、押したときに音の準備をする
$('finishExperiment').addEventListener('click',()=>{if(preview)closePreview();else finish();});
$('emergencyStop').addEventListener('click',()=>{if(preview)closePreview();else finish('participant_stop');});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&tryS){closeTry();return;}if(e.key==='Escape'){if(preview)closePreview();else finish('participant_stop');}});
window.addEventListener('posture-record-ended',e=>{if(run)finish(e.detail,false);});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&run)finish('page_hidden');});
window.addEventListener('resize',()=>{if(renderer){renderer.resize();if(tryS)return;log('viewport_changed',{width:innerWidth,height:innerHeight});}});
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
 const session=lab.selectedSession();const target=!lab.state().recording&&session?.meta.experiment&&!(session.meta.experiment.config?.runMode==='v1'&&['v28','v20'].includes(session.meta.experiment.config?.v1Set))&&!session.meta.experiment.v2Design?session:null;
 if(target===responseSession)return;
 responseSession=target;$('postResponses').hidden=!target;$('responseFields').replaceChildren();
 if(!target)return;
 const trials=target.events.filter(e=>e.type==='stimulus_start'&&!e.practice);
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
for(const id of ['phaseLabel','progText'])$(id).addEventListener('click',()=>{const n=performance.now();taps=[...taps.filter(t=>n-t<900),n];if(taps.length>=3){taps=[];$('opPanel').hidden=!$('opPanel').hidden;}});   // 0.10.0：v20 は上端の帯の「○／20」
$('opSkipNod').addEventListener('click',()=>{if(nod&&!nod.done){nod.done=true;log('nod_skipped',{which:nod.kind});}});
$('opSkipTrial').addEventListener('click',()=>{
 if(!run)return;const now=performance.now();
 if(phase==='stim'){log('operator_skip',{what:'trial'});finishTrial('operator_skip',now);}
 else if(phase==='watch'&&isClosed()&&run.blockIdx>=0){log('operator_skip',{what:'block'});endBlock(now);}
});

// 0.12.0：回の欄はなくした（runLabel はいつも空）。被験者IDを変えたら L を空に戻す（L は被験者ごとに CVAカメラの物差しで測る値なので、前の人の値を残さない）
$('runLabel').value='';
{let lastSubj=$('subjectId').value.trim();$('subjectId').addEventListener('change',()=>{const v=$('subjectId').value.trim();if(v!==lastSubj&&$('estL').value!==''){$('estL').value='';$('estL').dispatchEvent(new Event('change'));}lastSubj=v;});}
