import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { RevealBlock } from './ScrollReveal';

export default function FinalCtaAndFooter({ onOpenAuth }) {
  const navigate = useNavigate();

  const scrollToSection = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      {/* ===================================================================
          Final Conversion Section
         =================================================================== */}
      <section className="border-t border-border bg-background py-20 sm:py-24 px-5 sm:px-6">
        <div className="max-w-4xl mx-auto text-center flex flex-col items-center">
          <RevealBlock>
            <h2
              className="text-4xl sm:text-5xl md:text-6xl font-normal tracking-[-0.025em] text-foreground leading-[1.02]"
              style={{ fontFamily: "'Instrument Serif', Georgia, serif" }}
            >
              Your next deck,{' '}
              <em className="italic text-orange-500 font-normal">structured in seconds.</em>
            </h2>
          </RevealBlock>

          <RevealBlock delay={0.1}>
            <p className="mt-4 text-sm sm:text-base text-neutral-400 max-w-lg leading-relaxed">
              Open the generator in Guest Mode with no sign-up required, or start from a template
              and export directly to PowerPoint.
            </p>
          </RevealBlock>

          <RevealBlock delay={0.18}>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/create')}
                className="inline-flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold px-6 py-3 rounded-lg transition-colors cursor-pointer"
              >
                <span>Start building free</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/my-presentations')}
                className="inline-flex items-center justify-center gap-2 bg-card hover:bg-[#2a2a2a] border border-border text-neutral-200 text-sm font-medium px-5 py-3 rounded-lg transition-colors cursor-pointer"
              >
                <span>Open Library</span>
              </button>
            </div>
          </RevealBlock>
        </div>
      </section>

      {/* ===================================================================
          Footer
         =================================================================== */}
      <footer className="border-t border-border bg-[#141414] py-14 px-5 sm:px-6">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-8 pb-10 border-b border-border">
            {/* Brand column */}
            <div className="col-span-2 sm:col-span-1 space-y-3">
              <Link to="/" className="inline-flex items-center gap-2 text-foreground">
                <span className="w-6 h-6 rounded-md bg-orange-500 flex items-center justify-center">
                  <svg
                    className="w-3.5 h-3.5 text-white"
                    viewBox="0 0 16 16"
                    fill="none"
                    aria-hidden="true"
                  >
                    <rect x="2" y="3" width="12" height="9" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
                    <path d="M5 6.5H11M5 9H8.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </span>
                <span className="text-sm font-semibold tracking-tight">SlideOS</span>
              </Link>
              <p className="text-xs text-neutral-500 leading-relaxed max-w-[220px]">
                Presentation studio with declarative layouts, dual editors, and native PPTX/PDF export.
              </p>
            </div>

            {/* Workspace */}
            <div>
              <h3 className="text-xs font-semibold text-neutral-300 mb-3">
                Workspace
              </h3>
              <ul className="space-y-2 text-xs text-neutral-400">
                <li>
                  <Link to="/create" className="hover:text-neutral-100 transition-colors">
                    New Presentation
                  </Link>
                </li>
                <li>
                  <Link to="/create?engine=creative" className="hover:text-neutral-100 transition-colors">
                    Creative Engine
                  </Link>
                </li>
                <li>
                  <Link to="/create?engine=outline" className="hover:text-neutral-100 transition-colors">
                    Outline Planner
                  </Link>
                </li>
                <li>
                  <Link to="/create?engine=minimalist" className="hover:text-neutral-100 transition-colors">
                    Minimalist Studio
                  </Link>
                </li>
              </ul>
            </div>

            {/* Product */}
            <div>
              <h3 className="text-xs font-semibold text-neutral-300 mb-3">
                Product
              </h3>
              <ul className="space-y-2 text-xs text-neutral-400">
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('product')}
                    className="text-xs font-normal text-neutral-400 hover:text-neutral-100 transition-colors cursor-pointer"
                  >
                    Layout Engine
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('capabilities')}
                    className="text-xs font-normal text-neutral-400 hover:text-neutral-100 transition-colors cursor-pointer"
                  >
                    Design Systems
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('templates')}
                    className="text-xs font-normal text-neutral-400 hover:text-neutral-100 transition-colors cursor-pointer"
                  >
                    Instant Templates
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('workflow')}
                    className="text-xs font-normal text-neutral-400 hover:text-neutral-100 transition-colors cursor-pointer"
                  >
                    How It Works
                  </button>
                </li>
              </ul>
            </div>

            {/* Access */}
            <div>
              <h3 className="text-xs font-semibold text-neutral-300 mb-3">
                Library &amp; Access
              </h3>
              <ul className="space-y-2 text-xs text-neutral-400">
                <li>
                  <Link to="/my-presentations" className="hover:text-neutral-100 transition-colors">
                    My Presentations
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="text-xs font-normal text-neutral-400 hover:text-neutral-100 transition-colors cursor-pointer"
                  >
                    Google Cloud Sync
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => scrollToSection('faq')}
                    className="text-xs font-normal text-neutral-400 hover:text-neutral-100 transition-colors cursor-pointer"
                  >
                    FAQ
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-500">
            <span>&copy; {new Date().getFullYear()} SlideOS.</span>
            <span>16:9 Widescreen · OpenXML PPTX · Guest Mode Ready</span>
          </div>
        </div>
      </footer>
    </>
  );
}
