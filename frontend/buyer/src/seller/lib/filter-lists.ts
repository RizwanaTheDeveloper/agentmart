// The choices of the Properties filter drop-downs, in the order the panel numbers them.
import {
  bookingOptions, builderGradeOptions, distinct, field, localityCategoryOptions, possessionOptions, priceSegmentOptions, ratingOptions, timelineOptions,
} from '../../../../shared/property-filters';

export const filterLists = (properties: any[]) => [distinct(properties, p => p.city), possessionOptions, timelineOptions, builderGradeOptions, localityCategoryOptions, distinct(properties, p => field(p, 'microMarket')), ratingOptions, priceSegmentOptions, bookingOptions];
