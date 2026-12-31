import './lib/old';
import '@fontsource-variable/golos-text/index.css';
import './styles.css';
import { render } from 'preact';
import { App } from './ui/App';
import { openStore } from './lib/store';

const root = document.getElementById('app')!;
openStore().then(() => render(<App />, root), () => { root.textContent = 'Не удалось открыть дневник. Перезапустите приложение.'; });
