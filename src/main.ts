import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import './ui/style.css';
import { Game } from './game.ts';
import { load } from './settings.ts';

const canvas = document.getElementById('view') as HTMLCanvasElement, root = document.getElementById('ui')!;
try {
  const g = new Game(canvas, root, load());
  (window as unknown as { game: Game }).game = g;
  g.boot().catch((e) => { console.error(e); root.insertAdjacentHTML('beforeend', '<div class="load" style="z-index:40"><div>Something went wrong while loading. Reload the page to try again.</div></div>'); });
} catch (e) {
  console.error(e); root.innerHTML = '<div class="load"><div style="max-width:32ch;text-align:center">This browser could not start 3D graphics. Turn on hardware acceleration or try another browser.</div></div>';
}
