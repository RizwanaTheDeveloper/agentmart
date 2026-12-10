import { getAppPrefs } from './app-preferences';
import { distanceText } from './nearby';

// Distances shown in the buyer's chosen unit (Settings → Distance unit).
const metresPerMile = 1609.344;

export function showDistance(metres: number) {
  if (getAppPrefs().distance === 'km') return distanceText(metres);
  const miles = metres / metresPerMile;
  return miles < 0.1 ? `${Math.round((metres * 3.28084) / 10) * 10} ft` : `${miles.toFixed(1)} mi`;
}

// A search radius such as 1000 m → "1 km" or "0.6 mi".
export function showRadius(metres: number) {
  if (getAppPrefs().distance === 'km') return `${metres / 1000} km`;
  return `${Math.round((metres / metresPerMile) * 10) / 10} mi`;
}
