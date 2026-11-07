import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, useScroll, useTransform } from 'framer-motion';
import { 
  ArrowRight, 
  ShieldCheck, 
  Palette, 
  X, 
  Zap 
} from 'lucide-react';
import { AuthForm } from '../components/AuthForm';
import StageshowHeroStage from '../components/StageshowHeroStage';
import LandingScrollSections from '../components/LandingScrollSections';

export default function LandingPage({ onAuthSuccess, theme }) {
  const navigate = useNavigate();
  const [promptText, setPromptText] = useState('');
  const [showAuthModal, setShowAuthModal] = useState(false);
  const heroRef = useRef(null);

  // Global scroll tracking for top indicator
  const { scrollYProgress } = useScroll();

  // Scroll-driven 3D perspective transforms for the Hero Studio Stage
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"]
  });

  const heroRotateX = useTransform(heroScroll, [0, 1], [0, 14]);
  const heroScale = useTransform(heroScroll, [0, 1], [1, 0.90]);
  const heroTranslateY = useTransform(heroScroll, [0, 1], [0, 56]);
  const heroOpacity = useTransform(heroScroll, [0, 0.75, 1], [1, 0.9, 0.35]);
  const ambientOrbY = useTransform(heroScroll, [0, 1], [0, -140]);

  const SUGGESTED_TOPICS = [
    { label: "🚀 Series A Pitch", query: "Series A Pitch Deck: Enterprise AI Workflow Platform" },
    { label: "⚡ Cloud Architecture", query: "Cloud Native Event-Driven Microservices Architecture" },
    { label: "🌿 Clean Energy 2030", query: "2030 Renewable Grid & Grid-Scale Battery Strategy" }
  ];

  const handleStartGenerate = (e) => {
    e.preventDefault();
    if (!promptText.trim()) return;
    sessionStorage.setItem("slideos_pending_prompt", promptText.trim());
    navigate('/create');
  };

  const handleTopicClick = (query) => {
    setPromptText(query);
  };

  return (
    <div className="min-h-screen bg-background flex flex-col justify-between font-sans relative overflow-hidden select-none font-jakarta">
      
      {/* Top Sticky Scroll Progress Line */}
      <motion.div 
        style={{ scaleX: scrollYProgress, transformOrigin: '0%' }} 
        className="fixed top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-orange-500 via-amber-400 to-cyan-400 z-[100] shadow-[0_0_12px_rgba(249,115,22,0.8)] pointer-events-none" 
      />

      {/* Dynamic Font Styling Imports */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Caveat:wght@600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;700&display=swap');
        .font-cursive {
          font-family: 'Caveat', cursive;
        }
        .font-jakarta {
          font-family: 'Plus Jakarta Sans', sans-serif;
        }
        .font-mono-code {
          font-family: 'Space Grotesk', monospace;
        }
      `}</style>

      {/* Subtle dark engineering dot-matrix grid overlay */}
      <div 
        className="absolute inset-0 pointer-events-none opacity-[0.14] -z-10"
        style={{
          backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.25) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
          maskImage: 'radial-gradient(ellipse 60% 50% at 50% 25%, #000 70%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 60% 50% at 50% 25%, #000 70%, transparent 100%)'
        }}
      />

      {/* Ambient glow mesh backdrops - reactive to scroll depth */}
      <motion.div 
        style={{ y: ambientOrbY }}
        className="absolute top-0 left-1/4 w-96 h-96 bg-orange-500/10 rounded-full blur-3xl pointer-events-none -z-10" 
      />
      <motion.div 
        style={{ y: ambientOrbY }}
        className="absolute top-1/3 right-1/4 w-[450px] h-[450px] bg-orange-500/5 rounded-full blur-3xl pointer-events-none -z-10" 
      />

      {/* 1. Header Navigation Bar */}
      <header className="sticky top-0 z-50 w-full bg-background/90 backdrop-blur-md border-b border-border">
        <div className="w-full max-w-6xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-full bg-orange-500 flex items-center justify-center shadow-xs">
              <div className="w-2.5 h-2.5 rounded-full bg-white" />
            </div>
            <span className="font-extrabold text-xl text-slate-100 tracking-tight">
              SlideOS
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button 
              onClick={() => navigate('/my-presentations')}
              className="text-xs font-semibold text-slate-400 hover:text-slate-100 transition-colors cursor-pointer bg-transparent border-0 outline-none hidden sm:inline"
            >
              Library
            </button>

            <button 
              onClick={() => setShowAuthModal(true)}
              className="text-xs font-semibold text-slate-400 hover:text-slate-100 transition-colors cursor-pointer bg-transparent border border-slate-700/60 rounded-xl px-3 py-1.5 outline-none flex items-center gap-1.5 hover:border-slate-500"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
              </svg>
              <span className="hidden sm:inline">Sign in with Google</span>
              <span className="sm:hidden">Sign In</span>
            </button>

            <button 
              onClick={() => navigate('/create')}
              className="bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold px-4 py-2 rounded-xl transition-all cursor-pointer shadow-xs border-t border-white/20 border-x border-white/10 active:scale-95"
            >
              Open Workspace
            </button>
          </div>
        </div>
      </header>

      {/* 2. Hero Section: Left Copy & Input, Right Stageshow Faux UI Stage */}
      <main 
        ref={heroRef}
        className="flex-1 w-full max-w-6xl mx-auto px-6 pb-12 md:pb-20 pt-8 lg:pt-14 flex flex-col lg:flex-row items-center gap-12 lg:gap-14 relative z-10 justify-center"
      >
        
        {/* Left Side Hero Copy */}
        <div className="flex-1 flex flex-col text-left gap-5 lg:max-w-xl">
          
          {/* Release Badge */}
          <div className="inline-flex items-center gap-2 bg-orange-500/15 border border-orange-500/30 text-orange-400 rounded-full py-1.5 px-3.5 w-fit shadow-2xs">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-400 animate-pulse" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Next-Gen Presentation Engine</span>
          </div>

          {/* Hero Headings with Cursive accents */}
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-slate-100 leading-[1.08]">
            Structure your slides{' '}
            <span className="font-cursive text-orange-500 font-medium lowercase text-[1.18em] relative inline-block pr-1">
              beautifully
            </span>{' '}
            in seconds.
          </h1>

          <p className="text-sm sm:text-base text-slate-400 font-medium leading-relaxed max-w-md">
            Type your topic or paste raw notes. SlideOS produces a clean, professional slide deck with curated typography and declarative layouts.
          </p>

          {/* Interactive Spotlight Prompt input */}
          <div className="flex flex-col gap-2.5 w-full">
            <form 
              onSubmit={handleStartGenerate}
              className="w-full bg-[#16181d] border border-border/80 rounded-2xl p-2 flex items-center shadow-[0_20px_48px_-12px_rgba(0,0,0,0.45),0_1px_0_rgba(255,255,255,0.06)_inset] focus-within:border-orange-500/80 focus-within:shadow-[0_20px_48px_-12px_rgba(234,88,12,0.35)] transition-all"
            >
              <input
                type="text"
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                placeholder="e.g. Q3 Strategic Growth & Retention Deck..."
                aria-label="Presentation topic"
                required
                minLength={2}
                className="flex-1 bg-transparent border-0 px-3 text-slate-100 placeholder-slate-500 outline-none text-sm font-medium"
              />
              <button
                type="submit"
                disabled={!promptText.trim()}
                className="bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs py-2.5 px-5 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-sm border-t border-white/20 border-x border-white/10 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>Generate Deck</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>

            {/* Instant Clickable Suggestion Chips */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mr-1">
                Try:
              </span>
              {SUGGESTED_TOPICS.map((topic) => (
                <button
                  key={topic.label}
                  type="button"
                  onClick={() => handleTopicClick(topic.query)}
                  className="text-[11px] font-medium text-slate-400 hover:text-orange-400 bg-zinc-900/90 hover:bg-zinc-800 border border-border/60 hover:border-orange-500/40 rounded-full px-2.5 py-0.5 transition-all cursor-pointer flex items-center gap-1"
                >
                  <span>{topic.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Core Highlights */}
          <div className="flex items-center gap-6 mt-1 text-slate-400 text-xs font-semibold">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-orange-500" />
              <span>No Sign-Up Wall</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Palette className="w-4 h-4 text-orange-400" />
              <span>12 Curated Themes</span>
            </div>
            <div className="flex items-center gap-1.5 hidden sm:flex">
              <Zap className="w-4 h-4 text-cyan-400" />
              <span>Native PPTX & PDF</span>
            </div>
          </div>

        </div>

        {/* Right Side: Stageshow Interactive Faux Product Stage with 3D Perspective Scroll Physics */}
        <motion.div 
          style={{
            rotateX: heroRotateX,
            scale: heroScale,
            y: heroTranslateY,
            opacity: heroOpacity,
            transformPerspective: 1200,
            transformOrigin: "center top"
          }}
          className="flex-1 w-full max-w-xl lg:max-w-none relative flex justify-center"
        >
          <StageshowHeroStage onOpenWorkspace={() => navigate('/create')} />
        </motion.div>

      </main>

      {/* Scroll-triggered sections below the hero */}
      <LandingScrollSections
        onGetStarted={() => navigate('/create')}
      />

      {/* 3. Footer branding details */}
      <footer className="w-full py-6 border-t border-border bg-background/60 relative z-10">
        <div className="max-w-6xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs font-semibold text-slate-500">
          <span>&copy; 2026 SlideOS Presentation builder. All rights reserved.</span>
          <div className="flex gap-4">
            <a href="#" className="hover:text-slate-300 transition-colors">Privacy Policy</a>
            <a href="#" className="hover:text-slate-300 transition-colors">Terms of Service</a>
          </div>
        </div>
      </footer>

      {/* 4. Floating glassmorphic authentication modal */}
      <AnimatePresence>
        {showAuthModal && (
          <div className="fixed inset-0 z-999 flex items-center justify-center p-4">
            
            {/* Dark glass overlay backdrop */}
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowAuthModal(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />

            {/* Modal Card content */}
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.25 }}
              className="relative w-full max-w-md bg-background/95 backdrop-blur-md rounded-2xl shadow-[0_30px_90px_rgba(0,0,0,0.5)] border border-border overflow-hidden flex flex-col p-6 text-center select-none"
            >
              {/* Close Button */}
              <button 
                onClick={() => setShowAuthModal(false)}
                aria-label="Close authentication dialog"
                className="absolute top-4 right-4 text-slate-500 hover:text-slate-100 transition-colors cursor-pointer bg-transparent border-0 outline-none"
              >
                <X className="w-5 h-5" />
              </button>

              <AuthForm 
                onAuthSuccess={() => {
                  setShowAuthModal(false);
                  if (onAuthSuccess) onAuthSuccess();
                }}
                onDismiss={() => setShowAuthModal(false)}
                theme={theme}
                isModal={true}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
