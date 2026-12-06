'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { isIeltsPath } from '@/lib/system-routes';
import { useWorkspace } from '@/lib/workspace/WorkspaceProvider';
import { SystemSwitcher } from './SystemSwitcher';

export const NAV_ITEMS = [
  { href: '/', matchPrefix: '/', kanji: '家', label: 'Tổng quan' },
  { href: '/plan', matchPrefix: '/plan', kanji: '週', label: 'Kế hoạch' },
  { href: '/library', matchPrefix: '/library', kanji: '蔵', label: 'Thư viện' },
  { href: '/study', matchPrefix: '/study', kanji: '学', label: 'Học & AI' },
  { href: '/conjugation', matchPrefix: '/conjugation', kanji: '道', label: 'Chia động từ' },
  { href: '/reports', matchPrefix: '/reports', kanji: '報', label: 'Báo cáo' },
];

export function KiokudoNavBar() {
  const pathname = usePathname() || '/';
  const { isTrackingActive, trackingPauseReason, todayValidMinutes } = useWorkspace();

  // IELTS has its own existing Albion navbar; never display both navbars together.
  if (isIeltsPath(pathname)) return null;

  const isCurrent = (item: (typeof NAV_ITEMS)[number]) => {
    if (item.href === '/') return pathname === '/';
    if (item.href === '/plan') return pathname.startsWith('/plan') || pathname.startsWith('/import');
    if (item.href === '/reports') return pathname.startsWith('/reports') || pathname.startsWith('/advisor');
    return pathname.startsWith(item.matchPrefix);
  };

  return (
    <>
      <nav className="top" aria-label="Điều hướng Kiokudo">
        <Link className="logo" href="/">
          <span className="seal">記</span>
          KIOKUDO
        </Link>
        <ul id="nv">
          {NAV_ITEMS.map((item) => {
            const on = isCurrent(item);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={on ? 'on' : ''}
                  aria-current={on ? 'page' : undefined}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
        <span
          className={`kw-nav-timer${isTrackingActive ? '' : ' paused'}`}
          title={
            isTrackingActive
              ? 'Đang tự động ghi nhận thời gian học (chỉ tính khi tab hiển thị và cửa sổ hoạt động, hợp nhất nhiều tab)'
              : trackingPauseReason || 'Tạm dừng ghi nhận'
          }
          data-testid="auto-timer-status"
        >
          {isTrackingActive ? `Đang ghi · ${todayValidMinutes}p` : `Tạm dừng · ${todayValidMinutes}p`}
        </span>
        <Link className="cta" href="/dobai">
          <b>復</b> Dò bài
        </Link>
        <SystemSwitcher />
      </nav>

      <nav className="pill" id="pl" aria-label="Điều hướng di động">
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const on = isCurrent(item);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={on ? 'on' : ''}
              aria-current={on ? 'page' : undefined}
            >
              <i>{item.kanji}</i>
              {item.label}
            </Link>
          );
        })}
        <Link href="/dobai" className={pathname === '/dobai' ? 'on' : ''}>
          <i>復</i>
          Dò bài
        </Link>
      </nav>
    </>
  );
}

export default KiokudoNavBar;
