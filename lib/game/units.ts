import type { MeasurementSystem } from './types';

export function formatDistance(meters: number, system: MeasurementSystem = 'metric'): string {
  if (system === 'imperial') {
    const yards = meters * 1.09361;
    if (yards >= 1760) return `${(yards / 1760).toFixed(2)} mi`;
    return `${Math.round(yards)} yd`;
  }
  if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
  return `${Math.round(meters)} m`;
}

export function formatDistancePrecise(meters: number, system: MeasurementSystem = 'metric'): string {
  if (system === 'imperial') {
    return `${(meters * 1.09361).toFixed(1)} yd`;
  }
  return `${meters.toFixed(1)} m`;
}

export function formatWeight(kg: number, system: MeasurementSystem = 'metric'): string {
  if (system === 'imperial') {
    return `${Math.round(kg * 2.20462)} lb`;
  }
  return `${Math.round(kg)} kg`;
}

export function formatMuzzleVelocity(ms: number, system: MeasurementSystem = 'metric'): string {
  if (system === 'imperial') {
    return `${Math.round(ms * 3.28084)} fps`;
  }
  return `${Math.round(ms)} m/s`;
}

export function formatSpeed(ms: number, system: MeasurementSystem = 'metric'): string {
  if (system === 'imperial') {
    return `${Math.round(Math.abs(ms) * 2.23694)} mph`;
  }
  return `${Math.round(Math.abs(ms) * 3.6)} km/h`;
}
