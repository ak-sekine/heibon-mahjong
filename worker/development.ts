/** Separate entry point: never deployed through the production config. */
import { createWorker, RateLimitDurableObject, RoomDurableObject } from './index.ts';
export { RoomDurableObject, RateLimitDurableObject } from './index.ts';
const origins = new Set(['https://ak-sekine.github.io', 'http://localhost:5173', 'http://127.0.0.1:5173', 'https://heibon-mahjong-dev.pages.dev']);
export default createWorker(origins);
