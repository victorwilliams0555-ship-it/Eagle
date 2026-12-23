import { useEffect, useState } from 'react';

export interface AppRoute {
  path: string;
  params: URLSearchParams;
}

function readRoute(): AppRoute {
  const raw = window.location.hash.replace(/^#/, '') || window.location.pathname;
  const [rawPath, query = ''] = raw.split('?');
  const path = rawPath.replace(/\/+$/, '') || '/';
  return { path, params: new URLSearchParams(query) };
}

export function navigate(to: string) {
  window.location.hash = to;
  window.scrollTo({ top: 0 });
}

export function scrollToSection(id: string) {
  if (readRoute().path !== '/') {
    navigate('/');
    window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), 120);
    return;
  }
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
}

export function useRoute(): AppRoute {
  const [route, setRoute] = useState<AppRoute>(readRoute);

  useEffect(() => {
    const onChange = () => setRoute(readRoute());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return route;
}
