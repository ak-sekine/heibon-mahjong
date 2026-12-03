/** Separate entry point: never deployed through the production config. */
import { createWorker, productionAllowedOrigins, RateLimitDurableObject, RoomDurableObject } from './index.ts';
export { RoomDurableObject, RateLimitDurableObject } from './index.ts';
const origins = new Set([...productionAllowedOrigins, 'https://heibon-mahjong-dev.pages.dev']);
export default createWorker(origins);
