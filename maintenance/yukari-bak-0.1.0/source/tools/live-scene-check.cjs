'use strict';
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path');
const {createBridge}=require('../bridge/server.cjs');
(async()=>{
 const bridge=await createBridge({port:0});let child,timer;
 try {
  child=spawn('D:/TikMnG-GitHub-Araclari/runtime/godot-4.7.2/Godot_v4.7.2-stable_win64_console.exe',['--headless','--path',path.resolve(__dirname,'..'),'--script','res://tools/live-scene-check.gd'],{env:{...process.env,BALLOON_BRIDGE_PORT:String(bridge.address().port)},stdio:['ignore','pipe','pipe']});
  let output='';child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);
  timer=setTimeout(()=>child.kill(),80000);
  const [code]=await once(child,'exit');process.stdout.write(output);
  if(code!==0||/SCRIPT ERROR:|^ERROR:/m.test(output)||!output.includes('BALLOON_REQUESTED_LIVE'))throw Error('Native LIVE scene check did not complete cleanly');
 }finally{clearTimeout(timer);if(child&&child.exitCode===null)child.kill();await bridge.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
