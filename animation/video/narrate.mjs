import {spawnSync} from "node:child_process";
import {mkdir,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {cueCount, cueSeconds, duration, speechKey, temp, scriptName} from "./production.mjs";
import path from "node:path";

const sampleRate=22050;
const slotSamples=cueSeconds*sampleRate;
const tempoByCue=[];
await mkdir(temp,{recursive:true});
function run(cmd,args,options={}){const r=spawnSync(cmd,args,{encoding:"utf8",...options});if(r.error)throw r.error;if(r.status!==0)throw Error(cmd+" exited "+r.status+" "+(r.stderr||r.stdout));return r.stdout;}
run("powershell.exe",["-NoProfile","-NonInteractive","-ExecutionPolicy","Bypass","-File",fileURLToPath(new URL("narrate.ps1",import.meta.url)),"-Scratch",temp,"-ScriptName",scriptName],{stdio:"inherit"});
const segments=[];
for(let i=0;i<cueCount;i++){
  const raw=path.join(temp,"voice-"+String(i).padStart(2,"0")+".wav"),slot=path.join(temp,"slot-"+i+".wav");
  const dur=Number(run("ffprobe",["-v","error","-show_entries","format=duration","-of","default=nw=1:nk=1",raw]).trim());
  const tempo=Math.max(1,dur/(cueSeconds-.30));
  if(!Number.isFinite(dur)||dur<1.5||tempo>1.18)throw Error("Unexpected cue duration "+dur+" s at "+i);
  tempoByCue.push(Number(tempo.toFixed(3)));
  run("ffmpeg",["-hide_banner","-loglevel","error","-y","-i",raw,"-af","atempo="+tempo.toFixed(6)+",aresample=22050,adelay=140,apad,asetpts=N/SR/TB,atrim=end_sample="+slotSamples,"-ar","22050","-ac","1","-c:a","pcm_s16le",slot]);
  const samples=Number(run("ffprobe",["-v","error","-show_entries","stream=duration_ts","-of","default=nw=1:nk=1",slot]).trim());
  if(samples!==slotSamples)throw Error("Narration slot "+i+" has "+samples+" samples, expected "+slotSamples);
  segments.push("file '"+slot.replaceAll("\\","/").replaceAll("'","'\\''")+"'");
}
const concat=path.join(temp,"audio.txt");
await writeFile(concat,segments.join("\n"));
run("ffmpeg",["-hide_banner","-loglevel","error","-y","-f","concat","-safe","0","-i",concat,"-c:a","copy",path.join(temp,"narration.wav")]);
await writeFile(path.join(temp,"speech.json"),JSON.stringify({speechKey,voice:"Microsoft Zira Desktop",cueSeconds,cueCount,duration,tempoByCue},null,2)+"\n");
console.log("Wrote "+duration+" s of English narration, "+cueCount+" cues. Maximum timing adjustment "+Math.max(...tempoByCue)+"x.");
