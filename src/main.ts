import './ui/style.css';
import { Game } from './Game';

const canvas = document.getElementById('view') as HTMLCanvasElement, ui = document.getElementById('ui')!;
try {
  const game = new Game(canvas, ui); game.start();
  if (import.meta.env.DEV) void import('./dev/debug').then((m) => m.install(game));
} catch (e) {
  console.error(e);
  ui.innerHTML = '<div class="screen load"><div><h2>The game cannot start</h2><p>This browser did not give the game access to 3D graphics (WebGL 2). Turn on hardware acceleration in the browser settings, or try a recent version of Chrome, Edge, Firefox or Safari.</p></div></div>';
}
