'use strict';
const { validateRules, validateInteractions } = require('./shared/lib/actions.cjs');
const { canonicalId } = require('./shared/lib/catalog.cjs');
const { username } = require('./shared/lib/live.cjs');

// These existing count-only verbs stay inside the unchanged Carrot normalizer.
// Native vocabulary stays outside the unchanged normalizer. helper_timed
// already multiplies seconds by genuinely new gift units / interaction earns.
const INTERNAL = Object.freeze({ noise: 'fart_small', jumpscare: 'fart_big', reverse_mouse: 'helper_timed',
  health_add: 'fart_small', health_remove: 'fart_big', stage_up: 'fart_small', stage_down: 'fart_big' });
function defaults() {
  return { schema: 1, account: '', escapeSeconds: 600, winGoal: 10, giftContinuity: false, rules: [],
    like: { enabled: false, threshold: 100, action: 'noise', amount: 1, soundId: '', durationSeconds: 0, volumePercent: 180, startSeconds: 0, endSeconds: 0 },
    follow: { enabled: false, action: 'noise', amount: 1, soundId: '', durationSeconds: 0, volumePercent: 180, startSeconds: 0, endSeconds: 0 } };
}
function validateSoundRange(startSeconds = 0, endSeconds = 0) {
  if (!Number.isFinite(startSeconds) || startSeconds < 0 || startSeconds > 120)
    throw new Error('startSeconds must be a finite number from 0 to 120.');
  if (!Number.isFinite(endSeconds) || endSeconds < 0 || endSeconds > 120)
    throw new Error('endSeconds must be a finite number from 0 to 120; 0 uses the clip end.');
  if (endSeconds > 0 && startSeconds >= endSeconds)
    throw new Error('startSeconds must be less than endSeconds when an end is selected.');
}
function binding(rule, enabled = true) {
  if (!rule || !Object.hasOwn(INTERNAL, rule.action)) throw new Error('Action must be noise, jumpscare, reverse_mouse, health_add, health_remove, stage_up or stage_down.');
  const maximum = rule.action === 'reverse_mouse' ? 3600 : 1000;
  if (!Number.isSafeInteger(rule.amount) || rule.amount < 1 || rule.amount > maximum)
    throw new Error(rule.action === 'reverse_mouse' ? 'amount must be seconds from 1 to 3600.' :
      rule.action === 'stage_up' || rule.action === 'stage_down' ? 'amount must be a stage count from 1 to 1000.' :
      rule.action === 'health_add' || rule.action === 'health_remove' ? 'amount must be a health count from 1 to 1000.' : 'amount must be an effects count from 1 to 1000.');
  const soundId = rule.soundId ?? '';
  if (typeof soundId !== 'string' || (soundId !== '' && !/^[a-zA-Z0-9_-]{1,64}$/.test(soundId)))
    throw new Error('Invalid soundId.');
  // Empty noise is the explicitly offered native Yerel Gürültü action.
  // A named but unavailable sound is still rejected by native playback.
  const durationSeconds = rule.durationSeconds ?? 0;
  const volumePercent = rule.volumePercent ?? 180;
  const startSeconds = rule.startSeconds === undefined ? 0 : rule.startSeconds;
  const endSeconds = rule.endSeconds === undefined ? 0 : rule.endSeconds;
  validateSoundRange(startSeconds, endSeconds);
  if (typeof durationSeconds !== 'number' || !Number.isFinite(durationSeconds) || durationSeconds < 0 || durationSeconds > 120)
    throw new Error('Sound duration must be 0..120 seconds; 0 uses the full clip.');
  if (typeof volumePercent !== 'number' || !Number.isFinite(volumePercent) || volumePercent < 0 || volumePercent > 300)
    throw new Error('Sound volume must be 0..300 percent.');
  return { action: rule.action, amount: rule.amount, soundId: soundId.trim(), durationSeconds, volumePercent, startSeconds, endSeconds };
}
function validateSettings(value) {
  if (!value || value.schema !== 1 || !Array.isArray(value.rules) || value.rules.length > 128)
    throw new Error('Expected schema:1 settings with at most 128 rules.');
  if (typeof value.account !== 'string') throw new Error('account must be a string.');
  const result = defaults();
  result.account = value.account.trim() ? username(value.account) : '';
  if (Object.hasOwn(value, 'giftContinuity')) {
    if (typeof value.giftContinuity !== 'boolean') throw new Error('giftContinuity must be a boolean.');
    result.giftContinuity = value.giftContinuity;
  }
  for (const [field, maximum] of [['escapeSeconds', 86400], ['winGoal', 100000]]) {
    const setting = Object.hasOwn(value, field) ? value[field] : result[field];
    if (!Number.isSafeInteger(setting) || setting < 1 || setting > maximum)
      throw new Error(field + ' must be an integer from 1 to ' + maximum + '.');
    result[field] = setting;
  }
  const ids = new Set();
  result.rules = value.rules.map(rule => {
    const giftId = canonicalId(rule?.giftId);
    if (!giftId || ids.has(giftId)) throw new Error('Invalid or duplicate giftId.');
    ids.add(giftId);
    return { giftId, ...binding(rule) };
  });
  for (const type of ['like', 'follow']) {
    const rule = value[type] ?? result[type];
    if (typeof rule.enabled !== 'boolean') throw new Error(type + '.enabled must be a boolean.');
    result[type] = { enabled: rule.enabled, ...binding(rule, rule.enabled),
      ...(type === 'like' ? { threshold: rule.threshold } : {}) };
  }
  // Keep the upstream rule limits and validation alongside the vocabulary adapter.
  const internal = internalSettings(result);
  validateRules(internal.rules); validateInteractions(internal.interactions);
  return result;
}
function internalSettings(settings) {
  const map = rule => ({ ...rule, action: INTERNAL[rule.action] });
  return { rules: settings.rules.map(map), interactions: { like: map(settings.like), follow: map(settings.follow) } };
}
module.exports = { defaults, validateSettings, internalSettings, validateSoundRange };
