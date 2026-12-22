import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import '@fontsource-variable/atkinson-hyperlegible-mono/wght.css';
import './styles.css';
import { render } from 'preact';
import { App } from './app';
import { applySettings } from './store';

applySettings();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applySettings());
render(<App />, document.getElementById('app')!);
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js').catch(() => {});
