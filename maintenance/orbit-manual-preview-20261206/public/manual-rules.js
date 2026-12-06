(function(root) {
  'use strict';
  // MNG Orbit manual gameplay contract: these values do not come from gifts.
  const ENTRY_MASS = 300, GROWTH_STEP = 50, BOOST_MULTIPLIER = 5, BOOST_MS = 15000;

  function normalizeJoinText(text) {
    return String(text ?? '').normalize('NFKC').trim().toLocaleLowerCase('tr-TR').replace(/\u0307/g, '').replace(/ı/g, 'i');
  }
  function isJoinChat(text) { return normalizeJoinText(text) === 'katil'; }
  function growthMass(mass) {
    return Number.isFinite(mass) && mass >= 0 ? mass + GROWTH_STEP : ENTRY_MASS + GROWTH_STEP;
  }
  function boost(now) { return { speedMultiplier: BOOST_MULTIPLIER, speedBoostUntil: now + BOOST_MS }; }
  function boostMultiplier(item, now) { return item.speedBoostUntil > now ? BOOST_MULTIPLIER : 1; }
  function likeThreshold(value) {
    return Number.isFinite(Number(value)) && Number(value) > 0 ? Math.max(1, Math.floor(Number(value))) : 100;
  }
  function eventTimestamp(message) {
    const raw = message.issuedAtMs ?? message.timestamp ?? message.createdAt ?? message.ts;
    if (raw === undefined || raw === null || raw === '') return null;
    let value = Number(raw);
    if (!Number.isFinite(value)) value = Date.parse(raw);
    if (!Number.isFinite(value) || value <= 0) return null;
    return value < 1e11 ? value * 1000 : value;
  }
  function eventKey(message) {
    const id = message.eventId ?? message.msgId ?? message.messageId;
    if (id !== undefined && id !== null && String(id)) return `${message.roomId ?? ''}:${message.event}:${id}`;
    const timestamp = eventTimestamp(message);
    return timestamp === null ? null : `${message.roomId ?? ''}:${message.event}:${message.player?.id}:${timestamp}:${message.count ?? ''}:${message.text ?? ''}`;
  }
  // Only start() transitions waiting -> running. Player counts never do.
  class ManualRound {
    started = false;
    start(count) {
      if (this.started || count < 1) return false;
      this.started = true;
      return true;
    }
    advance() { return this.started; }
    reset() { this.started = false; }
  }
  root.OrbitManualRules = Object.freeze({ ENTRY_MASS, GROWTH_STEP, BOOST_MULTIPLIER, BOOST_MS,
    normalizeJoinText, isJoinChat, growthMass, boost, boostMultiplier, likeThreshold, eventTimestamp, eventKey, ManualRound });
})(globalThis);
