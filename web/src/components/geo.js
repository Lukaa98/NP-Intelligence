import { normalizeSnapshot } from "../map/mapViewer.js";

// How far every empire is from yours, measured as the gap between the two
// closest stars, in "hops": multiples of the typical distance between
// neighbouring stars in this galaxy. 0-2 hops means you share a border.
export const NEAR_HOPS = 3;

export function buildGeo(snapshot) {
  if (!snapshot) return null;
  const model = normalizeSnapshot(snapshot);
  const viewerUid = model.viewerUid;
  const mine = model.stars.filter((star) => star.puid === viewerUid);

  // Median nearest-neighbour distance between stars (sampled, it's O(n²)).
  const sample = model.stars.slice(0, 300);
  const nearest = sample.map((star) => {
    let best = Infinity;
    for (const other of model.stars) {
      if (other === star) continue;
      const distance = Math.hypot(other.x - star.x, other.y - star.y);
      if (distance < best) best = distance;
    }
    return best;
  }).filter(Number.isFinite).sort((a, b) => a - b);
  const step = nearest[Math.floor(nearest.length / 2)] || 1;

  const hops = new Map();
  if (mine.length) {
    const byOwner = new Map();
    for (const star of model.stars) {
      if (star.puid < 0 || star.puid === viewerUid) continue;
      if (!byOwner.has(star.puid)) byOwner.set(star.puid, []);
      byOwner.get(star.puid).push(star);
    }
    for (const [uid, stars] of byOwner) {
      let best = Infinity;
      for (const star of stars) {
        for (const own of mine) {
          const distance = Math.hypot(own.x - star.x, own.y - star.y);
          if (distance < best) best = distance;
        }
      }
      hops.set(uid, Math.max(1, Math.round(best / step)));
    }
  }

  return {
    model,
    viewerUid,
    hasHome: mine.length > 0,
    hops,
    // Players with no stars left have no position: treat them as far away.
    hopsTo: (uid) => (uid === viewerUid ? 0 : hops.get(uid) ?? Infinity),
    isNear: (uid) => uid === viewerUid || (hops.get(uid) ?? Infinity) <= NEAR_HOPS
  };
}

export function hopsText(hops) {
  if (hops === 0) return "you";
  if (!Number.isFinite(hops)) return "no stars";
  if (hops <= 1) return "borders you";
  return `~${hops} hops away`;
}
