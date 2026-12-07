import type { Metadata } from 'next';
import './globals.css';
import './kiokudo-workspace.css';
import { KiokudoNavBar } from '@/components/navigation/KiokudoNavBar';
import { WorkspaceProvider } from '@/lib/workspace/WorkspaceProvider';

export const metadata: Metadata = {
  title: '記憶道 Kiokudo Studio · Học tập & Tra cứu cá nhân',
  description: 'Hệ thống học tập cá nhân tiếng Nhật (N5→N2 Minna no Nihongo) và IELTS (4.0→7.5) với kế hoạch 7 ngày, thư viện đa định dạng, trợ giảng AI và báo cáo tiến độ.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@300;400;500;600;700&family=Cormorant+Garamond:ital,wght@0,500;0,700;1,500&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Shippori+Mincho:wght@500;700;800&family=Zen+Maru+Gothic:wght@400;500;700&display=swap"
        />
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#17130E" />
      </head>
      <body>
        <WorkspaceProvider>
          <KiokudoNavBar />
          <main id="app">
            {children}
          </main>
        </WorkspaceProvider>
      </body>
    </html>
  );
}
