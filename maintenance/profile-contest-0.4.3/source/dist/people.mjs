export const profileGroups = ['chat', 'like', 'gift'];
const count = value => Number.isSafeInteger(value) && value > 0 ? Math.min(value, 1000000000) : 0;

export function interaction(profile, type, payload, now = Date.now()) {
  if (!profileGroups.includes(type)) return profile;
  const result = {...profile};
  result[type + 'FirstAt'] = result[type + 'FirstAt'] || now;
  result[type + 'At'] = now;
  const increment = type === 'gift' ? count(payload.giftCount) || 1 : type === 'like' ? count(Number(payload.likeCount ?? payload.like_count ?? payload.count)) || 1 : 1;
  result[type + 'Count'] = Math.min(1000000000, count(result[type + 'Count']) + increment);
  if (type === 'gift') {
    result.coinTotal = Math.min(1000000000, count(result.coinTotal) + count(payload.coins));
    result.lastGiftId=String(payload.giftId??payload.gift_id??payload.gift?.id??'').slice(0,32);
    result.lastGiftName=String(payload.giftName??payload.gift?.name??payload.giftDetails?.name??'Hediye').slice(0,80);
  }
  delete result.lastComment;
  return result;
}

export function peopleInGroup(profiles, source, group, query = '') {
  const q = query.trim().toLocaleLowerCase('tr');
  return profiles.filter(p => p.source === source && count(p[group + 'Count']) > 0 &&
    (p.id + ' ' + p.name).toLocaleLowerCase('tr').includes(q))
    .sort((a, b) => (a[group + 'FirstAt'] || 0) - (b[group + 'FirstAt'] || 0) || a.id.localeCompare(b.id));
}

export function clearInteractions(profile) {
  const result = {...profile};
  for (const group of profileGroups) for (const suffix of ['Count', 'At', 'FirstAt']) delete result[group + suffix];
  delete result.lastComment;
  delete result.coinTotal;
  delete result.lastGiftId;delete result.lastGiftName;
  return result;
}
