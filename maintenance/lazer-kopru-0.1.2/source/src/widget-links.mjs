export async function widgetLinks({env=process.env,fetchImpl=fetch}={}){
  const unavailable={ready:false,links:{},message:'HTTPS hediye bağlantısı için oyunu güncel Launcher’dan aç ve yayın bağlantısını hazırla.'};
  const port=Number(env.MNG_WIDGET_PORT),key=env.MNG_WIDGET_ACCESS_KEY;
  if(!Number.isInteger(port)||port<1||port>65535||typeof key!=='string'||key.length<16||key.length>256)return unavailable;
  try{
    const url=new URL('http://127.0.0.1:'+port+'/api/widget/game-links');url.searchParams.set('game','lazer-kopru');url.searchParams.set('key',key);
    const response=await fetchImpl(url,{signal:AbortSignal.timeout(4000),redirect:'error'});
    if(!response.ok){await response.body?.cancel();return unavailable;}
    const text=await response.text();if(text.length>65536)return unavailable;
    const data=JSON.parse(text),value=data?.links?.gifts;if(!data.ready||typeof value!=='string')return unavailable;
    const link=new URL(value);
    if(link.protocol!=='https:'||link.username||link.password||link.hash||!/^\/overlays\/[A-Za-z0-9_-]{43}\/widget-overlay\.html$/.test(link.pathname)||link.searchParams.get('game')!=='lazer-kopru'||link.searchParams.get('mode')!=='gifts'||link.searchParams.has('key'))return unavailable;
    return {ready:true,links:{gifts:link.href}};
  }catch{return unavailable;}
}
