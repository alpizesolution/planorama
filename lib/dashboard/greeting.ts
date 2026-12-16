export function dashboardGreeting(hour: number, displayName?: string | null) {
  const name = displayName?.trim();
  const greeting = hour >= 5 && hour < 12 ? "☀️ Good morning"
    : hour >= 12 && hour < 17 ? "🌤️ Good afternoon"
    : "🌙 Good evening";
  return name ? `${greeting}, ${name}!` : `${greeting}!`;
}
