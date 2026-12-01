/** Typed view of the generated counts (src/data/generated/stats.json). Small enough for the entry. */
import raw from './generated/stats.json';
import type { AtlasStats } from './meta-types';

export const stats = raw as unknown as AtlasStats;
