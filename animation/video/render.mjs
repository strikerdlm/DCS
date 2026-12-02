import {spawn,spawnSync} from "node:child_process";
import {once} from "node:events";
import {existsSync} from "node:fs";
import {mkdir,readFile,writeFile,rename,stat,readdir,copyFile} from "node:fs/promises";
import path from "node:path";
import {chromium} from "playwright-core";
import {createServer} from "vite";
import {root,temp,script,chapterSeconds,cueSeconds,duration,cueCount,fps,presentationRate,speechKey,digest,lungFilm,stem} from "./production.mjs";

const out=path.join(root,"public","films");
await Promise.all([mkdir(temp,{recursive:true}),mkdir(out,{recursive:true})]);
function run(cmd,args){const r=spawnSync(cmd,args,{stdio:"inherit"});if(r.error)throw r.error;if(r.status!==0)throw Error(cmd+" exited "+r.status);}
const sourceFiles=["package-lock.json","src/tour.ts","src/chapters.ts","src/alveolar-window.ts",...(await readdir(path.join(root,"src"))).filter(n=>n.startsWith("scene")&&n.endsWith(".ts")).map(n=>"src/"+n),
  ...(await readdir(path.join(root,"model"))).filter(n=>/\.(?:json|ts)$/.test(n)).map(n=>"model/"+n),
  ...(await readdir(path.join(root,"video"))).filter(n=>/\.(?:mjs|json|ts|html|ps1)$/.test(n)&&n!=="verify.mjs").map(n=>"video/"+n),
  ...(await readdir(path.join(root,"public/meshes"))).filter(n=>/\.(?:glb|json)$/.test(n)).map(n=>"public/meshes/"+n),
  ...new Set(["alveolar-interface",...JSON.parse(await readFile(path.join(root,"video/script.json"),"utf8")).map(ch=>ch.plate)].map(id=>"public/plates/"+id+".webp"))].sort();
