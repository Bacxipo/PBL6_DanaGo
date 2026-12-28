import { notFound } from 'next/navigation';
import AnalyticsPage from '@/views/AnalyticsPage';
import CategoriesPage from '@/views/CategoriesPage';
import DashboardPage from '@/views/DashboardPage';
import DestinationsPage from '@/views/DestinationsPage';
import DiningsPage from '@/views/DiningsPage';
import LodgingsPage from '@/views/LodgingsPage';
import EventsPage from '@/views/EventsPage';
import ModerationPage from '@/views/ModerationPage';
import NotificationsPage from '@/views/NotificationsPage';
import UsersPage from '@/views/UsersPage';

// Mỗi mục menu là một đường dẫn /{section}: một route động thay cho nhiều file page.tsx
const SCREENS: Record<string, React.ComponentType> = {
  dashboard: DashboardPage,
  destinations: DestinationsPage,
  dinings: DiningsPage,
  lodgings: LodgingsPage,
  categories: CategoriesPage,
  moderation: ModerationPage,
  notifications: NotificationsPage,
  users: UsersPage,
  analytics: AnalyticsPage,
  events: EventsPage
};

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const Screen = SCREENS[(await params).section];
  if (!Screen) notFound();
  return <Screen />;
}
