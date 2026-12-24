import type { Audience, Season } from '../catalog/listingCriteria.ts';

/** The seasons and audiences of a product, in the order the forms offer them (UC-06, UC-49). */
export const SEASONS: readonly Season[] = ['SUMMER', 'MID_SEASON', 'WINTER'];
export const AUDIENCES: readonly Audience[] = ['WOMEN', 'MEN', 'UNISEX', 'KIDS'];
