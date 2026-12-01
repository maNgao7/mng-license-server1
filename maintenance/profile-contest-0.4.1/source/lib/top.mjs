const validId = id => typeof id === 'string' && /^[a-z0-9_.]{1,64}$/.test(id);
const imagePath = value => typeof value === 'string' && (/^\.\/tikmng\/media\/file\/[a-f0-9-]{36}$/.test(value) || /^assets\/photos\/\d+\.(png|jpg|webp)$/.test(value)) ? value : '';
const safeWins = n => Number.isSafeInteger(n) && n > 0 && n < Number.MAX_SAFE_INTEGER;
export class TopList {
  constructor(saved) {
    this.rows = new Map(); this.awarded = new Set(); this.limit = 10;
    if (saved?.schema !== 1) return;
    for (const row of Array.isArray(saved.rows) ? saved.rows : []) {
      if (!validId(row?.id) || !safeWins(row.wins)) continue;
      this.rows.set(row.id,{id:row.id,username:row.id,name:String(row.name||row.id).slice(0,100),image:imagePath(row.image),wins:row.wins,updatedAt:Number.isSafeInteger(row.updatedAt)?row.updatedAt:0});
    }
    for (const id of Array.isArray(saved.awarded) ? saved.awarded.slice(-4096) : []) if (typeof id === 'string' && id.length <= 100) this.awarded.add(id);
    if (Number.isInteger(saved.limit) && saved.limit >= 1 && saved.limit <= 100) this.limit = saved.limit;
  }
  refresh(profile) {
    const row=this.rows.get(profile?.id); if (!row) return;
    row.name=String(profile.name||row.name).slice(0,100); const image=imagePath(profile.image); if (image) row.image=image;
  }
  add(profile) {
    if (!validId(profile?.id) || profile.source === 'demo') return false;
    const row=this.rows.get(profile.id)||{id:profile.id,username:profile.id,name:profile.id,image:'',wins:0,updatedAt:0};
    if (row.wins >= Number.MAX_SAFE_INTEGER-1) return false;
    row.wins++; row.updatedAt=Date.now(); this.rows.set(row.id,row); this.refresh(profile); return true;
  }
  award(state,profiles) {
    if (state.phase!=='finished' || !state.runId || this.awarded.has(state.runId)) return false;
    this.awarded.add(state.runId); if (this.awarded.size>4096) this.awarded.delete(this.awarded.values().next().value);
    if (!state.testRound) for (const index of state.winners) this.add(profiles.get(state.slots[index]));
    return true;
  }
  snapshot() {return {rows:[...this.rows.values()].sort((a,b)=>b.wins-a.wins||a.updatedAt-b.updatedAt||a.id.localeCompare(b.id)),limit:this.limit};}
  saved() {return {schema:1,rows:[...this.rows.values()],awarded:[...this.awarded],limit:this.limit};}
}
