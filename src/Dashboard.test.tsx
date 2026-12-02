import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dashboard, formatRemaining } from './Dashboard';

vi.mock('./guide', () => ({
  recommendMap: () => '空屋',
  jobs: [{ id: 'hero', name: '英雄', role: '近戰', description: '練習鬥氣。' }],
  announcements: [{ title: '測試公告', url: 'https://example.com/notice' }],
}));

afterEach(cleanup);

describe('Dashboard', () => {
  it('shows character, progress and the feature destinations with no fake data', () => {
    render(<Dashboard data={{
      name: '測試角色', level: 25, job: '英雄', dailyDone: 1, dailyTotal: 4,
      weeklyDone: 1, weeklyTotal: 2, pendingTasks: [{ id: 'test-weekly', name: '自訂每週', frequency: 'weekly' }],
    }} />);
    expect(screen.getByText('測試角色')).toBeTruthy();
    expect(screen.getByText('Lv. 25')).toBeTruthy();
    expect(screen.getByText('空屋')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: '今日任務完成率' }).getAttribute('value')).toBe('25');
    expect(screen.getByRole('progressbar', { name: '本週任務完成率' }).getAttribute('value')).toBe('50');
    expect(screen.getByRole('link', { name: '自訂每週' }).getAttribute('href')).toBe('#/weekly');
    expect(screen.getByRole('link', { name: '活動中心' }).getAttribute('href')).toBe('#/events');
    expect(screen.getByRole('link', { name: '查看序號' }).getAttribute('href')).toBe('#/codes');
    expect(screen.getByRole('link', { name: '測試公告' }).getAttribute('href')).toBe('https://example.com/notice');
  });

  it('formats under and over a day without rolling past zero', () => {
    expect(formatRemaining(-5)).toBe('00:00:00');
    expect(formatRemaining(3699)).toBe('01:01:39');
    expect(formatRemaining(90_061)).toBe('1 天 01:01:01');
  });
});
