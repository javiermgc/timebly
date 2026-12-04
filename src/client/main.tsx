import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import './styles/base.css';
import './styles/app.css';
import { App } from './App.tsx';
import { startApp } from './lib/app.ts';
import { startClock } from './lib/clock.ts';
import { startPwa } from './lib/pwa.ts';

document.body.classList.add('app');
startClock();
void startApp();
startPwa();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
