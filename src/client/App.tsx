import { useEffect } from 'react';
import { BoxCues } from './components/BoxCues.tsx';
import { SheetHost } from './components/SheetHost.tsx';
import { Toast } from './components/Toast.tsx';
import { useSettings } from './lib/hooks.ts';
import { GooFilter } from './timeline/GooFilter.tsx';
import { useIsDesktop } from './lib/layout.ts';
import { DesktopApp } from './views/DesktopApp.tsx';
import { MobileApp } from './views/MobileApp.tsx';

/** Applies theme and layout classes on <body> (sheets render in portals outside the app tree). */
function useBodyClasses(theme: 'dark' | 'light', desktop: boolean) {
  useEffect(() => {
    const b = document.body;
    b.classList.add('app');
    b.classList.toggle('lt', theme === 'light');
    b.classList.toggle('is-desk', desktop);
    b.classList.toggle('is-mobile', !desktop);
    const color = getComputedStyle(b).getPropertyValue('--bg').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color || '#111215');
  }, [theme, desktop]);
}

export function App() {
  const settings = useSettings();
  const desktop = useIsDesktop();
  useBodyClasses(settings.theme, desktop);
  return (
    <>
      {desktop ? <DesktopApp /> : <MobileApp />}
      <SheetHost />
      <Toast />
      <GooFilter />
      <BoxCues />
    </>
  );
}
