import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu, X, ArrowRight, FolderOpen } from 'lucide-react';

const NAV_LINKS = [
  { label: 'Product', href: '#product' },
  { label: 'Capabilities', href: '#capabilities' },
  { label: 'Workflow', href: '#workflow' },
];

export default function LandingNavbar({ onOpenAuth }) {
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState(() => {
    try {
      const token = localStorage.getItem('token');
      const stored = localStorage.getItem('user');
      return token && stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const syncAuth = () => {
      try {
        const token = localStorage.getItem('token');
        const stored = localStorage.getItem('user');
        setUser(token && stored ? JSON.parse(stored) : null);
      } catch {
        setUser(null);
      }
    };
    window.addEventListener('auth-state-changed', syncAuth);
    return () => window.removeEventListener('auth-state-changed', syncAuth);
  }, []);

  const handleNavAnchor = (e, href) => {
    e.preventDefault();
    setMobileOpen(false);
    const id = href.replace('#', '');
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <header
      className={`sticky top-0 z-50 w-full transition-colors duration-200 ${
        scrolled
          ? 'bg-background/90 backdrop-blur-md border-b border-border'
          : 'bg-background/60 backdrop-blur-sm border-b border-transparent'
      }`}
    >
      <div className="max-w-6xl mx-auto px-5 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <Link
          to="/"
          className="flex items-center gap-2.5 text-foreground hover:opacity-90 transition-opacity shrink-0"
        >
          <span className="w-7 h-7 rounded-lg bg-orange-500 flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]">
            <svg
              className="w-4 h-4 text-white"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <rect x="2" y="3" width="12" height="9" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
              <path d="M5 6.5H11M5 9H8.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </span>
          <span className="text-[15px] font-semibold tracking-tight text-foreground">
            SlideOS
          </span>
        </Link>

        {/* Center navigation */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-8">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => handleNavAnchor(e, item.href)}
              className="text-[13px] font-medium text-neutral-400 hover:text-neutral-100 transition-colors"
            >
              {item.label}
            </a>
          ))}
          <Link
            to="/my-presentations"
            className="text-[13px] font-medium text-neutral-400 hover:text-neutral-100 transition-colors"
          >
            Library
          </Link>
        </nav>

        {/* Right actions */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => navigate('/my-presentations')}
              className="inline-flex items-center gap-2 text-[13px] font-medium text-neutral-300 hover:text-white px-2.5 py-1.5 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
            >
              {user.avatar ? (
                <img
                  src={user.avatar}
                  alt={user.name || 'Account'}
                  className="w-5 h-5 rounded-full object-cover border border-border"
                />
              ) : (
                <FolderOpen className="w-3.5 h-3.5 text-orange-500" />
              )}
              <span className="max-w-[110px] truncate">{user.name || 'My Decks'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="text-[13px] font-medium text-neutral-300 hover:text-white px-3 py-1.5 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
            >
              Sign in
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate('/create')}
            className="inline-flex items-center gap-1.5 bg-orange-500 hover:bg-orange-600 text-white text-[13px] font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] active:translate-y-px"
          >
            <span>Open Studio</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Mobile menu button */}
        <div className="flex md:hidden items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/create')}
            className="bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
          >
            Open Studio
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="p-2 rounded-lg text-neutral-300 hover:text-white hover:bg-white/5 border border-border cursor-pointer"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-border bg-background px-5 py-4 flex flex-col gap-3">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => handleNavAnchor(e, item.href)}
              className="text-sm font-medium text-neutral-300 hover:text-white py-1"
            >
              {item.label}
            </a>
          ))}
          <Link
            to="/my-presentations"
            onClick={() => setMobileOpen(false)}
            className="text-sm font-medium text-neutral-300 hover:text-white py-1"
          >
            Library
          </Link>
          <div className="pt-2 border-t border-border flex items-center justify-between gap-3">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  navigate('/my-presentations');
                }}
                className="text-sm font-medium text-neutral-200 hover:text-white py-1.5 cursor-pointer"
              >
                Signed in as {user.name || user.email}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenAuth();
                }}
                className="text-sm font-medium text-neutral-200 hover:text-white py-1.5 cursor-pointer"
              >
                Sign in with Google
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
