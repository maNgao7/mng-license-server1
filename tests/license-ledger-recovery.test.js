import test from 'node:test';
import assert from 'node:assert/strict';
import { createLicenseLedger } from '../license-ledger.js';

const empty=()=>({licenses:[],blacklist:[],activationLogs:[],shopierOrders:[],shopierCheckouts:[]});

test('committed license changes and read-only refreshes do not schedule duplicate backups', async () => {
    let state = empty(), backups = 0, commits = 0;
    const ledger = createLicenseLedger({read:()=>state,write:next=>{state=next},
        checkpoint(next,publish){commits++;publish()},scheduleBackup(){backups++}});
    await ledger.transact(()=>state.licenses.push({kod:'one'}));
    for (let i = 0; i < 5; i++) await ledger.transact(()=>state.licenses.length);
    assert.deepEqual([commits,backups],[1,0]);
    await ledger.transact(()=>{state.licenses[0].son_kontrol=1});
    assert.deepEqual([commits,backups],[1,1]);
});

test('only rejected revision conflicts reapply against a newly prepared state',async()=>{
    let state=empty(),ready=0,writes=0;
    const ledger=createLicenseLedger({read:()=>state,write:value=>{state=value},
        prepare(){if(ready++) state={...empty(),licenses:[{kod:'retained'}]};},
        isConflict:error=>error.code==='LICENSE_LEDGER_CONFLICT',scheduleBackup(){},
        checkpoint(next,publish){if(!writes++){const error=new Error('stale');error.code='LICENSE_LEDGER_CONFLICT';throw error;}publish();}});
    let operations=0;
    await ledger.transact(()=>{operations++;state.licenses.push({kod:'new'});});
    assert.equal(operations,2);assert.equal(writes,2);
    assert.deepEqual(state.licenses,[{kod:'retained'},{kod:'new'}]);
});

test('repeated conflicts are bounded and never publish an unconfirmed draft',async()=>{
    let state=empty(),operations=0;
    const ledger=createLicenseLedger({read:()=>state,write:value=>{state=value},prepare(){},
        isConflict:error=>error.code==='LICENSE_LEDGER_CONFLICT',scheduleBackup(){assert.fail('uncommitted backup scheduled')},
        checkpoint(){const error=new Error('stale');error.code='LICENSE_LEDGER_CONFLICT';throw error;}});
    await assert.rejects(ledger.transact(()=>{operations++;state.licenses.push({kod:'unconfirmed'});}),/stale/);
    assert.equal(operations,3);assert.deepEqual(state,empty());
});

test('an uncertain write is not replayed and does not block the next verified operation',async()=>{
    let state=empty(),operations=0,reject=true;
    const ledger=createLicenseLedger({read:()=>state,write:value=>{state=value},prepare(){},
        isConflict:error=>error.code==='LICENSE_LEDGER_CONFLICT',scheduleBackup(){},
        checkpoint(next,publish){if(reject)throw new Error('lost response');publish();}});
    await assert.rejects(ledger.transact(()=>{operations++;state.licenses.push({kod:'uncertain'});}),/lost response/);
    assert.equal(operations,1);assert.deepEqual(state,empty());
    reject=false;await ledger.transact(()=>state.licenses.push({kod:'confirmed'}));
    assert.deepEqual(state.licenses,[{kod:'confirmed'}]);
});

test('a failed refresh never runs the requested license change',async()=>{
    let state=empty();
    const ledger=createLicenseLedger({read:()=>state,write:value=>{state=value},prepare(){throw new Error('invalid backup')},
        checkpoint(){assert.fail('unverified checkpoint')},scheduleBackup(){assert.fail('unverified backup')}});
    await assert.rejects(ledger.transact(()=>assert.fail('operation must await verified data')),/invalid backup/);
    assert.deepEqual(state,empty());
});
