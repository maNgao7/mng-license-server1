import test from 'node:test';
import assert from 'node:assert/strict';
import {frameStyles,classicFrameStyles,animatedFrameStyles,frameStyle,frameAssetId,motionMarkup} from '../dist/frame-styles.mjs';
import {createState,restore} from '../dist/core.mjs';

test('Fifteen classic and fifteen animated designs have distinct artwork IDs and motion identities',()=>{
  assert.equal(classicFrameStyles.length,15);assert.equal(animatedFrameStyles.length,15);assert.equal(frameStyles.length,30);
  assert.equal(new Set(frameStyles.map(frame=>frame.id)).size,30);assert.equal(new Set(frameStyles.map(frame=>frameAssetId(frame.id))).size,30);
  assert.equal(new Set(animatedFrameStyles.map(frame=>frame.motion)).size,15);
  for(const set of [classicFrameStyles,animatedFrameStyles])for(const group of ['women','men','all'])assert.equal(set.filter(frame=>frame.group===group).length,5);
});
test('Original frame URLs and default choice remain compatible with saved widget links',()=>{
  assert.equal(frameAssetId('royal'),'a48f0001-bf12-4bb5-8a15-10de9c76fd42');
  assert.equal(frameAssetId('tikmng'),'a48f0015-bf12-4bb5-8a15-10de9c76fd42');
  assert.equal(frameStyle('unknown').id,'royal');assert.equal(createState([],[]).frameStyle,'royal');
});
test('Animated choices survive persistence and never put arbitrary input into animation markup',()=>{
  for(const frame of animatedFrameStyles){const state=createState([],[]);state.frameStyle=frame.id;assert.equal(restore(state,[],[]).frameStyle,frame.id);const markup=motionMarkup(frame.id);assert.match(markup,/aria-hidden="true"/);assert.equal((markup.match(/class="motion-piece"/g)||[]).length,8);}
  const input='"><img src=x onerror=alert(1)>';assert.ok(!motionMarkup(input).includes(input));assert.match(motionMarkup(input),/data-motion="none"/);
});
