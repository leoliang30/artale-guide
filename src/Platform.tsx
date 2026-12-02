import { useEffect, useState } from 'react';
import { CircleCheck, CloudOff, Download, RefreshCw, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export function useConnection() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

export function useInstall() {
  const [prompt, setPrompt] = useState<InstallPrompt>();
  const [installed, setInstalled] = useState(() => (
    (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches) ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  ));
  useEffect(() => {
    function onPrompt(event: Event) {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    }
    function onInstalled() {
      setInstalled(true);
      setPrompt(undefined);
    }
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);
  async function install() {
    if (!prompt) return;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
    } finally {
      setPrompt(undefined);
    }
  }
  return { canInstall: Boolean(prompt), installed, install };
}

export function PlatformNotice() {
  const online = useConnection();
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!offlineReady && !needRefresh && online) return null;
  return (
    <div className="platform-notice" role="status">
      {needRefresh ? <RefreshCw size={17} /> : online ? <CircleCheck size={17} /> : <CloudOff size={17} />}
      <span>{needRefresh ? '新版本已準備好' : online ? '已可離線使用' : '離線中，進度會留在這部裝置'}</span>
      {needRefresh && <button onClick={() => void updateServiceWorker(true)}>更新</button>}
      {(online || needRefresh) && <button className="icon-button" aria-label="關閉通知" onClick={() => {
        setOfflineReady(false);
        setNeedRefresh(false);
      }}><X size={16} /></button>}
    </div>
  );
}

export function InstallSettings({ app }: { app: ReturnType<typeof useInstall> }) {
  return (
    <section className="atlas-card settings-card">
      <div className="section-icon"><Download size={20} /></div>
      <h2>加入主畫面</h2>
      <p>完成首次連線載入後，即可離線瀏覽內建攻略、勾選任務與編輯本機角色。</p>
      {app.installed
        ? <p className="settings-status"><CircleCheck size={17} /> 正以已安裝模式使用</p>
        : app.canInstall
          ? <button className="button primary-button" onClick={() => void app.install()}>安裝楓之航誌</button>
          : <ul>
            <li>iPhone 以 Safari 開啟網頁，點選「分享」→「加入主畫面」。</li>
            <li>Android 以 Chrome 開啟網頁，從瀏覽器選單選擇「安裝應用程式」或「加到主畫面」。</li>
          </ul>}
    </section>
  );
}
