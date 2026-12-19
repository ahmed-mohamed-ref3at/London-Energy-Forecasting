// Start only this copy, on loopback. Stop both processes with Ctrl+C.
const {spawn} = require("node:child_process");
const path = require("node:path");
const env = {...process.env, HOST:"127.0.0.1",PORT:"4178",DATA_MODE:"release",
  REPO_ROOT:path.resolve(__dirname,"../.."), VITE_API_PROXY:"http://127.0.0.1:4178",VITE_API_BASE_URL:""};
delete env.MANIFEST_PATH;
function run(dir,args) {
  return spawn(process.execPath,args,{cwd:path.resolve(__dirname,dir),stdio:"inherit",env});
}
const api=run("backend",["dist/src/server.js"]);
let web,closing=false;
function stop(code=0){
  if(closing)return;
  closing=true;
  api.kill();
  web?.kill();
  process.exitCode=code;
}
api.on("exit",code=>stop(code??1));
for(const sig of ["SIGINT","SIGTERM"])process.on(sig,()=>stop());
(async()=>{
  console.log("Loading historical replays…");
  for(let n=0;n<180 && !closing;n++){
    await new Promise(r=>setTimeout(r,500));
    if(closing)return;
    const response=await fetch(env.VITE_API_PROXY+"/api/health").catch(()=>null);
    if(response?.ok && !closing){
      web=run("frontend",["node_modules/vite/bin/vite.js","--host","127.0.0.1","--port","5178","--strictPort"]);
      web.on("exit",code=>stop(code??1));
      return;
    }
  }
  if(!closing){console.error("The release API did not start. Check port 4178 and the server messages.");stop(1)}
})();