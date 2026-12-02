import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {existsSync} from "node:fs";
import {readFile,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright-core";
import {createServer} from "vite";
import {script as chapters, duration, chapterSeconds, cueSeconds, cueCount, fps, presentationRate, digest, root, speechKey, lungFilm, thermalFilm, stem} from "./production.mjs";
import path from "node:path";

const movie=path.join(root,"public/films",stem+".mp4");
const sidecar=await readFile(path.join(root,"public/films",stem+".vtt"),"utf8");
const [movieWidth,movieHeight]=thermalFilm?[1600,900]:[1280,720];
const qaName=thermalFilm?"thermal-film":lungFilm?"pulmonary-film":"film";
const inputs=JSON.parse(await readFile(path.join(root,"qa",qaName+"-inputs.json"),"utf8"));
assert.equal(inputs.revision,digest(JSON.stringify(inputs.files)));
for(const [file,sha] of Object.entries(inputs.files))assert.equal(digest(await readFile(path.join(root,file))),sha,"Changed render input: "+file);
assert.equal(inputs.narration.speechKey,speechKey);
assert.deepEqual([duration,presentationRate,fps,chapterSeconds,cueSeconds,cueCount],thermalFilm?[18,1,24,6,6,3]:[lungFilm?48:108,2,24,12,6,lungFilm?8:18]);
function command(exe,args,encoding="utf8"){
  const r=spawnSync(exe,args,{encoding,maxBuffer:32000000});
  if(r.error)throw r.error;
  if(r.status!==0)throw Error(exe+" failed: "+r.stderr);
  return r.stdout;
}
const data=JSON.parse(command("ffprobe",["-v","error","-show_format","-show_streams","-show_chapters","-of","json",movie]));
const video=data.streams.find(s=>s.codec_type==="video");
const audio=data.streams.find(s=>s.codec_type==="audio");
const subs=data.streams.find(s=>s.codec_type==="subtitle");
assert.deepEqual([video.codec_name,video.width,video.height,video.pix_fmt,video.r_frame_rate,Number(video.nb_frames),Number(video.duration)],["h264",movieWidth,movieHeight,"yuv420p",fps+"/1",duration*fps,duration]);
assert.equal(Number(data.format.duration),duration);
assert.equal(data.format.tags.artist,"Dr Diego Malpica - Aerospace Medicine");
assert.deepEqual([audio.codec_name,audio.tags.language,Number(audio.duration)],["aac","eng",duration]);
assert.deepEqual([subs.codec_name,subs.tags.language,Number(subs.duration)],["mov_text","eng",duration]);
assert.equal(data.chapters.length,chapters.length);
for(const [i,ch] of data.chapters.entries()){
  assert.deepEqual([ch.tags.title,Number(ch.start_time),Number(ch.end_time)],[chapters[i].title,i*chapterSeconds,(i+1)*chapterSeconds]);
}
const embedded=command("ffmpeg",["-v","error","-i",movie,"-map","0:s:0","-f","webvtt","pipe:1"]);
const seconds=t=>t.split(":").reduce((total,n)=>60*total+Number(n),0);
const expectedCues=chapters.flatMap(ch=>ch.cues).map((line,i)=>[i*cueSeconds,(i+1)*cueSeconds,line]);
for(const text of [sidecar,embedded]){
  const extracted=[...text.replaceAll("\r","").matchAll(/^([\d:.]+) --> ([\d:.]+)\n([^\n]+)/gm)].map(m=>[seconds(m[1]),seconds(m[2]),m[3]]);
  assert.deepEqual(extracted,expectedCues);
}
const bytes=await readFile(movie),boxes=[];
for(let offset=0;offset<bytes.length;){
  const size=bytes.readUInt32BE(offset);
  assert.ok(size>=8&&offset+size<=bytes.length);
  boxes.push(bytes.toString("ascii",offset+4,offset+8));offset+=size;
}
assert.ok(boxes.includes("moov")&&boxes.indexOf("moov")<boxes.indexOf("mdat"));
assert.ok(bytes.length<=90000000);
if(!thermalFilm)assert.match(data.format.tags.copyright,/CC BY-SA 2.1 Japan/);
assert.match(data.format.tags.copyright,/CC BY 4.0/);
const pcm=command("ffmpeg",["-v","error","-i",movie,"-map","0:a:0","-c:a","pcm_s16le","-f","s16le","-ar","22050","-ac","1","pipe:1"],"buffer");
const samplesPerCue=cueSeconds*22050,cueRmsDbfs=[];
for(let cue=0;cue<cueCount;cue++){
  let sum=0;
  for(let j=cue*samplesPerCue;j<(cue+1)*samplesPerCue;j++){const v=pcm.readInt16LE(j*2)/32768;sum+=v*v;}
  const level=10*Math.log10(sum/samplesPerCue);
  assert.ok(level>-48&&level<-5,"Unexpected sound level at cue "+cue);
  cueRmsDbfs.push(Number(level.toFixed(2)));
}
const hashes=command("ffmpeg",["-hide_banner","-v","error","-xerror","-i",movie,"-map","0:v:0","-f","framemd5","pipe:1"])
  .split(/\r?\n/).filter(line=>line&&!line.startsWith("#")).map(line=>line.split(",").map(v=>v.trim()));
assert.equal(hashes.length,duration*fps);
for(const [i,fields] of hashes.entries())assert.deepEqual(fields.slice(1,4).map(Number),[i,i,1]);
const distinctPictures=new Set(hashes.map(fields=>fields.at(-1))).size;
assert.equal(distinctPictures,duration*fps,"Repeated decoded pictures");
const times=thermalFilm?[0,3,6,9,11.5,12,12.5,13,14.5,15,16,17.9]:lungFilm?[0,3,6,10,12.5,15,17,20,23,24.5,27,30,33,35,37,40,44,47]:[0,17,28,33.5,37.5,47.5,53,61,63,65,68,70,76.5,81.5,88.5,94,103,107];
const filter="select='"+times.map(s=>"eq(n,"+Math.round(s*fps)+")").join("+")+"',scale=384:216,tile=3x"+Math.ceil(times.length/3);
command("ffmpeg",["-v","error","-y","-i",movie,"-vf",filter,"-frames:v","1","-q:v","2",path.join(root,"qa",qaName+"-proof.jpg")]);
const server=await createServer({root:fileURLToPath(new URL("../",import.meta.url)),logLevel:"error",server:{host:"127.0.0.1",port:0,hmr:false,watch:null}});
await server.listen();
let browser,playback;
try{
  const exe=[process.env.CHROME_PATH,"C:/Program Files/Google/Chrome/Application/chrome.exe","C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",chromium.executablePath()].find(p=>p&&existsSync(p));
  browser=await chromium.launch({executablePath:exe,headless:true});
  const page=await browser.newPage();
  await page.route("**/film-test.html",r=>r.fulfill({contentType:"text/html",body:'<video muted preload="auto" src="/films/'+stem+'.mp4"></video>'}));
  const origin="http://127.0.0.1:"+server.httpServer.address().port;
  await page.goto(origin+"/film-test.html",{waitUntil:"domcontentloaded",timeout:60000});
  await page.waitForFunction(()=>document.querySelector("video").readyState>=2,null,{timeout:60000});
  const range=await page.request.get(origin+"/films/"+stem+".mp4",{headers:{range:"bytes=0-63"}});
  assert.equal(range.status(),206);
  assert.equal((await range.body()).length,64);
  const soughtTimes=thermalFilm?[0.5,6,11.9,12,13.5,15,17.9]:lungFilm?[1,6,12.5,20,26,30,35,39,45,47]:[1,38.5,47.5,65,68,77,85,94,103.5,107];
  playback=await page.locator("video").evaluate(async (video,soughtTimes)=>{
    const sought=[];
    for(const time of soughtTimes){
      await new Promise((resolve,reject)=>{
        video.addEventListener("seeked",resolve,{once:true});
        video.addEventListener("error",()=>reject(Error("Video seek failed")),{once:true});
        video.currentTime=time;
      });
      sought.push(video.currentTime);
    }
    await video.play();
    await new Promise(resolve=>video.requestVideoFrameCallback(resolve));
    video.pause();
    return {duration:video.duration,width:video.videoWidth,height:video.videoHeight,sought,playedFrame:true,playbackRate:video.playbackRate,defaultPlaybackRate:video.defaultPlaybackRate};
  },soughtTimes);
  assert.deepEqual([playback.duration,playback.width,playback.height,playback.playbackRate,playback.defaultPlaybackRate],[duration,movieWidth,movieHeight,1,1]);
  assert.deepEqual(playback.sought,soughtTimes);
}finally{await browser?.close();await server.close();}
const result={
  file:"public/films/"+stem+".mp4",sha256:createHash("sha256").update(bytes).digest("hex"),
  bytes:bytes.length,width:video.width,height:video.height,fps,frames:duration*fps,durationSeconds:duration,
  teachingSeconds:duration*presentationRate,presentationRate,renderInputRevision:inputs.revision,
  videoCodec:video.codec_name,pixelFormat:video.pix_fmt,audioCodec:audio.codec_name,
  englishNarrationSeconds:Number(audio.duration),englishCaptionCues:cueCount,chapters:chapters.length,
  chapterSeconds,cueSeconds,onlineMetadataBeforeMedia:boxes.indexOf("moov")<boxes.indexOf("mdat"),
  allPicturesDecoded:true,distinctDecodedPictures:distinctPictures,frameDigestManifestSha256:digest(hashes.map(fields=>fields.at(-1)).join("\n")),
  proofSheetSeconds:times,narrationRmsDbfsByCue:cueRmsDbfs,browserPlayback:playback,
  ffprobe:command("ffprobe",["-version"]).split(/\r?\n/)[0],
  ffmpeg:command("ffmpeg",["-version"]).split(/\r?\n/)[0],
  evidenceScope:"File, timing, speech energy, authorship and decoding checks. Clinical predictive validity and expert-reviewed anatomy are outside these checks."
};
await writeFile(path.join(root,"qa",qaName+"-verification.json"),JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify({sha256:result.sha256,bytes:result.bytes,seconds:duration,frames:duration*fps,distinctPictures,chapters:chapters.length,captions:cueCount,narrated:true}));
