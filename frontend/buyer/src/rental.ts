import type { BuyerListing } from './data/listings';
import { moveInCost } from '../../shared/property-fields';

// What a tenant pays to move in, from the terms the seller stated. Undefined for a sale, or when advance and commission are not stated.
export const rentalMoveIn = (p: Pick<BuyerListing, 'purpose' | 'price' | 'insights'>) => p.purpose === 'Rent' ? moveInCost(p.price, p.insights) : undefined;
