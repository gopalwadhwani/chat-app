const ONLINE_THRESHOLD_MS = 2 * 60 * 1000;

export const toDate = (timestamp) => {
  if (!timestamp) return null;
  if (typeof timestamp.toDate === "function") return timestamp.toDate();
  if (timestamp instanceof Date) return timestamp;
  if (typeof timestamp === "number") return new Date(timestamp);
  if (typeof timestamp.seconds === "number") {
    return new Date(timestamp.seconds * 1000);
  }
  return null;
};

export const formatTime = (timestamp) => {
  const date = toDate(timestamp);
  if (!date || Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

export const getDateKey = (timestamp) => {
  const date = toDate(timestamp);
  if (!date || Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
};

export const getDateLabel = (timestamp) => {
  const date = toDate(timestamp);
  if (!date || Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msgDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((today - msgDay) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
};

export const isUserOnline = (lastSeen) => {
  const date = toDate(lastSeen);
  if (!date) return false;
  return Date.now() - date.getTime() < ONLINE_THRESHOLD_MS;
};

export const formatLastSeen = (lastSeen) => {
  if (isUserOnline(lastSeen)) return "Online";
  const date = toDate(lastSeen);
  if (!date) return "Offline";

  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `Last seen ${Math.max(1, mins)}m ago`;

  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Last seen ${hours}h ago`;

  return `Last seen ${date.toLocaleDateString([], { month: "short", day: "numeric" })}`;
};
