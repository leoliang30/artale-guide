import { lazy, Suspense, useEffect, useState } from 'react';
import {
  ArrowLeft, Check, ChevronRight, Compass, Ellipsis, Laptop, Moon, Sun, X,
} from 'lucide-react';
import { TrackerPage, useTracker } from './tracker';
import { getActiveCharacter } from './tracker/model';
import { GuidePage } from './guide';
import { Dashboard, TaipeiClock } from './Dashboard';
import { href, groups, isTrackerPage, links, pageFromHash } from './navigation';
import { InstallSettings, PlatformNotice, useInstall } from './Platform';
import { useCloud } from './cloud/context';
import { CloudSettings, CloudStateLabel } from './cloud/settings';
import type { Page } from './navigation';

const CuratedContent = lazy(() => import('./cloud/curated').then(module => ({ default: module.CuratedContent })));
type Theme = 'system' | 'light' | 'dark';
const THEME_KEY = 'artale-guide.theme';
const defaultTitle = '楓之航誌 · Artale 台服攻略';

function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* Theme still works for this visit. */ }
  return 'system';
}

function useTheme() {
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [darkMode, setDarkMode] = useState(() => (
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches
  ));
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => setDarkMode(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  const applied = theme === 'system' ? darkMode ? 'dark' : 'light' : theme;
  useEffect(() => {
    document.documentElement.dataset.theme = applied;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', applied === 'dark' ? '#102a25' : '#f5f3e9');
  }, [applied]);
  useEffect(() => {
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* Theme still works for this visit. */ }
  }, [theme]);
  return { theme, setTheme, applied };
}

const mobileIds: readonly Page[] = ['home', 'daily', 'leveling', 'characters'];
function Navigation({ page, mobile = false, onNavigate }: { page: Page; mobile?: boolean; onNavigate?: () => void }) {
  return <nav className={mobile ? 'more-navigation' : 'sidebar-navigation'} aria-label={mobile ? '全部功能' : '主導覽'}>
    {groups.map((group) => (
      <section key={group.title}>
        <h2>{group.title}</h2>
        {group.links.map(({ id, label, icon: Icon }) => (
          <a key={id} href={href(id)} aria-current={page === id ? 'page' : undefined} onClick={onNavigate}>
            <Icon size={17} strokeWidth={1.75} />
            <span>{label}</span>
            {page === id && <ChevronRight className="nav-chevron" size={13} />}
          </a>
        ))}
      </section>
    ))}
  </nav>;
}

function Settings({ theme, app }: { theme: ReturnType<typeof useTheme>; app: ReturnType<typeof useInstall> }) {
  const options = [{ id: 'system', label: '跟隨裝置', icon: Laptop }, { id: 'light', label: '淺色', icon: Sun },
    { id: 'dark', label: '深色', icon: Moon }] as const;
  return <div className="settings-grid">
    <section className="atlas-card settings-card">
      <div className="section-icon"><Sun size={20} /></div>
      <h2>顯示模式</h2>
      <div className="theme-options" aria-label="顯示模式">
        {options.map(({ id, label, icon: Icon }) => (
          <button key={id} aria-pressed={theme.theme === id} onClick={() => theme.setTheme(id)}>
            <Icon size={18} /> <span>{label}</span> {theme.theme === id && <Check size={15} />}
          </button>
        ))}
      </div>
    </section>
    <InstallSettings app={app} />
    <CloudSettings />
  </div>;
}

