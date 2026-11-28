import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronDown } from 'lucide-react';

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Prompt, paste notes, or pick a template',
    description:
      'Enter a topic or notes and tune slide count, tone, and density — or open one of 7 instant templates immediately.',
    ctaLabel: 'Open Generator',
    route: '/create',
  },
  {
    num: '02',
    title: 'Refine in Outline or Visual Canvas',
    description:
      'Adjust headings and bullets in Outline view, then drag blocks, switch themes, or add speaker notes in the Visual Canvas.',
    ctaLabel: 'Try Creative Preset',
    route: '/create?engine=creative',
  },
  {
    num: '03',
    title: 'Present, export, or share a link',
    description:
      'Present full-screen in the browser, download an editable .pptx or 16:9 PDF, or share a read-only link.',
    ctaLabel: 'Open Library',
    route: '/my-presentations',
  },
];

const PRODUCT_COMMITMENTS = [
  {
    value: 'Guest-First',
    label: 'No sign-up wall',
    detail: 'Create, edit, export, and autosave locally without an account.',
  },
  {
    value: '12 + 7',
    label: 'Themes & templates',
    detail: 'Curated typography systems paired with 7 instant starter decks.',
  },
  {
    value: '1 : 1',
    label: 'Web-to-PPTX parity',
    detail: 'One layout engine drives web previews, Present mode, and pptxgenjs.',
  },
  {
    value: 'Optional',
    label: 'Google cloud sync',
    detail: 'Sign in whenever you want to sync guest decks across devices.',
  },
];

const FAQS = [
  {
    q: 'Do I need an account to generate or export a deck?',
    a: 'No. SlideOS works immediately in Guest Mode — decks autosave locally and export to .pptx or PDF without signing in. Google sign-in is optional for cloud sync.',
  },
  {
    q: 'Are exported PowerPoint (.pptx) files editable?',
    a: 'Yes. SlideOS exports native OpenXML text boxes, headings, and shapes via pptxgenjs so every slide remains editable in PowerPoint, Keynote, or Google Slides.',
  },
  {
    q: 'How does 16:9 PDF export work?',
    a: 'Print sheets are sized to exact 13.333in × 7.5in landscape pages with zero margins so browser Print → Save as PDF outputs one full-bleed slide per page.',
  },
  {
    q: 'Can I share a read-only link without giving edit access?',
    a: 'Yes. Publish a public viewer link (/share/:id) directly from the editor so anyone can read your deck without logging in.',
  },
];

export default function WorkflowAndCredibilitySection() {
  const navigate = useNavigate();
  const [openFaq, setOpenFaq] = useState(0);

  return (
    <>
      {/* ===================================================================
          Workflow (Open Editorial 3-Column Steps — No Heavy Card Boxes)
         =================================================================== */}
      <section
        id="workflow"
        className="border-t border-border bg-background py-20 sm:py-28 px-5 sm:px-6"
      >
        <div className="max-w-6xl mx-auto">
          <div className="max-w-xl mb-14">
            <h2
              className="text-4xl sm:text-5xl font-normal tracking-[-0.02em] text-foreground leading-[1.05]"
              style={{ fontFamily: "'Instrument Serif', Georgia, serif" }}
            >
              Three steps from notes{' '}
              <em className="italic text-orange-500 font-normal">to delivery.</em>
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-10">
            {WORKFLOW_STEPS.map((step) => (
              <div
                key={step.num}
                className="border-t border-orange-500/70 pt-6 flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="font-mono text-xs text-orange-400 mb-3">
                    {step.num}
                  </div>
                  <h3 className="text-lg font-semibold text-foreground leading-snug">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm text-neutral-400 leading-relaxed">
                    {step.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => navigate(step.route)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-200 hover:text-orange-400 transition-colors cursor-pointer w-fit"
                >
                  <span>{step.ctaLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* Product Guarantees Strip */}
          <div className="mt-16 pt-12 border-t border-border grid grid-cols-2 lg:grid-cols-4 gap-8">
            {PRODUCT_COMMITMENTS.map((item) => (
              <div key={item.label} className="space-y-1">
                <div
                  className="text-3xl font-normal tracking-tight text-foreground"
                  style={{ fontFamily: "'Instrument Serif', Georgia, serif" }}
                >
                  {item.value}
                </div>
                <div className="text-xs font-medium text-orange-400">
                  {item.label}
                </div>
                <p className="text-xs text-neutral-400 leading-relaxed pt-0.5">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===================================================================
          Concise FAQ
         =================================================================== */}
      <section
        id="faq"
        className="border-t border-border bg-[#151515] py-20 sm:py-24 px-5 sm:px-6"
      >
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14">
          <div className="lg:col-span-4">
            <h2
              className="text-3xl sm:text-4xl font-normal tracking-[-0.02em] text-foreground leading-[1.08]"
              style={{ fontFamily: "'Instrument Serif', Georgia, serif" }}
            >
              Practical{' '}
              <em className="italic text-orange-500 font-normal">questions.</em>
            </h2>
            <p className="mt-3 text-sm text-neutral-400 leading-relaxed">
              Local storage, PowerPoint editability, PDF formatting, and sharing.
            </p>
          </div>

          <div className="lg:col-span-8 divide-y divide-border border-y border-border">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              const panelId = `faq-panel-${idx}`;
              return (
                <div key={faq.q} className="py-4">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left py-1 cursor-pointer group"
                  >
                    <span className="text-sm sm:text-[15px] font-medium text-neutral-100 group-hover:text-orange-400 transition-colors">
                      {faq.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-neutral-400 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-orange-400' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div
                      id={panelId}
                      className="pt-2.5 pb-1 pr-6 text-sm text-neutral-400 leading-relaxed"
                    >
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
