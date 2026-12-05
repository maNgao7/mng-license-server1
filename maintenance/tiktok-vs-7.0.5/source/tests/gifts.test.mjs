import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mergeGiftCatalog, createGiftReceipts } from '../gift-runtime.mjs';
const bundled = JSON.parse(fs.readFileSync(new URL('../public/assets/gift-images/katalog_tam.json', import.meta.url)));

test('complete bundled catalog retains saved images, identity aliases and newly observed gifts', () => {
  assert.equal(bundled.length, 686);
  assert.equal(new Set(bundled.map(g => String(g.id))).size, bundled.length);
  const merged = mergeGiftCatalog(bundled, [{id:'5655', name:'Gül', coins:1, image:'/manual.png', tiktokIds:['rose-alias']}, {id:'new-live',name:'New',coins:42,image:'/new.png'}]);
  assert.equal(merged.length, bundled.length + 1);
  assert.equal(merged.find(g => g.id === '5655').image, '/manual.png');
  assert.deepEqual(merged.find(g => g.id === '5655').tiktokIds, ['rose-alias']);
  assert.ok(merged.some(g => g.id === '9101'));
  assert.ok(merged.every(g => g.id && g.name && g.image));
  const mergedIds = new Set(merged.map(g => g.id));
  for (const gift of bundled) assert.ok(mergedIds.has(String(gift.id)), gift.id);
  assert.equal(mergeGiftCatalog(bundled, {}).length,bundled.length);
  assert.equal(mergeGiftCatalog(null, [{id:'saved',name:'Saved'}]).length,1);
});

test('gift receipts keep stable IDs across replay/reconnect/reset and separate channel namespaces', () => {
  const accept = createGiftReceipts();
  for (const key of ['eventId','msgId','logId']) {
    const event = {[key]:key};
    assert.equal(accept(event,'@Host'),true);
    assert.equal(accept(event,'host'),false);
    assert.equal(accept(event,'other'),true);
  }
  assert.equal(accept({common:{msgId:'nested'}},'host'),true);
  assert.equal(accept({common:{msgId:'nested'}},'host'),false);
  const combo = {groupId:'combo',giftId:'5655',user:{displayId:'a'}};
  assert.equal(accept(combo,'host'),true); assert.equal(accept(combo,'host'),false);
  assert.equal(accept({...combo,user:{displayId:'b'}},'host'),true);
  assert.equal(accept({...combo,eventId:'final-1',groupId:'final'},'host'),true);
  assert.equal(accept({...combo,eventId:'final-2',groupId:'final'},'host'),false);
  assert.equal(accept({eventId:'final-2'},'host'),false);
  assert.equal(accept({},'host'),false);
});
