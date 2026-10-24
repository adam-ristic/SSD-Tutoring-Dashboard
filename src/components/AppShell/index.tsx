import LeftNavbar from '@/components/LeftNavbar';
import { MessagesUnreadProvider } from '@/context/MessagesUnreadContext';

/**
 * Chrome for signed-in pages: sidebar navigation plus the unread-message
 * badge and notification toasts. Access is enforced by the proxy.
 */
export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <MessagesUnreadProvider>
      <LeftNavbar />
      <div className="ml-64 h-[calc(100vh-5rem)] overflow-y-auto">{children}</div>
    </MessagesUnreadProvider>
  );
}
