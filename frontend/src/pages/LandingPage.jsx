import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { AuthForm } from '../components/AuthForm';
import LandingNavbar from '../components/landing/LandingNavbar';
import HeroSection from '../components/landing/HeroSection';
import ProductShowcaseSection from '../components/landing/ProductShowcaseSection';
import FeaturesBentoSection from '../components/landing/FeaturesBentoSection';
import TemplatesShowcaseSection from '../components/landing/TemplatesShowcaseSection';
import WorkflowAndCredibilitySection from '../components/landing/WorkflowAndCredibilitySection';
import FinalCtaAndFooter from '../components/landing/FinalCtaAndFooter';

export default function LandingPage({ onAuthSuccess, theme }) {
  const [showAuthModal, setShowAuthModal] = useState(false);

  return (
    <div
      className="min-h-screen bg-background text-foreground flex flex-col font-sans antialiased"
      style={{ fontFamily: "'Instrument Sans', 'Inter', sans-serif" }}
    >
      {/* Sticky Minimal Navigation */}
      <LandingNavbar onOpenAuth={() => setShowAuthModal(true)} />

      {/* Main Page Flow */}
      <main className="flex-1">
        <HeroSection />
        <ProductShowcaseSection />
        <FeaturesBentoSection />
        <TemplatesShowcaseSection />
        <WorkflowAndCredibilitySection />
      </main>

      {/* Conversion Block & Footer */}
      <FinalCtaAndFooter onOpenAuth={() => setShowAuthModal(true)} />

      {/* Optional Google Sign-In Modal */}
      <AnimatePresence>
        {showAuthModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Sign in to SlideOS"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowAuthModal(false)}
              className="absolute inset-0 bg-black/70 backdrop-blur-xs"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              transition={{ duration: 0.2 }}
              className="relative w-full max-w-md bg-card rounded-2xl shadow-2xl border border-border overflow-hidden flex flex-col p-6 text-center"
            >
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                aria-label="Close authentication dialog"
                className="absolute top-4 right-4 text-neutral-400 hover:text-neutral-100 transition-colors cursor-pointer bg-transparent border-0 p-1 rounded-md"
              >
                <X className="w-4 h-4" />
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
