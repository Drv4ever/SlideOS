import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, LogOut, User as UserIcon } from 'lucide-react';
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from './ui/navigation-menu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Button } from './ui/button';
import { AuthForm } from './AuthForm';

const engineLinks = [
  {
    title: 'Creative Engine',
    href: '/create?engine=creative',
    description: 'Generate visually stunning presentations with AI-powered design.',
  },
  {
    title: 'Outline Planner',
    href: '/create?engine=outline',
    description: 'Structure your ideas into a clear, well-organized outline.',
  },
  {
    title: 'Minimalist Studio',
    href: '/create?engine=minimalist',
    description: 'Clean, focused slides that let your content shine.',
  },
];

export function Header({ themeColors, isAuthenticated, onLogout }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);

  useEffect(() => {
    const updateUser = () => {
      try {
        const stored = localStorage.getItem('user');
        setUser(stored ? JSON.parse(stored) : null);
      } catch (e) {
        setUser(null);
      }
    };
    updateUser();
    window.addEventListener('auth-state-changed', updateUser);
    return () => window.removeEventListener('auth-state-changed', updateUser);
  }, [isAuthenticated]);

  const handleLogoutClick = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    if (onLogout) onLogout();
    window.dispatchEvent(new CustomEvent('auth-state-changed', { detail: null }));
    window.dispatchEvent(new CustomEvent('refresh-sidebar-decks'));
  };

  return (
    <>
      <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-lg border-b border-border transition-all duration-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-12">
            {/* Left side: Brand + Engines + Library */}
            <div className="flex items-center gap-6">
              <button
                onClick={() => navigate('/')}
                type="button"
                className="text-base font-bold bg-gradient-to-r bg-clip-text text-transparent transition-all duration-500 cursor-pointer flex items-center gap-2"
                style={{
                  backgroundImage: `linear-gradient(to right, ${themeColors?.primary || '#f97316'}, ${themeColors?.accent || '#fb923c'})`,
                }}
              >
                <div className="w-5 h-5 rounded-full bg-orange-500 flex items-center justify-center shadow-xs shrink-0">
                  <div className="w-2.5 h-2.5 rounded-full bg-white" />
                </div>
                <span>SlideOS</span>
              </button>

              <NavigationMenu className="hidden md:flex">
                <NavigationMenuList>
                  <NavigationMenuItem>
                    <NavigationMenuTrigger>Engines</NavigationMenuTrigger>
                    <NavigationMenuContent>
                      <ul className="grid w-[380px] gap-2 p-2 md:w-[460px] md:grid-cols-2">
                        {engineLinks.map((engine) => (
                          <li key={engine.title}>
                            <NavigationMenuLink asChild>
                              <Link
                                to={engine.href}
                                className="block select-none rounded-lg p-2.5 leading-none no-underline outline-none transition-colors hover:bg-accent hover:text-accent-foreground"
                              >
                                <div className="text-xs font-semibold">{engine.title}</div>
                                <div className="line-clamp-2 text-[11px] text-muted-foreground mt-1">
                                  {engine.description}
                                </div>
                              </Link>
                            </NavigationMenuLink>
                          </li>
                        ))}
                      </ul>
                    </NavigationMenuContent>
                  </NavigationMenuItem>

                  <NavigationMenuItem>
                    <NavigationMenuLink asChild className={navigationMenuTriggerStyle()}>
                      <Link to="/create">New Deck</Link>
                    </NavigationMenuLink>
                  </NavigationMenuItem>

                  <NavigationMenuItem>
                    <NavigationMenuLink asChild className={navigationMenuTriggerStyle()}>
                      <Link to="/my-presentations">Library</Link>
                    </NavigationMenuLink>
                  </NavigationMenuItem>
                </NavigationMenuList>
              </NavigationMenu>
            </div>

            {/* Right side: Google Auth (Optional) or User Profile */}
            <div className="flex items-center gap-3">
              {isAuthenticated && user ? (
                <div className="flex items-center gap-2.5">
                  {user.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.name || 'User'}
                      className="w-7 h-7 rounded-full border border-border object-cover"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-orange-500/10 text-orange-500 flex items-center justify-center font-bold text-xs">
                      {user.name ? user.name[0].toUpperCase() : 'U'}
                    </div>
                  )}
                  <span className="text-xs font-medium text-foreground hidden sm:inline max-w-[120px] truncate">
                    {user.name || user.email}
                  </span>
                  <Button
                    onClick={handleLogoutClick}
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 text-xs text-muted-foreground hover:text-destructive gap-1"
                    title="Sign Out"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Sign Out</span>
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-muted-foreground hidden lg:inline">
                    Guest Mode • Free to use
                  </span>
                  <Button
                    onClick={() => setShowAuthModal(true)}
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs font-medium border-border hover:border-orange-500/50 hover:bg-orange-500/5 gap-1.5 shadow-2xs"
                  >
                    {/* Official Google G SVG icon */}
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                    <span>Sign in with Google</span>
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Optional Google Sign-In Dialog Modal */}
      <Dialog open={showAuthModal} onOpenChange={setShowAuthModal}>
        <DialogContent className="sm:max-w-md p-0 overflow-hidden border-border bg-card">
          <AuthForm
            isModal={true}
            onAuthSuccess={() => setShowAuthModal(false)}
            onDismiss={() => setShowAuthModal(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
