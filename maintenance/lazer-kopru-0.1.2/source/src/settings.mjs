export const defaults = Object.freeze({schema:1,text:'AYŞE ♡ DENİZ',duration:10,entry:100,exit:0,intensity:0.8,water:0.6,beams:0.65,rocking:0.45,traffic:0.65,quality:'high',showHearts:true});
export function normalizeSettings(input={}) {
  const text=typeof input.text==='string'?Array.from(input.text.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu,'').trim()).slice(0,40).join(''):defaults.text;
  const number=(key,min,max)=>Number.isFinite(input[key])?Math.max(min,Math.min(max,input[key])):defaults[key];
  const exit=number('exit',0,90),entry=Math.max(exit+10,number('entry',10,100));
  return {schema:1,text,duration:number('duration',2,30),entry,exit,intensity:number('intensity',0.25,1.5),water:number('water',0,3),beams:number('beams',0,1),rocking:number('rocking',0,3),traffic:number('traffic',0,1),quality:['high','balanced'].includes(input.quality)?input.quality:'high',showHearts:input.showHearts!==false};
}
