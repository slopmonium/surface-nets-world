// Prop kinds: which low-poly model an instance record uses. A model faces +z; rot r turns it to face (-sin r, cos r).
import { Decor } from '../towns/streetLife';

export const Prop = {
  Broadleaf: 0, Pine: 1, CropTuft: 2, Pumpkin: 3, Haystack: 4, Fence: 5, Tent: 6, Campfire: 7, StandingStone: 8,
  Banner: 9, WindmillSails: 10, Flames: 11, Cactus: 12, Palm: 13, Shrub: 14, GiantMushroom: 15, Crystal: 16,
  SnowyPine: 17, IceSpire: 18, CherryTree: 19, Bamboo: 20, StoneLantern: 21, CharredTree: 22, ObsidianSpike: 23,
  MarketStall: 24, Boat: 25,
  ...Decor
} as const;

/** Number of prop kinds. */
export const PROP_KINDS = 34;

/** Glow kinds: 0 fae mote, 1 ember. */
export const Glow = { Mote: 0, Ember: 1 } as const;
