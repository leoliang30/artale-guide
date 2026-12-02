import { useEffect, useState } from 'react';
import {
  ArrowRight, ArrowUpRight, CalendarClock, CalendarDays, CheckCircle2, ClipboardList,
  Clock3, Gift, Map, MapPin, Megaphone, Shield, Swords, UserRound,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { announcements, jobs, recommendMap } from './guide';
import { href } from './navigation';
import type { Page } from './navigation';

type DashboardData = {
  name: string;
  job: string;
  level: number;
  dailyDone: number;
  dailyTotal: number;
  weeklyDone: number;
  weeklyTotal: number;
  pendingTasks: { id: string; name: string; frequency: 'daily' | 'weekly' }[];
  dailyResetAt?: string;
  weeklyResetAt?: string;
  event?: { title: string; endDate?: string; endLabel?: string; endAt?: string };
  code?: { code: string; expiresAt?: string; endLabel?: string };
};

const taipeiDate = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'long', day: 'numeric', weekday: 'short' });
const taipeiTime = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', hourCycle: 'h23', hour: '2-digit', minute: '2-digit' });
const taipeiDeadline = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hourCycle: 'h23', hour: '2-digit', minute: '2-digit' });

function useClock(interval: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = window.setInterval(update, interval);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [interval]);
  return now;
}

export function TaipeiClock() {
  const now = useClock(1000);
  return <div className="top-clock">
    <Clock3 size={17} strokeWidth={1.75} />
    <time dateTime={new Date(now).toISOString()}><span>{taipeiDate.format(now)}</span><strong>{taipeiTime.format(now)}</strong></time>
  </div>;
}

