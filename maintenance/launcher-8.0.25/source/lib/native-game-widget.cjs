'use strict';
const fs=require('node:fs');
const path=require('node:path');
function nativeDocument(game,mode,view){
    const split=game==='vs'&&mode==='vs'&&['profiles','bar'].includes(view);
    const file=game==='lazer-kopru'?'lazer-gifts':split?'vs-split':game==='vs'?(mode==='winners'?'vs-winners':'vs'):(mode==='leaderboard'?'puanlama-leaderboard':'puanlama');
    let html=fs.readFileSync(path.join(__dirname,'../renderer/widgets/native',file+'.html'),'utf8');
    html=html.replace('<body>',`<body data-game-view="${game}">`);
    const scripts=['state-patch.js','change-transport.js','native-game-transport.js'].map(name=>'<script>'+fs.readFileSync(path.join(__dirname,'../renderer/widgets',name),'utf8')+'</script>').join('');
    html=html.replace('</head>',scripts+'</head>');
    if(file==='lazer-gifts')return html;
    if(file==='vs-split'){
        html=html.replace(/const asset=url=>\{[\s\S]*?\n\};/,"const asset=url=>window.TikMnGNative.image(url);");
        html=html.replace(/const picture=\(side,s\)=>\{[\s\S]*?\n\};/,"const picture=(side,s)=>window.TikMnGNative.image(s?.[side+'PhotoUrl'])||fallback(side);");
        html=html.replace('renderSplit();connect();',"renderSplit();window.TikMnGNative.subscribe(receive);");
    }else if(file==='vs'){
        html=html.replace(/const asset=url=>\{[\s\S]*?\n\};/,"const asset=url=>window.TikMnGNative.image(url);");
        html=html.replace(/const picture=\(side,s\)=>\{[\s\S]*?\n\};/,"const picture=(side,s)=>window.TikMnGNative.image(s?.[side+'PhotoUrl'])||fallback(side);");
        html=html.replace('renderSlots({});connect();',"window.TikMnGNative.subscribe(receive);");
        html=html.replace("const defaultImg='/assets/gifts/'+side+'-'+defaults[i]+'.png';","const defaultImg='';");
    }else if(file==='vs-winners'){
        html=html.replace('}c()</script>',"}window.TikMnGNative.subscribe(m=>{if(m.type==='battleState')draw(m.state)});</script>");
    }else if(file==='puanlama'){
        const audio='data:audio/mpeg;base64,'+fs.readFileSync(path.join(__dirname,'../renderer/widgets/native/puan.mp3')).toString('base64');
        html=html.replace('new Audio("assets/sounds/puan.mp3")','new Audio('+JSON.stringify(audio)+')');
        html=html.replace(/function fotoProxyUrl\(uniqueId, url\) \{[\s\S]*?\n        \}/,"function fotoProxyUrl(uniqueId,url){return window.TikMnGNative.image(url)||uretVarsayilanAvatarSvg(uniqueId);}");
        html=html.replace(/\n        connectWebSocket\(\);/,"\n        window.TikMnGNative.subscribe(handleServerMessage);");
    }else if(file==='puanlama-leaderboard'){
        // The game owns rating order and profile photos; this document consumes puanlamaState.
    }else{
        // Keep the game's ranking DOM, styling and order; feed it the same
        // channel-scoped snapshot instead of an unrelated root-server widget.
        html=html.replace(/async function refresh\(\) \{[\s\S]*?\nrefresh\(\);\nsetInterval\(refresh, 800\);/,"window.TikMnGNative.subscribe(m=>{if(m.type==='giftState')render((m.entries||[]).map(x=>({...x,avatar:window.TikMnGNative.image(x.avatar)})).sort((a,b)=>b.coins-a.coins))});");
    }
    return html;
}
module.exports={nativeDocument};
