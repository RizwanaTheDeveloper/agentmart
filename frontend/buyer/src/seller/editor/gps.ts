// The device's current position, for the "Use GPS" button. The seller still confirms the pin before it is shown.
import * as Location from 'expo-location';

export type DevicePosition = { lat: number; lon: number; accuracy: number | null };

export async function readDevicePosition(): Promise<DevicePosition> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== Location.PermissionStatus.GRANTED) {
    throw new Error('Location permission denied. Allow location for this app or enter coordinates manually.');
  }
  try {
    const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return { lat: position.coords.latitude, lon: position.coords.longitude, accuracy: position.coords.accuracy ?? null };
  } catch {
    throw new Error('Could not obtain your location. Turn on device location and try again, or enter coordinates.');
  }
}
