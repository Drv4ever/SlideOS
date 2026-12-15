import { useState, useEffect, lazy, Suspense } from 'react';
import { Routes, Route, useLocation, Link } from "react-router-dom";
import { Header } from './components/Header.jsx';
import { Footer } from './components/Footer.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { SidebarProvider, SidebarTrigger } from './components/ui/sidebar.jsx';
import { AppSidebar } from './components/AppSidebar.jsx';
import { PresentationGenerator } from './components/PresentationGenerator.jsx';
import MyPresentations from './pages/MyPresentations.jsx';
import { themes } from './utils/themes';

const PresentationPreview = lazy(() => import('./pages/PresentationPreview.jsx'));
const PresentationView = lazy(() => import('./pages/PresentationView.jsx'));
const LandingPage = lazy(() => import('./pages/LandingPage.jsx'));
const ShareView = lazy(() => import('./pages/ShareView.jsx'));

function getStoredToken() {
  const token = localStorage.getItem("token");

  if (!token) {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    return null;
  }

  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const paddedBase64 = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const payload = JSON.parse(atob(paddedBase64));
    const isExpired = payload.exp * 1000 < Date.now();
    return isExpired ? null : token;
  } catch (error) {
    return null;
  }
}

const DEFAULT_THEME =
  themes.find((t) => t.id === 'cornflower') || themes[0];

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => getStoredToken() !== null
  );
  const location = useLocation();

  const isPresentationRoute = location.pathname.includes("presentation-view");
  const isLandingRoute = location.pathname === "/" || location.pathname === "/landing";

  const [presentationTheme, setPresentationTheme] = useState({
    name: DEFAULT_THEME?.name || 'Cornflower Blue',
    colors: DEFAULT_THEME?.colors || {},
    fontFamily: DEFAULT_THEME?.fontFamily || {
      heading: 'Space Grotesk',
      body: 'DM Sans'
    }
  });

  useEffect(() => {
    const handleAuthChange = () => {
      setIsAuthenticated(getStoredToken() !== null);
    };
    window.addEventListener("auth-state-changed", handleAuthChange);
    return () => window.removeEventListener("auth-state-changed", handleAuthChange);
  }, []);

  const handleAuthSuccess = () => {
    setIsAuthenticated(true);
  };

  const handleThemeChange = (nextTheme) => {
    setPresentationTheme({
      name: nextTheme?.name || presentationTheme.name,
      colors: nextTheme?.colors || presentationTheme.colors,
      fontFamily: nextTheme?.fontFamily || nextTheme?.fonts || presentationTheme.fontFamily,
    });
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setIsAuthenticated(false);
    window.dispatchEvent(new CustomEvent("auth-state-changed", { detail: null }));
    window.dispatchEvent(new CustomEvent("refresh-sidebar-decks"));
  };

  const mainContent = (
    <Suspense
      fallback={
        <div className="flex-1 flex items-center justify-center min-h-[40vh]">
          <div className="w-8 h-8 rounded-full border-2 border-border border-t-orange-500 animate-spin" />
        </div>
      }
    >
      <Routes>
        {/* Landing Page: Visible FIRST when anyone opens the site */}
        <Route 
          path="/" 
          element={
            <LandingPage
              onAuthSuccess={handleAuthSuccess}
              theme={presentationTheme}
            />
          } 
        />
        <Route 
          path="/landing" 
          element={
            <LandingPage
              onAuthSuccess={handleAuthSuccess}
              theme={presentationTheme}
            />
          } 
        />

        {/* Presentation Generator Workspace: Open to all without login */}
        <Route 
          path="/create" 
          element={
            <PresentationGenerator 
              onThemeChange={handleThemeChange} 
            />
          } 
        />
        <Route 
          path="/generator" 
          element={
            <PresentationGenerator 
              onThemeChange={handleThemeChange} 
            />
          } 
        />

        {/* Outline Editor: Open to all */}
        <Route 
          path="/preview" 
          element={<PresentationPreview />}
        />

        {/* Visual Canvas Editor & Presenter: Open to all */}
        <Route 
          path="/presentation-view" 
          element={<PresentationView />}
        />

        {/* Presentations Library: Works with local storage + cloud */}
        <Route
          path="/my-presentations"
          element={<MyPresentations />}
        />

        {/* Public share viewer */}
        <Route
          path="/share/:id"
          element={<ShareView />}
        />

        {/* Fallback for unknown routes */}
        <Route
          path="*"
          element={
            <div className="flex-1 flex flex-col items-center justify-center min-h-[50vh] text-center gap-4 px-4">
              <div className="text-xs font-bold uppercase tracking-widest text-orange-500">
                404 · Page not found
              </div>
              <h1 className="text-2xl font-bold text-foreground">
                This SlideOS route doesn&apos;t exist
              </h1>
              <p className="text-sm text-muted-foreground max-w-md">
                SlideOS is open without an account — jump straight into the Studio or browse your Library.
              </p>
              <div className="flex items-center gap-3 mt-1">
                <Link
                  to="/create"
                  className="bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold px-4 py-2 rounded-xl transition-colors"
                >
                  Open Studio
                </Link>
                <Link
                  to="/my-presentations"
                  className="border border-border bg-card hover:bg-muted text-foreground text-xs font-semibold px-4 py-2 rounded-xl transition-colors"
                >
                  My Library
                </Link>
              </div>
            </div>
          }
        />
      </Routes>
    </Suspense>
  );

  // Presentation route is fullscreen
  if (isPresentationRoute) {
    return (
      <ErrorBoundary>
        <div
          className="min-h-screen transition-all duration-500 bg-background"
          style={{
            fontFamily: `${presentationTheme.fontFamily?.body || 'Inter'}, sans-serif`,
          }}
        >
          {mainContent}
        </div>
      </ErrorBoundary>
    );
  }

  // Standalone landing page if visited explicitly
  if (isLandingRoute) {
    return (
      <ErrorBoundary>
        <div
          className="min-h-screen transition-all duration-500 bg-background"
          style={{
            fontFamily: `${presentationTheme.fontFamily?.body || 'Inter'}, sans-serif`,
          }}
        >
          {mainContent}
        </div>
      </ErrorBoundary>
    );
  }

  // Standard frictionless workspace for EVERY user
  return (
    <ErrorBoundary>
      <div 
        className="min-h-screen transition-all duration-500 flex font-sans bg-background text-foreground"
        style={{
          fontFamily: `${presentationTheme.fontFamily?.body || 'Inter'}, sans-serif`,
        }}
      >
        <SidebarProvider>
          <div className="print:hidden">
            <AppSidebar onLogout={handleLogout} />
          </div>
          <div className="flex flex-1 flex-col h-svh overflow-hidden bg-background print:block print:h-auto print:overflow-visible">
            <div className="print:hidden shrink-0">
              <Header
                themeColors={presentationTheme}
                isAuthenticated={isAuthenticated}
                onLogout={handleLogout}
              />
            </div>
            <div className="flex flex-1 flex-col min-h-0 print:p-0">
              <div className="flex items-center gap-2 px-4 pt-3 pb-1 shrink-0 print:hidden">
                <SidebarTrigger />
              </div>
              <main className="flex-1 min-h-0 overflow-y-auto px-6 pb-6 md:px-10 md:pb-8 flex flex-col print:overflow-visible print:bg-transparent print:p-0">
                {mainContent}
              </main>
            </div>
          </div>
        </SidebarProvider>
      </div>
    </ErrorBoundary>
  );
}
