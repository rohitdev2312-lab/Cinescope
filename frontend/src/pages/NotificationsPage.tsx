import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { communityApi, type Notification } from "../services/community";

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    communityApi.listNotifications()
      .then(({ results }) => setNotifications(results))
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Notifications could not be loaded."));
  }, []);

  async function markRead() {
    try {
      await communityApi.markNotificationsRead();
      setNotifications((current) => current.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not mark notifications read.");
    }
  }

  return (
    <div className="page-width notifications-page">
      <header className="page-heading"><div><span className="eyebrow">WHAT'S NEW</span><h1>Notifications</h1></div><button className="button button-outline" onClick={markRead}>Mark all read</button></header>
      {error && <p className="community-error" role="alert">{error}</p>}
      <div className="notification-list">
        {notifications.map((item) => (
          <article className={`notification-item ${item.readAt ? "" : "unread"}`} key={item.id}>
            <span><Bell size={16} /></span><div><strong>{item.kind.replaceAll("_", " ")}</strong><p>{item.message}</p><small>{new Date(item.createdAt).toLocaleString()}</small></div>
          </article>
        ))}
        {!notifications.length && !error && <p className="community-muted">No notifications yet.</p>}
      </div>
    </div>
  );
}
