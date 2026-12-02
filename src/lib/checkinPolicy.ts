import { haversineMeters } from './geo';

type Point = { lat: number; lng: number };

export function checkinPolicy(slug: string, radius = 300, blockOutOfRange = false) {
  // DiColore: um vendedor só tem um check-in aberto por vez; outras lojas mantêm o comportamento anterior.
  return { fixesPoint: slug === 'dicolore', radius, blocksOutOfRange: blockOutOfRange === true, singleOpenVisit: slug === 'dicolore' };
}

export function checkinDistance(point: Point, reference: Point | null) {
  return reference ? haversineMeters(point.lat, point.lng, reference.lat, reference.lng) : 0;
}

export type CheckinDecision =
  | { kind: 'confirm-first-point' }
  | { kind: 'allowed'; distance: number }
  | { kind: 'out-of-range'; distance: number }
  | { kind: 'blocked'; distance: number };

/**
 * DiColore: sem ponto salvo, o usuário confirma a coordenada que será gravada;
 * com ponto salvo e acima do raio configurado, a loja escolhe: liberar (avisa,
 * registra no log de alterações de geolocalização e atualiza o ponto) ou bloquear.
 */
export function checkinDecision(point: Point, reference: Point | null, radius: number, blockOutOfRange = false): CheckinDecision {
  if (!reference) return { kind: 'confirm-first-point' };
  const distance = haversineMeters(point.lat, point.lng, reference.lat, reference.lng);
  if (distance <= radius) return { kind: 'allowed', distance };
  return { kind: blockOutOfRange ? 'blocked' : 'out-of-range', distance };
}

export function formatDistance(meters: number) {
  return meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
}
