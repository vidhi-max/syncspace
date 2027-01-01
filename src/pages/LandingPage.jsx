import { Link } from 'react-router-dom';
import {
  ArrowRight,
  FileText,
  FolderKanban,
  MessageSquare,
  ShieldCheck,
  History,
  Paperclip,
  Sun,
  Moon,
  Check,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { Logo, Button } from '../components/ui';

const CAPABILITIES = [
  {
    icon: FileText,
    title: 'Conflict-free CRDT docs',
    description:
      'Co-author RFCs, architecture specs, and meeting notes simultaneously with Yjs state synchronization, live presence, and zero silent overwrites.',
  },
  {
    icon: History,
    title: 'Immutable version history',
    description:
      'Capture named snapshots at key milestones and restore any previous version with a single click—broadcast live to every connected editor.',
  },
  {
    icon: FolderKanban,
    title: 'Focused project tracking',
    description:
      'Connect deadlines, priorities, progress, assigned members, docs, and activity timelines inside every workspace.',
  },
  {
    icon: MessageSquare,
    title: 'Channels & direct messages',
    description:
      'Instant team communication over Socket.IO with typing indicators, read receipts, message editing, and inline file sharing.',
  },
  {
    icon: ShieldCheck,
    title: 'Server-enforced RBAC',
    description:
      'Owner, Admin, Member, and Viewer permissions enforced across every REST endpoint, Socket.IO room, and file download.',
  },
  {
    icon: Paperclip,
    title: 'Protected shared resources',
    description:
      'Organize technical links and validated file uploads by project with search, metadata, and permission-checked downloads.',
  },
];

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-screen bg-app text-ink flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
          <Link to="/" className="shrink-0">
            <Logo size="md" />
          </Link>
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg text-ink-secondary hover:bg-subtle hover:text-ink transition-colors"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {isAuthenticated ? (
              <Link to="/dashboard">
                <Button>
                  Open Dashboard <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login" className="hidden sm:inline-block">
                  <Button variant="ghost">Sign in</Button>
                </Link>
                <Link to="/register">
                  <Button>
                    Get started <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-5 pt-16 pb-14 lg:pt-24 lg:pb-20">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand">
                One workspace. One team. Infinite possibilities.
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.1] text-ink">
                Where engineering teams plan, write, and ship in real time.
              </h1>
              <p className="text-base sm:text-[17px] text-ink-secondary leading-relaxed max-w-xl">
                SyncSpace unites project tracking, conflict-free collaborative documentation,
                team messaging, and protected file sharing in a single fast workspace backed by
                Node.js, MongoDB, Socket.IO, and Yjs.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link to={isAuthenticated ? '/dashboard' : '/register'}>
                  <Button size="lg">
                    {isAuthenticated ? 'Go to dashboard' : 'Create free workspace'}
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Link to="/login">
                  <Button variant="secondary" size="lg">
                    Try live demo
                  </Button>
                </Link>
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-brand" /> Full MERN + Socket.IO stack
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-brand" /> Yjs CRDT co-editing
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-brand" /> Dark & light themes
                </span>
              </div>
            </div>

            {/* Product Preview Frame */}
            <div className="lg:col-span-6">
              <div className="surface-card shadow-card overflow-hidden">
                <div className="h-10 bg-subtle border-b border-line px-4 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
                  </div>
                  <span className="font-mono text-[11px] text-ink-muted">
                    RFC-014 · v2 · synced
                  </span>
                </div>
                <div className="p-6 space-y-5 bg-surface">
                  <div className="flex items-center justify-between gap-4 border-b border-line pb-4">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-brand">
                        Nova Product Engineering
                      </p>
                      <h2 className="text-lg font-bold text-ink mt-0.5">
                        RFC-014: Conflict-Free Document Sync
                      </h2>
                    </div>
                    <div className="flex -space-x-2 shrink-0">
                      {['ML', 'AM', 'PN'].map((init, i) => (
                        <span
                          key={init}
                          className="w-7 h-7 rounded-full text-[10px] font-bold text-white flex items-center justify-center ring-2 ring-surface"
                          style={{
                            backgroundColor: ['#0f766e', '#0369a1', '#b45309'][i],
                          }}
                        >
                          {init}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2.5 text-sm text-ink-secondary leading-relaxed">
                    <p>
                      Concurrent updates are merged via Yjs state vectors rather than overwritten.
                      <span className="inline-block w-0.5 h-4 bg-brand align-middle ml-0.5 animate-pulse" />
                    </p>
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center gap-2.5 text-xs">
                        <span className="w-4 h-4 rounded bg-brand-soft text-brand flex items-center justify-center font-bold">
                          ✓
                        </span>
                        <span className="text-ink">Server-side Y.Doc registry with idle flush</span>
                      </div>
                      <div className="flex items-center gap-2.5 text-xs">
                        <span className="w-4 h-4 rounded bg-brand-soft text-brand flex items-center justify-center font-bold">
                          ✓
                        </span>
                        <span className="text-ink">Role-based room authorization on Socket.IO</span>
                      </div>
                      <div className="flex items-center gap-2.5 text-xs">
                        <span className="w-4 h-4 rounded border border-line-strong" />
                        <span className="text-ink-muted">Benchmark 50 simultaneous collaborators</span>
                      </div>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-line flex items-center justify-between text-xs text-ink-muted">
                    <span className="font-mono">#engineering · 2 typing</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      ● All changes saved
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities */}
        <section className="border-t border-line bg-surface">
          <div className="max-w-6xl mx-auto px-5 py-16 lg:py-20">
            <div className="max-w-2xl mb-12">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink">
                Built as a real product, not a mockup
              </h2>
              <p className="text-sm sm:text-base text-ink-secondary mt-2.5 leading-relaxed">
                Every view connects directly to authenticated Express APIs, MongoDB schemas with
                indexes, and room-scoped Socket.IO channels.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
              {CAPABILITIES.map(({ icon: Icon, title, description }) => (
                <div key={title} className="space-y-2.5">
                  <div className="w-9 h-9 rounded-lg bg-brand-soft text-brand flex items-center justify-center">
                    <Icon className="w-4.5 h-4.5" />
                  </div>
                  <h3 className="text-base font-bold text-ink">{title}</h3>
                  <p className="text-sm text-ink-secondary leading-relaxed">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Roles Strip */}
        <section className="border-t border-line bg-app">
          <div className="max-w-6xl mx-auto px-5 py-16 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-ink">
                Ready to collaborate with your team?
              </h2>
              <p className="text-sm text-ink-secondary mt-1">
                Sign in with a seeded demo account or create your own workspace in seconds.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Link to="/login">
                <Button variant="secondary" size="lg">
                  Sign in
                </Button>
              </Link>
              <Link to="/register">
                <Button size="lg">
                  Start free <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface py-6">
        <div className="max-w-6xl mx-auto px-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-ink-muted">
          <Logo size="sm" />
          <p>SyncSpace — One workspace. One team. Infinite possibilities.</p>
        </div>
      </footer>
    </div>
  );
}
