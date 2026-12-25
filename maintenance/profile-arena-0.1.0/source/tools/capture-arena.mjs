import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const ready=JSON.parse(fs.readFileSync('D:/TikMnG-ProfileArena-Preview/ready.json')),out='D:/TikMnG-ProfileArena-Preview';
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'}),page=await browser.newPage({viewport:{width:1440,height:1100},deviceScaleFactor:1});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
await page.goto(ready.url);await page.waitForTimeout(1400);
await page.screenshot({path:out+'/01-admin.png',fullPage:true});
const frame=page.frames().find(f=>f.url().includes('view=preview'));if(frame){await frame.locator('[data-pick="left"]').click();await page.waitForTimeout(400);await page.screenshot({path:out+'/02-profile-picker.png'});}
console.log(JSON.stringify({errors,iframe:frame?.url(),title:await page.title()}));
fs.writeFileSync(out+'/browser-errors.json',JSON.stringify(errors,null,2));await browser.close();
