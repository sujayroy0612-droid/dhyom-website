// Soft fade and tiny upward drift on every page navigation.
// template.tsx re-mounts on each route change, so the CSS animation replays by itself.
// It is CSS, not JavaScript, so the page text is visible in the HTML that search
// engines and link previews read.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
