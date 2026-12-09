// Motor geográfico y de avisos de DETECT GPS.
// No contiene radares: recibe ubicaciones verificadas desde una fuente externa.

export const EARTH_RADIUS_METERS = 6371000;

export function distanceMeters(a, b) {
  if (!a || !b || !Number.isFinite(a.latitude) || !Number.isFinite(a.longitude) ||
      !Number.isFinite(b.latitude) || !Number.isFinite(b.longitude)) return Infinity;
  const toRad = value => value * Math.PI / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function nearestRadar(position, radars, maxDistance = 5000) {
  if (!Array.isArray(radars) || !position) return null;
  let nearest = null;
  for (const radar of radars) {
    const distance = distanceMeters(position, radar);
    if (!Number.isFinite(distance) || distance > maxDistance) continue;
    if (!nearest || distance < nearest.distanceMeters) {
      nearest = { radar, distanceMeters: Math.round(distance) };
    }
  }
  return nearest;
}

// Intervalo entre pitidos: cuanto menor sea la distancia, más rápidos serán.
export function beepIntervalForDistance(distanceMeters) {
  if (!Number.isFinite(distanceMeters) || distanceMeters > 500) return null;
  if (distanceMeters > 350) return 900;
  if (distanceMeters > 200) return 650;
  if (distanceMeters > 100) return 400;
  if (distanceMeters > 50) return 220;
  return 110;
}

export function shouldAnnounceRadar(distanceMeters, alreadyAnnounced) {
  return Number.isFinite(distanceMeters) && distanceMeters <= 500 && !alreadyAnnounced;
}

// Se considera que se ha rebasado cuando la distancia vuelve a aumentar
// de forma sostenida después de haber estado a menos de 80 m.
export function hasPassedRadar(previous, current, closestDistance) {
  return Number.isFinite(previous) && Number.isFinite(current) &&
    Number.isFinite(closestDistance) && closestDistance <= 80 &&
    current > previous + 8 && current > closestDistance + 25;
}
