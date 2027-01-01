import './lib/old';
import '@fontsource-variable/golos-text/index.css';
import './styles.css';
import { render } from 'preact';
import { App } from './ui/App';
import { Phone, phone } from './lib/native';
import { openStore, state } from './lib/store';
import { paint } from './lib/theme';
import { isFest } from './ui/fest';

const root = document.getElementById('app')!;
/** Заставка: тарелка подмигивает и перелетает на своё место в дневнике. Коснулись — сразу пускаем внутрь. */
const hello = document.getElementById('hello'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const START = performance.now(); let ready = false, gone = false;
hello?.classList.add('on'); hello?.addEventListener('pointerdown', () => { if (ready) leave(true); });
function leave(now = false) {
  ready = true;
  if (!hello || gone) return; const wait = calm || now ? 0 : 1830 - (performance.now() - START); if (wait > 0) { setTimeout(() => leave(), wait); return; }
  gone = true; const logo = hello.querySelector('p')!; const to = document.querySelector('.plate circle')?.getBoundingClientRect(), from = logo.getBoundingClientRect(), y = from.top + from.height * 0.48571, k = from.width / 112;
  hello.classList.add('go'); const html = document.documentElement; if (to && !calm) html.classList.add('landing');
  if (!calm) logo.style.transform = to && scrollY < 50 ? `translate(${(to.left + to.width / 2 - from.left - from.width / 2) / k}px,${(to.top + to.height / 2 - y) / k}px) scale(${to.width / (from.width * 0.92857)})` : 'scale(1.3)';
  logo.style.opacity = '0'; setTimeout(() => html.classList.remove('landing'), 330); setTimeout(() => hello.remove(), 560);
}
if (phone) requestAnimationFrame(() => setTimeout(() => Phone.shown().catch(() => {})));
openStore().then(() => { paint(state.settings.theme, isFest(state.settings)); render(<App />, root); requestAnimationFrame(() => leave()); }, () => { leave(); root.textContent = 'Не удалось открыть дневник. Перезапустите приложение.'; });
