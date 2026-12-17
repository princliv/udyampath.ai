import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { collection, doc, getDocs, limit, orderBy, query, setDoc } from "firebase/firestore";
import { Bell } from "lucide-react";
import { firestore } from "../../firebase/firebase";

function ago(ts) {
  const minutes = Math.round((Date.now() - ts) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** In-app notifications (credential reviews, simulator deadlines). Polls once a minute; no realtime listener on cheap phones. */
export default function NotificationBell({ user }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const navigate = useNavigate();
  const client = useQueryClient();
  const key = ["notifications", user?.uid];
  const { data: items = [] } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const snap = await getDocs(query(collection(firestore, "notifications", user.uid, "items"), orderBy("createdAt", "desc"), limit(15)));
      return snap.docs.map((item) => ({ id: item.id, ...item.data() }));
    },
    enabled: Boolean(user),
    refetchInterval: 60_000,
    retry: false,
  });

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => event.key === "Escape" && setOpen(false);
    const onClick = (event) => {
      if (!wrapRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  if (!user) return null;
  const unread = items.filter((item) => !item.read).length;

  const openItem = async (item) => {
    setOpen(false);
    if (!item.read) {
      client.setQueryData(key, (current = []) => current.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
      setDoc(doc(firestore, "notifications", user.uid, "items", item.id), { read: true }, { merge: true }).catch(() => {});
    }
    if (item.link) navigate(item.link);
  };

  return (
    <div className="nb-wrap" ref={wrapRef}>
      <button
        type="button"
        className="nb-button"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        onClick={() => setOpen(!open)}
      >
        <Bell size={20} strokeWidth={1.75} aria-hidden="true" />
        {unread ? <span className="nb-count" aria-hidden="true">{unread > 9 ? "9+" : unread}</span> : null}
      </button>
      {open ? (
        <div className="nb-panel" role="region" aria-label="Notifications">
          <p className="nb-title">Notifications</p>
          {items.length ? (
            <ul className="nb-list">
              {items.map((item) => (
                <li key={item.id}>
                  <button type="button" className={item.read ? "nb-item" : "nb-item is-unread"} onClick={() => openItem(item)}>
                    <strong>{item.title}</strong>
                    {item.body ? <span>{item.body}</span> : null}
                    <small>{ago(item.createdAt)}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="nb-empty">Nothing yet. Credential reviews and simulator deadlines show up here.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