export function formatRemaining(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const days = Math.floor(total / 86_400);
  const time = [Math.floor(total / 3_600) % 24, Math.floor(total / 60) % 60, total % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
  return days ? days + ' 天 ' + time : time;
}

function Countdown({ timestamp, page, label }: { timestamp?: string; page: Page; label: string }) {
  const now = useClock(1000);
  const end = timestamp ? Date.parse(timestamp) : NaN;
  return <a href={href(page)} className="reset-clock">
    <span><CalendarClock size={15} /> {label}</span>
    <strong>{Number.isFinite(end) && end > now ? formatRemaining((end - now) / 1000) : '查看重置時程'}</strong>
  </a>;
}

function SectionTitle({ icon: Icon, title, page, action }: { icon: LucideIcon; title: string; page?: Page; action?: string }) {
  return <div className="section-title">
    <span className="section-icon"><Icon size={18} strokeWidth={1.7} /></span>
    <h2>{title}</h2>
    {page && <a className="section-link" href={href(page)}>{action ?? '查看'} <ArrowRight size={15} /></a>}
  </div>;
}

function ProgressCard({ done, total, weekly = false }: { done: number; total: number; weekly?: boolean }) {
  const title = weekly ? '本週任務' : '今日任務';
  const percent = total > 0 ? Math.round(100 * done / total) : 0;
  return <section className={'atlas-card progress-card' + (weekly ? ' weekly-progress' : '')}>
    <SectionTitle icon={weekly ? CalendarDays : ClipboardList} title={title} page={weekly ? 'weekly' : 'daily'} />
    <div className="progress-value"><strong>{percent}<small>%</small></strong><span>已完成 {done} / {total} 項</span></div>
    <progress aria-label={title + '完成率'} max={100} value={percent}>{percent}%</progress>
  </section>;
}

function dateLabel(value: string | undefined, fallback: string) {
  const time = value ? Date.parse(value) : NaN;
  return Number.isFinite(time) ? taipeiDeadline.format(time) + '（台灣）' : fallback;
}

export function Dashboard({ data }: { data: DashboardData }) {
  const activeJob = jobs.find((job) => job.id === data.job || job.name === data.job);
  const suggested = data.level > 0 ? recommendMap(data.level) : '設定等級後取得建議';
  const hasCharacter = Boolean(data.name) && data.level > 0;
  return (
    <div className="dashboard">
      <section className="hero">
        <div className="hero-body">
          <p className="hero-region"><MapPin size={15} /> Artale 繁中台服</p>
          <h1 id="page-title" tabIndex={-1}>冒險儀表板</h1>
          <p>整理任務、掌握活動，規劃下一段冒險。</p>
          <div className="hero-actions">
            <a className="button hero-button" href={href('daily')}><ClipboardList size={17} /> 查看每日任務 <ArrowRight size={17} /></a>
            <a className="button hero-secondary" href={href('leveling')}><Map size={17} /> 探索練等地圖</a>
          </div>
        </div>
        <div className="hero-clocks">
          <Countdown timestamp={data.dailyResetAt} page="daily" label="每日重置" />
          <Countdown timestamp={data.weeklyResetAt} page="weekly" label="每週重置" />
          <span>依任務適用時程 · 台灣時間</span>
        </div>
      </section>

      <div className="summary-grid">
        <section className="atlas-card character-card">
          <SectionTitle icon={UserRound} title="目前角色" page="characters" action={hasCharacter ? '管理' : '建立'} />
          <div className="character-value">
            <span className="character-emblem"><Shield size={24} strokeWidth={1.55} /></span>
            <div><strong>{hasCharacter ? data.name : '尚未選擇角色'}</strong>
              {hasCharacter ? <p><b>Lv. {data.level}</b><span>{data.job}</span></p> : <p>加入角色以取得個人建議</p>}
            </div>
          </div>
        </section>
        <ProgressCard done={data.dailyDone} total={data.dailyTotal} />
        <ProgressCard done={data.weeklyDone} total={data.weeklyTotal} weekly />
      </div>

      <div className="dashboard-content-grid">
        <section className="atlas-card pending-card">
          <SectionTitle icon={CheckCircle2} title="尚未完成" page="daily" action="每日任務" />
          {data.pendingTasks.length > 0 ? <ul className="pending-list">{data.pendingTasks.slice(0, 5).map((task) =>
            <li key={task.id}><a href={href(task.frequency)}><span className="task-dot" />{task.name}<ArrowRight size={14} /></a></li>
          )}</ul> : <p className="empty-description">{data.dailyTotal + data.weeklyTotal > 0 ? '目前適用的任務已處理完畢。' : '目前沒有待辦。可新增自己的每日任務。'}</p>}
          <a className="secondary-link" href={href('weekly')}>查看每週待辦 <ArrowRight size={15} /></a>
        </section>
        <section className="atlas-card field-card">
          <SectionTitle icon={MapPin} title="推薦練等地圖" page="leveling" action="攻略" />
          <div className="map-recommendation"><Map size={27} strokeWidth={1.4} /><strong>{suggested}</strong></div>
          <div className="field-secondary">
            <span className="section-icon"><Swords size={18} /></span>
            <div><h3>職業養成方向</h3><p>{activeJob ? activeJob.role + ' · ' + activeJob.description : '先選擇角色職業，即可查看養成方向。'}</p></div>
            <a href={href('classes')} aria-label="查看職業百科"><ArrowRight size={18} /></a>
          </div>
        </section>
        <section className="atlas-card notice-card">
          <SectionTitle icon={Megaphone} title="最新官方公告" />
          {announcements.length > 0 ? <ul className="notice-list">{announcements.slice(0, 3).map((item) => (
            <li key={item.url}><a href={item.url} target="_blank" rel="noreferrer"><span>{item.title}</span><ArrowUpRight size={17} /></a></li>
          ))}</ul> : <p className="empty-description">目前沒有可顯示的公告。</p>}
          <a className="secondary-link" href="https://artale.live/tw" target="_blank" rel="noreferrer">開啟 Artale 官方公告 <ArrowUpRight size={15} /></a>
        </section>
        <div className="updates-stack">
          <section className="atlas-card compact-card">
            <SectionTitle icon={CalendarClock} title="即將結束的活動" page="events" action="活動中心" />
            {data.event ? <div className="compact-record"><strong>{data.event.title}</strong><span>{data.event.endLabel ?? dateLabel(data.event.endAt, data.event.endDate ?? '結束時間待確認')}</span></div> :
              <p className="empty-description">目前沒有已確認即將結束的活動。</p>}
          </section>
          <section className="atlas-card compact-card">
            <SectionTitle icon={Gift} title="最新免費序號" page="codes" action="查看序號" />
            {data.code ? <div className="compact-record"><strong>{data.code.code}</strong><span>{data.code.endLabel ?? dateLabel(data.code.expiresAt, '有效期限待確認')}</span></div> :
              <p className="empty-description">目前沒有已確認可兌換的序號。</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
