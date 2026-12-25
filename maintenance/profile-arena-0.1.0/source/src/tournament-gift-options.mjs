const sides=[['rose','5655','Gül'],['tiktok','5269','TikTok']];
export function describeTournamentGifts(config={},catalog=[]) {
  const result={};
  for(const [prefix,fallback,label] of sides){
    const ids=(config[prefix+'GiftIds']?.length?config[prefix+'GiftIds']:[fallback]).slice(0,2).map(String);
    const saved=Array.isArray(config[prefix+'Gifts'])?config[prefix+'Gifts']:[];
    const gifts=ids.map((id,index)=>{const row=catalog.find(g=>String(g.id)===id)||saved.find(g=>String(g.id)===id)||{};
      const coins=Number(row.coins);
      return {id,name:String(row.name||(index===0?config[prefix+'GiftLabel']:null)||label),
        image:'/api/gift-image?id='+encodeURIComponent(id),coins:Number.isSafeInteger(coins)&&coins>0?coins:1};});
    result[prefix+'GiftIds']=ids;result[prefix+'Gifts']=gifts;
    result[prefix+'GiftLabel']=gifts[0].name;result[prefix+'GiftImage']=gifts[0].image;
    result[prefix+'PointsPerGift']=null;
  }return result;
}
export function selectTournamentGifts(body,catalog){
  const all=[];
  for(const [prefix] of sides){const ids=body[prefix+'GiftIds'];
    if(!Array.isArray(ids)||ids.length<1||ids.length>2)throw new Error('Her taraf için bir veya iki hediye seç.');
    for(const value of ids){const id=String(value);if(!/^\d{1,12}$/.test(id)||!catalog.some(g=>String(g.id)===id)||all.includes(id))throw new Error('Katalogdan her taraf için farklı hediyeler seç.');all.push(id);}
  }
  const result=describeTournamentGifts({roseGiftIds:body.roseGiftIds,tiktokGiftIds:body.tiktokGiftIds},catalog);
  return result;
}
