// "8:15 AM", "8:15 AM tomorrow", or "8:15 AM on Monday", in the reader's own time zone.
export function openingTime(ms) {
  const at = new Date(ms), day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(at) - day(new Date())) / 864e5);
  const time = at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return days <= 0 ? time : days === 1 ? `${time} tomorrow` : `${time} on ${at.toLocaleDateString('en-US', { weekday: 'long' })}`;
}
export function countdown(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h} hr ${m} min` : `${m}:${String(s % 60).padStart(2, '0')}`;
}
