import {
  Backpack, BookOpen, CalendarDays, CalendarRange, CheckSquare, Compass, Gift,
  LayoutDashboard, Map, PawPrint, Settings, Swords, Users, Wrench,
} from 'lucide-react';

export const links = [
  { id: 'home', label: '首頁儀表板', short: '首頁', icon: LayoutDashboard },
  { id: 'daily', label: '每日任務', short: '每日', icon: CheckSquare },
  { id: 'weekly', label: '每週任務', short: '每週', icon: CalendarRange },
  { id: 'events', label: '限時活動', short: '活動', icon: CalendarDays },
  { id: 'classes', label: '職業百科', short: '職業', icon: BookOpen },
  { id: 'skills', label: '技能配點', short: '技能', icon: Swords },
  { id: 'leveling', label: '練等攻略', short: '練等', icon: Map },
  { id: 'equipment', label: '裝備攻略', short: '裝備', icon: Backpack },
  { id: 'monsters', label: '怪物圖鑑', short: '怪物', icon: PawPrint },
  { id: 'parties', label: '組隊副本', short: '副本', icon: Users },
  { id: 'codes', label: '免費序號', short: '序號', icon: Gift },
  { id: 'characters', label: '角色管理', short: '角色', icon: Compass },
  { id: 'tools', label: '遊戲工具', short: '工具', icon: Wrench },
  { id: 'settings', label: '系統設定', short: '設定', icon: Settings },
] as const;

export type Page = (typeof links)[number]['id'];

export function pageFromHash(hash: string): Page {
  const id = hash.replace(/^#\/?/, '').split('?')[0];
  return links.find((link) => link.id === id)?.id ?? 'home';
}

export const groups = [
  { title: '冒險手冊', links: links.slice(0, 4) },
  { title: '知識圖鑑', links: links.slice(4, 10) },
  { title: '個人帳本', links: links.slice(10) },
];

export function href(page: Page): string {
  return '#/' + page;
}

export function isTrackerPage(page: Page): page is 'daily' | 'weekly' | 'events' | 'codes' | 'characters' {
  return page === 'daily' || page === 'weekly' || page === 'events' || page === 'codes' || page === 'characters';
}
