import type { PublicHotel } from './public-hotels';

const limit = 250;
const maxAge = 7 * 24 * 60 * 60 * 1000;

export type SavedHotel = Pick<PublicHotel, 'id' | 'name' | 'city' | 'province' | 'starRating'> & {
  priceVnd: number | null;
};
export type HotelSnapshot = { savedAt: number; hotels: SavedHotel[] };

export function hotelSnapshotKey(api: string) {
  return 'booking-travel:public-hotels:v1:' + api;
}

// Persist only the public fields used in offline suggestions, never a booking or a quote.
export function makeSnapshot(hotels: readonly PublicHotel[]): HotelSnapshot {
  return {
    savedAt: Date.now(),
    hotels: hotels.slice(0, limit).map(({ id, name, city, province, starRating, currency, minPricePerNight }) => {
      const price = Number(minPricePerNight);
      return { id, name, city, province, starRating,
        priceVnd: currency === 'VND' && Number.isFinite(price) && price > 0 ? price : null };
    }),
  };
}

function validHotel(hotel: SavedHotel) {
  return hotel && typeof hotel.id === 'string' && !!hotel.id && typeof hotel.name === 'string'
    && (hotel.city === null || typeof hotel.city === 'string')
    && (hotel.province === null || typeof hotel.province === 'string')
    && Number.isInteger(hotel.starRating) && hotel.starRating >= 0 && hotel.starRating <= 5
    && (hotel.priceVnd === null || (Number.isFinite(hotel.priceVnd) && hotel.priceVnd > 0));
}

export function readSnapshot(raw: string | null): HotelSnapshot | null {
  if (!raw) return null;
  try {
    const snapshot: HotelSnapshot = JSON.parse(raw);
    const age = Date.now() - snapshot.savedAt;
    if (!Number.isFinite(snapshot.savedAt) || age < 0 || age > maxAge ||
        !Array.isArray(snapshot.hotels) || snapshot.hotels.length > limit ||
        !snapshot.hotels.every(validHotel)) return null;
    return snapshot;
  } catch {
    return null;
  }
}