export function App() {
  const { dashboard, state } = useTracker();
  const { view: { cloud, account } } = useCloud();
  const character = getActiveCharacter(state);
  const [page, setPage] = useState(() => pageFromHash(window.location.hash));
  const [allNav, setAllNav] = useState(false);
  const theme = useTheme();
  const app = useInstall();
  const current = links.find((link) => link.id === page)!;
  useEffect(() => {
    function onHash() {
      const next = pageFromHash(window.location.hash);
      setPage(next);
      setAllNav(false);
      window.scrollTo(0, 0);
      window.requestAnimationFrame(() => {
        (document.getElementById('page-title') ?? document.getElementById('main-content'))?.focus({ preventScroll: true });
      });
    }
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    document.title = page === 'home' ? defaultTitle : current.label + ' · 楓之航誌';
  }, [page, current.label]);
  useEffect(() => {
    if (!allNav) return;
    const panel = document.querySelector<HTMLDialogElement>('#all-navigation');
    panel?.showModal();
    return () => panel?.close();
  }, [allNav]);
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content" onClick={(event) => {
        event.preventDefault();
        document.getElementById('main-content')?.focus();
      }}>跳至內容</a>
      <aside className="sidebar">
        <a href={href('home')} className="brand">
          <span className="brand-mark"><Compass size={24} strokeWidth={1.5} /></span>
          <span><strong>楓之航誌</strong><small>ARTALE GUIDE</small></span>
        </a>
        <Navigation page={page} />
        <a href={href('settings')} className="sidebar-status"><span /> <CloudStateLabel /></a>
      </aside>
      <div className="app-main">
        <header className="topbar">
          <div className="breadcrumb"><Compass size={16} /> <span>台服冒險</span><ChevronRight size={14} /><strong>{current.label}</strong></div>
          <a className="mobile-brand" href={href('home')}><Compass size={21} />楓之航誌</a>
          <div className="topbar-tools">
            <TaipeiClock />
            <button className="icon-button theme-toggle" aria-label={theme.applied === 'dark' ? '切換淺色模式' : '切換深色模式'}
              onClick={() => theme.setTheme(theme.applied === 'dark' ? 'light' : 'dark')}>
              {theme.applied === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
            </button>
          </div>
        </header>
        <main tabIndex={-1} id="main-content" className="page-container">
          {page === 'home' ? <Dashboard data={dashboard} /> : isTrackerPage(page) ? <TrackerPage key={page} page={page} /> : (
            <>
              <header className="page-heading">
                <a href={href('home')}><ArrowLeft size={15} /> 首頁</a>
                <h1 id="page-title" tabIndex={-1}>{current.label}</h1>
              </header>
              {page === 'settings' ? <Settings theme={theme} app={app} /> :
                <GuidePage key={page} page={page} level={dashboard.level} job={dashboard.job}
                  accountUid={account?.uid} character={character} />}
            </>
          )}
          {cloud && <Suspense fallback={null}><CuratedContent key={page} page={page} cloud={cloud} /></Suspense>}
        </main>
        <footer className="site-footer">
          <span>楓之航誌 · Artale 繁中台服攻略</span>
          <span>玩家社群工具 · 台灣時間 UTC+8</span>
        </footer>
      </div>
      <nav className="bottom-nav" aria-label="行動導覽">
        {links.filter((link) => mobileIds.includes(link.id)).map(({ id, short, icon: Icon }) => (
          <a key={id} href={href(id)} aria-current={page === id ? 'page' : undefined}><Icon size={21} /><span>{short}</span></a>
        ))}
        <button className={mobileIds.includes(page) ? undefined : 'active-mobile-menu'} aria-expanded={allNav} aria-controls="all-navigation" onClick={() => setAllNav(true)}><Ellipsis size={21} /><span>更多</span></button>
      </nav>
      <dialog id="all-navigation" className="navigation-dialog" aria-label="全部功能" onCancel={() => setAllNav(false)} onClick={(event) => {
        if (event.target === event.currentTarget) setAllNav(false);
      }}>
        <div className="navigation-sheet">
          <header><h2>全部功能</h2><button className="icon-button" aria-label="關閉導覽" onClick={() => setAllNav(false)}><X size={20} /></button></header>
          <Navigation page={page} mobile onNavigate={() => setAllNav(false)} />
        </div>
      </dialog>
      <PlatformNotice />
    </div>
  );
}
