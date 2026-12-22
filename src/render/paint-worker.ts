/** Generates surface textures away from the main thread. */
import { paint } from './paint.ts';
const me = self as unknown as { onmessage: (e: MessageEvent<string>) => void; postMessage(m: unknown, t: Transferable[]): void };
me.onmessage = (e) => { const p = paint(e.data); me.postMessage(p, [p.col, p.orm, p.glow, p.normal].filter((a) => a !== null).map((a) => a.buffer)); };
