import test from 'node:test';
import assert from 'node:assert/strict';
import { licenseImportBatches, importLicenseBackup } from '../admin/public/license-import.mjs';

test('a backup larger than 8 MB is restored in bounded requests with no total record quota',async()=>{
    const rows=Array.from({length:10_003},(_,i)=>({kod:'IMPORT-'+i,notlar:'ş'.repeat(500)}));
    assert.ok(Buffer.byteLength(JSON.stringify(rows))>8*1024*1024);
    const batches=licenseImportBatches(rows);
    assert.equal(batches.flat().length,10_003);
    assert.ok(batches.every(batch=>batch.length<=500&&Buffer.byteLength(JSON.stringify({lisanslar:batch}))<2_000_000));
    const saved=new Set(),progress=[];
    const send=async({lisanslar})=>{let eklenen=0;for(const row of lisanslar){if(!saved.has(row.kod))eklenen++;saved.add(row.kod);}return{eklenen,toplam:saved.size};};
    assert.deepEqual(await importLicenseBackup(rows,send,(done,total)=>progress.push([done,total])),{eklenen:10_003,toplam:10_003});
    assert.deepEqual(progress.at(-1),[10_003,10_003]);
    assert.deepEqual(await importLicenseBackup(rows,send),{eklenen:0,toplam:10_003});
});

test('parent agencies arrive before child codes without changing the backup',()=>{
    const rows=[{kod:'CHILD',agency_parent_id:'a'},{kod:'AGENCY',tip:'ajans',id:'a'},{kod:'OTHER'}];
    const before=structuredClone(rows),batches=licenseImportBatches(rows);
    assert.equal(batches[0][0].kod,'AGENCY');assert.deepEqual(rows,before);
});

test('interrupted imports report confirmed progress and do not submit later batches',async()=>{
    const rows=Array.from({length:1200},(_,i)=>({kod:'CODE-'+i}));let calls=0;
    await assert.rejects(importLicenseBackup(rows,async({lisanslar})=>{
        if(++calls===2)throw new Error('Provider unavailable');return{eklenen:lisanslar.length,toplam:lisanslar.length};
    }),/500\/1200 kayıt işlendi/);
    assert.equal(calls,2);
});

test('invalid or individually oversized records are rejected before the first request',async()=>{
    for(const rows of [[{kod:'VALID'},{}],[{kod:'HUGE',notlar:'x'.repeat(7_500_000)}]]){
        await assert.rejects(importLicenseBackup(rows,()=>assert.fail('must not send a partial invalid backup')));
    }
});