async function inputLedger(){
  const entries=await Promise.all(sourceFiles.map(async file=>[file,digest(await readFile(path.join(root,file)))]));
  return Object.fromEntries(entries);
}
const files=await inputLedger();
const revision=digest(JSON.stringify(files));
const working=path.join(temp,"render-"+revision.slice(0,16));
await mkdir(working,{recursive:true});
const exe=[process.env.CHROME_PATH,"C:/Program Files/Google/Chrome/Application/chrome.exe","C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",chromium.executablePath()].find(p=>p&&existsSync(p));
const smoke=process.argv.includes("--samples");
const redo=new Set((process.argv.find(a=>a.startsWith("--redo="))||"").slice(7).split(",").filter(Boolean).map(Number));
const server=await createServer({root,logLevel:"error",server:{host:"127.0.0.1",port:0,hmr:false,watch:null}});
await server.listen();
let browser;
const pad=n=>String(n).padStart(2,"0");
const clock=s=>pad(Math.floor(s/3600))+":"+pad(Math.floor(s/60)%60)+":"+pad(s%60)+".000";
function isCompleteClip(file){
  if(!existsSync(file))return false;
  const probe=spawnSync("ffprobe",["-v","error","-select_streams","v:0","-show_entries","stream=nb_frames,r_frame_rate,duration","-of","json",file],{encoding:"utf8"});
  if(probe.status!==0)return false;
  const [v]=JSON.parse(probe.stdout).streams;
  return v?.r_frame_rate===fps+"/1"&&Number(v.nb_frames)===fps*chapterSeconds&&Number(v.duration)===chapterSeconds;
}
try{
  browser=await chromium.launch({executablePath:exe,headless:true,args:["--use-gl=angle","--use-angle=d3d11","--ignore-gpu-blocklist","--disable-background-timer-throttling","--disable-renderer-backgrounding"]});
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
  page.on("pageerror",e=>console.error("Page error",e.message));
  await page.goto("http://127.0.0.1:"+server.httpServer.address().port+"/video/index.html");
  await page.waitForFunction(()=>Boolean(window.film),{timeout:60000});
  const info=await page.evaluate(()=>window.film.diagnostics());
  console.log(JSON.stringify(info));
  if(!/D3D11|Direct3D11/i.test(info.gpu)||/Microsoft Basic Render|SwiftShader/i.test(info.gpu))throw Error("Native Direct3D 11 graphics adapter required: "+info.gpu);
  const getFrame=async t=>Buffer.from(await page.evaluate(([second,focus])=>window.film.frame(second,focus),[t,lungFilm]),"base64");
  if(smoke){
    const times=lungFilm?[1,6,10,14,19,22,26,30,34]:[0,17,28,33,36.5,47,54,61,63,65,68,70,77,82,85,89,94,99,104,107];
    for(const [i,t] of times.entries())await writeFile(path.join(temp,"check-"+pad(i)+".jpg"),await getFrame(t));
    console.log("Frames in "+temp);
  }else{
    const speech=JSON.parse(await readFile(path.join(temp,"speech.json"),"utf8"));
    if(speech.speechKey!==speechKey||speech.duration!==duration||speech.cueCount!==cueCount)throw Error("Rebuild narration with node video/narrate.mjs for this caption revision.");
    const voice=path.join(temp,"narration.wav");
    const voiceSha=digest(await readFile(voice));
    const clips=[];
    for(let i=0;i<script.length;i++){
      const filename=path.join(working,"chapter-"+pad(i+1)+".mp4");
      clips.push(filename);
      if(process.argv.includes("--resume")&&!redo.has(i+1)&&isCompleteClip(filename))continue;
      const work=filename+".partial.mp4";
      const enc=spawn("ffmpeg",["-hide_banner","-loglevel","error","-y","-f","image2pipe","-c:v","mjpeg","-framerate",String(fps),"-i","pipe:0","-an","-c:v","libx264","-threads","4","-preset","veryfast","-crf","20","-maxrate","2550k","-bufsize","5100k","-pix_fmt","yuv420p","-g","48","-profile:v","high","-level","3.1",work],{stdio:["pipe","ignore","inherit"]});
      const completion=once(enc,"close");
      for(let f=0;f<chapterSeconds*fps;f++){
        const data=await getFrame(i*chapterSeconds+f/fps);
        if(!enc.stdin.write(data)) await once(enc.stdin,"drain");
      }
      enc.stdin.end();const [code]=await completion;
      if(code!==0)throw Error("Encoder failed at chapter "+(i+1));
      await rename(work,filename);
      console.log("Rendered chapter "+(i+1)+" / "+script.length);
    }
    const vtt=["WEBVTT",""],meta=[";FFMETADATA1",lungFilm?"title=Pulmonary Transit":"title=The Armstrong Line (2x teaching cut)","artist=Dr Diego Malpica - Aerospace Medicine","copyright=Film CC BY-SA 2.1 Japan (https://creativecommons.org/licenses/by-sa/2.1/jp/). BodyParts3D © The Database Center for Life Science, v4 CC BY 4.0 and earlier surfaces CC BY-SA 2.1 Japan.","comment=Alveolar anatomy informed by Rößler et al., adult human septum, figure 6 (CC BY 4.0). See CREDITS.txt for complete sources. Normal player speed."];
    for(const [i,ch] of script.entries()){
      meta.push("[CHAPTER]","TIMEBASE=1/1000","START="+i*chapterSeconds*1000,"END="+(i+1)*chapterSeconds*1000,"title="+ch.title);
      for(const [k,cue] of ch.cues.entries()){const at=i*chapterSeconds+k*cueSeconds;vtt.push(clock(at)+" --> "+clock(at+cueSeconds),cue,"");}
    }
    const side=path.join(working,stem+".vtt"),movie=path.join(working,stem+".mp4");
    await writeFile(side,vtt.join("\n"));
    await writeFile(path.join(working,"chapters.ffmeta"),meta.join("\n")+"\n");
    await writeFile(path.join(working,"clips.txt"),clips.map(p=>"file '"+p.replaceAll("\\","/").replaceAll("'","'\\''")+"'").join("\n"));
    run("ffmpeg",["-hide_banner","-loglevel","error","-y","-f","concat","-safe","0","-i",path.join(working,"clips.txt"),"-f","ffmetadata","-i",path.join(working,"chapters.ffmeta"),"-i",voice,"-i",side,"-map","0:v:0","-map","2:a:0","-map","3:s:0","-map_metadata","1","-map_chapters","1","-metadata:s:s:0","language=eng","-metadata:s:s:0","handler_name=English captions","-disposition:s:0","0","-c:v","copy","-c:a","aac","-b:a","80k","-metadata:s:a:0","language=eng","-c:s","mov_text","-movflags","+faststart",movie]);
    const bytes=(await stat(movie)).size;
    if(bytes>90000000)throw Error("Video size exceeds 90 MB.");
    if(digest(JSON.stringify(await inputLedger()))!==revision||voiceSha!==digest(await readFile(voice)))throw Error("Capture inputs changed while encoding. Re-render the final revision.");
    for(const file of [movie,side]){
      const target=path.join(out,path.basename(file));
      await copyFile(file,target+".partial");await rename(target+".partial",target);
    }
    await writeFile(path.join(root,"qa",lungFilm?"pulmonary-film-inputs.json":"film-inputs.json"),JSON.stringify({revision,files,gpu:info.gpu,browser:browser.version(),presentationRate,teachingSeconds:duration*presentationRate,narration:{...speech,pcmSha256:voiceSha}},null,2)+"\n");
    console.log(JSON.stringify({bytes,seconds:duration,narration:true,scratch:working,gpu:info.gpu}));
  }
}finally{await browser?.close();await server.close();}
