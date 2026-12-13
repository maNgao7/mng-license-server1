'use strict';
const {createHash}=require('node:crypto');

// Keep the existing two ordinary priority slots and one normal slot. Selected
// match portraits get two additional slots instead of waiting behind them.
function selectedPortraitCache(Base) {
  return class extends Base {
    getOne(url,priority,forceRefresh) {
      const key=createHash('sha256').update(url.href).digest('hex');
      const queued=this.jobs.find(job=>job.key===key);
      if(priority==='selected'&&this.pending.has(key)) {
        if(queued){queued.priority='selected';this.pump();}
        return this.pending.get(key);
      }
      if(queued?.priority==='selected')return this.pending.get(key);
      return super.getOne(url,priority,forceRefresh);
    }
    promoteOriginals(urls) {
      const keys=new Set(urls.map(url=>createHash('sha256').update(url).digest('hex')));
      for(const job of this.jobs)if(keys.has(job.key))job.priority='selected';
      this.pump();
    }
    pump() {
      while(!this.closed&&this.active<5&&this.jobs.length) {
        let index=(this.activeSelected||0)<2?this.jobs.findIndex(job=>job.priority==='selected'):-1;
        if(index<0)index=this.jobs.findIndex(job=>job.priority!=='selected'&&
          (job.priority?this.activePriority-(this.activeSelected||0)<2:this.activeNormal<1));
        if(index<0)return;
        const [job]=this.jobs.splice(index,1),selected=job.priority==='selected';
        this.active++;
        if(job.priority)this.activePriority++;else this.activeNormal++;
        if(selected)this.activeSelected=(this.activeSelected||0)+1;
        this.run(job).finally(()=>{
          this.pending.delete(job.key);this.active--;
          if(job.priority)this.activePriority--;else this.activeNormal--;
          if(selected)this.activeSelected--;
          this.pump();
        });
      }
    }
  };
}
module.exports={selectedPortraitCache};
