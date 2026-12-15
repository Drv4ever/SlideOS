import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Loader2, 
  SlidersHorizontal, 
  Palette, 
  ArrowUp, 
  Check, 
  Paperclip, 
  Image, 
  Mic, 
  Grid, 
  Layers, 
  ChevronRight, 
  ChevronLeft,
  LayoutTemplate,
  Eye,
  FileText,
  X,
  Cpu,
  ImagePlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { Label } from './ui/label';
import { Card } from './ui/card';
import { savePresentation } from '../services/presentationService';
import { themes } from '../utils/themes';
import { DECK_TEMPLATES, templateToDeck } from '../utils/deckTemplates';
import { ThemePreviewDialog } from './ThemePreviewDialog';
import { extractPdfPayload } from '../utils/pdfProcessor';
import {
  MAX_CHAT_IMAGES,
  extractImagesFromClipboard,
  extractFilesFromDrop,
  processImageFiles,
} from '../utils/imageAttachment';
import { analyzePdfAttachment } from '../services/pdfService';
import CustomModelDialog from './agent/CustomModelDialog';
import {
  formatActiveEngineLabel,
  generatePresentationWithActiveEngine,
} from '../services/providerService';

export function PresentationGenerator({ onThemeChange }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [prompt, setPrompt] = useState('');
  const [slides, setSlides] = useState('5');
  const [textAmount, setTextAmount] = useState('detailed');
  const [tone, setTone] = useState('auto');
  const [audience, setAudience] = useState('auto');
  const [scenario, setScenario] = useState('auto');
  const [selectedTheme, setSelectedTheme] = useState('cornflower');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStatus, setGenerationStatus] = useState('');
  const [attachedPdf, setAttachedPdf] = useState(null);
  const [isParsingPdf, setIsParsingPdf] = useState(false);
  const [isDraggingPdf, setIsDraggingPdf] = useState(false);
  const [attachedImages, setAttachedImages] = useState([]);
  const [isProcessingImages, setIsProcessingImages] = useState(false);
  const imageInputRef = useRef(null);
  const [previewThemeModal, setPreviewThemeModal] = useState({ isOpen: false, themeId: 'cornflower' });
  const [engineDialogOpen, setEngineDialogOpen] = useState(false);
  const [activeEngine, setActiveEngine] = useState(() => formatActiveEngineLabel());

  useEffect(() => {
    const onModelChanged = () => setActiveEngine(formatActiveEngineLabel());
    window.addEventListener("slideos-model-config-changed", onModelChanged);
    return () => window.removeEventListener("slideos-model-config-changed", onModelChanged);
  }, []);

  
  // Controls which dashboard layout is displayed:
  // 'generate' (home prompt overview), 'theme' (theme selector stack), 'layout' (options grid)
  const [activeMode, setActiveMode] = useState('generate');
  
  // Theme Selector Stack settings
  const [stackIndex, setStackIndex] = useState(2); // Start with cornflower (index 2)
  const [themeSelectorView, setThemeSelectorView] = useState('stack'); // 'stack' or 'grid'

  const promptInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";
  const currentTheme = themes.find(t => t.id === selectedTheme);

  // Auto-focus prompt input
  useEffect(() => {
    if (promptInputRef.current) {
      promptInputRef.current.focus();
    }
  }, []);

  // Prevent browser default PDF navigation if a file is dropped slightly outside the command bar
  useEffect(() => {
    const preventWindowDrop = (e) => {
      e.preventDefault();
    };
    window.addEventListener('dragover', preventWindowDrop);
    window.addEventListener('drop', preventWindowDrop);
    return () => {
      window.removeEventListener('dragover', preventWindowDrop);
      window.removeEventListener('drop', preventWindowDrop);
    };
  }, []);

  // Carry over an idea typed on the landing page before login so first-time
  // users don't lose what they started writing.
  useEffect(() => {
    const pendingPrompt = sessionStorage.getItem("slideos_pending_prompt");
    if (pendingPrompt) {
      sessionStorage.removeItem("slideos_pending_prompt");
      setPrompt(pendingPrompt);
    }
  }, []);

  // Header "Engines" links navigate to /?engine=... — apply the matching
  // preset when the generator mounts, then clear the param so reloads don't
  // re-apply it.
  useEffect(() => {
    const engine = searchParams.get("engine");
    if (!engine) return;
    setSearchParams({}, { replace: true });
    if (engine === "creative") {
      setSelectedTheme("orbit");
      handleThemeChange("orbit");
      setTextAmount("minimal");
      setTone("enthusiastic");
      setSlides("8");
    } else if (engine === "outline") {
      setSelectedTheme("cornflower");
      handleThemeChange("cornflower");
      setTextAmount("detailed");
      setScenario("presentation");
      setSlides("5");
    } else if (engine === "minimalist") {
      setSelectedTheme("noir");
      handleThemeChange("noir");
      setTextAmount("minimal");
      setTone("professional");
      setSlides("10");
    }
    setActiveMode("generate");
    if (promptInputRef.current) {
      promptInputRef.current.focus();
    }
  }, [searchParams]);

  // Listen for reset triggers from sidebar
  useEffect(() => {
    const handleReset = () => {
      setPrompt('');
      setActiveMode('generate');
      setSlides('5');
      setTextAmount('detailed');
      setTone('auto');
      setAudience('auto');
      setScenario('auto');
      setSelectedTheme('cornflower');
      setAttachedPdf(null);
      setAttachedImages([]);
      setGenerationStatus('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      if (imageInputRef.current) {
        imageInputRef.current.value = '';
      }
    };
    window.addEventListener('reset-generator-state', handleReset);
    return () => window.removeEventListener('reset-generator-state', handleReset);
  }, []);

  // Listen for preset engine styles selected from the sidebar
  useEffect(() => {
    const handlePresetEngine = (e) => {
      const engineType = e.detail;
      if (engineType === 'cinematic') {
        setSelectedTheme('orbit');
        handleThemeChange('orbit');
        setTextAmount('minimal');
        setTone('enthusiastic');
        setSlides('8');
      } else if (engineType === 'poster') {
        setSelectedTheme('cosmos');
        handleThemeChange('cosmos');
        setTextAmount('concise');
        setScenario('pitch');
        setSlides('5');
      } else if (engineType === 'realism') {
        setSelectedTheme('noir');
        handleThemeChange('noir');
        setTextAmount('minimal');
        setTone('professional');
        setSlides('10');
      }
      // Focus prompt and go to generate view
      setActiveMode('generate');
      if (promptInputRef.current) {
        promptInputRef.current.focus();
      }
    };
    window.addEventListener('select-preset-engine', handlePresetEngine);
    return () => window.removeEventListener('select-preset-engine', handlePresetEngine);
  }, []);

  const handleThemeChange = (themeId) => {
    setSelectedTheme(themeId);
    const theme = themes.find(t => t.id === themeId);
    if (theme && onThemeChange) {
      onThemeChange({
        name: theme.name,
        colors: theme.colors,
        fontFamily: theme.fontFamily,
        headingWeight: theme.headingWeight,
      });
    }
  };

  const cycleThemeStack = (direction = 1) => {
    let nextIndex = stackIndex + direction;
    if (nextIndex >= themes.length) nextIndex = 0;
    if (nextIndex < 0) nextIndex = themes.length - 1;
    setStackIndex(nextIndex);
    handleThemeChange(themes[nextIndex].id);
  };

  const handlePdfSelect = async (file) => {
    if (!file || isParsingPdf) return;
    setIsParsingPdf(true);
    try {
      const extracted = await extractPdfPayload(file);
      setAttachedPdf({
        fileName: extracted.fileName,
        totalPages: extracted.totalPages,
        processedPages: extracted.processedPages,
        truncated: extracted.truncated,
        scannedCount: extracted.scannedPages.length,
        figureCount: extracted.figures.length,
        extracted,
      });
      toast.success(
        `Attached "${extracted.fileName}" (${extracted.processedPages} pages${
          extracted.figures.length ? `, ${extracted.figures.length} visual(s)` : ''
        })`
      );
    } catch (err) {
      console.error('PDF parse error:', err);
      toast.error(err?.message || 'Failed to read PDF file.');
    } finally {
      setIsParsingPdf(false);
    }
  };

  const clearAttachedPdf = () => {
    setAttachedPdf(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleImagesSelect = async (files) => {
    if (!files || files.length === 0 || isProcessingImages) return;
    setIsProcessingImages(true);
    try {
      const { added = [], skippedReasons = [] } = await processImageFiles(
        files,
        attachedImages.length
      );
      if (added.length > 0) {
        setAttachedImages((prev) => [...prev, ...added].slice(0, MAX_CHAT_IMAGES));
        toast.success(`Attached ${added.length} image${added.length === 1 ? '' : 's'}`);
      }
      skippedReasons.forEach((msg) => toast.error(msg));
    } finally {
      setIsProcessingImages(false);
    }
  };

  const removeAttachedImage = (id) => {
    setAttachedImages((prev) => prev.filter((img) => img.id !== id));
  };

  const handleGenerate = async () => {
    if (
      (!prompt.trim() && !attachedPdf && attachedImages.length === 0) ||
      isGenerating ||
      isParsingPdf ||
      isProcessingImages
    ) {
      return;
    }

    const token = localStorage.getItem("token");

    setIsGenerating(true);

    try {
      let pdfContext = null;
      if (attachedPdf?.extracted) {
        setGenerationStatus(
          attachedPdf.scannedCount > 0 || attachedPdf.figureCount > 0
            ? 'Running OCR & analyzing PDF visuals...'
            : 'Preparing PDF content...'
        );
        const analyzed = await analyzePdfAttachment(attachedPdf.extracted);
        pdfContext = {
          fileName: analyzed.fileName,
          totalPages: analyzed.totalPages,
          pages: analyzed.pages,
          // Keep payload lean: the agent uses Vision mimicPrompts to recreate
          // PDF visuals matching the client theme and falls back to stock photos.
          figures: analyzed.figures.map((fig) => ({
            figureId: fig.figureId,
            pageNumber: fig.pageNumber,
            kind: fig.kind,
            caption: fig.caption,
            extractedData: fig.extractedData,
            mimicPrompt: fig.mimicPrompt,
            shouldInclude: fig.shouldInclude,
          })),
        };
      }

      setGenerationStatus(
        attachedPdf
          ? 'Synthesizing slides & mimicking visuals...'
          : attachedImages.length > 0
            ? 'Analyzing attached images & building deck...'
            : 'Generating presentation...'
      );

      const { ok, status, data } = await generatePresentationWithActiveEngine(
        {
          prompt,
          slides: Number(slides),
          textAmount,
          tone,
          audience,
          scenario,
          theme: currentTheme || selectedTheme,
          ...(pdfContext ? { pdfContext, imageStrategy: 'mimic' } : {}),
          ...(attachedImages.length > 0 ? { images: attachedImages } : {}),
        },
        {
          headers: {
            "Content-Type": "application/json",
            ...(token ? { "Authorization": `Bearer ${token}` } : {}),
          },
        }
      );
      if (!ok) {
        if (status === 401) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
        }
        const errMsg = data?.details
          ? `${data?.message || data?.error || "Failed to generate presentation"} (${data.details})`
          : (data?.message || data?.error || "Failed to generate presentation");
        throw new Error(errMsg);
      }

      if (data?.data?.fallback) {
        toast.warning(
          "AI generation is temporarily unavailable — a starter outline was created instead. You can still edit it or try Redesign."
        );
      }

      const resolvedTitle =
        prompt.trim().slice(0, 60) ||
        data?.data?.title?.slice(0, 60) ||
        attachedPdf?.fileName?.replace(/\.pdf$/i, '').slice(0, 60) ||
        attachedImages[0]?.name?.replace(/\.[^.]+$/, '').slice(0, 60) ||
        "Untitled Presentation";

      let savedPresentationId = null;
      try {
        const generatedPresentation = data.data;
        const saveResponse = await savePresentation({
          title: resolvedTitle,
          prompt:
            prompt.trim() ||
            (attachedPdf
              ? `PDF: ${attachedPdf.fileName || 'Document'}`
              : `Images: ${attachedImages.map((img) => img.name).join(', ')}`),
          content: generatedPresentation,
          theme: selectedTheme,
          slidesCount: Array.isArray(generatedPresentation?.slides)
            ? generatedPresentation.slides.length
            : Number(slides),
        });
        savedPresentationId = saveResponse?.data?._id || null;
        
        // Notify sidebar to refresh its decks list immediately
        window.dispatchEvent(new CustomEvent('refresh-sidebar-decks'));
      } catch (saveError) {
        console.error("Failed to save presentation:", saveError);
      }

      navigate("/preview", {
        state: {
          presentation: data.data,
          presentationId: savedPresentationId,
          title: resolvedTitle,
          theme: currentTheme,
          themeId: selectedTheme,
          textAmount,
        },
      });
    } catch (err) {
      console.error(err);
      if (err?.isNetworkError || err?.isBridgeError) {
        toast.error(err.message);
      } else {
        const isNetworkError =
          err.name === "TypeError" ||
          err.message === "Failed to fetch" ||
          err.message?.includes("fetch");
        const message = isNetworkError
          ? `Unable to reach the SlideOS backend (${API_BASE_URL}). Please verify your connection or server status.`
          : (err.message || "Failed to generate presentation");
        toast.error(message);
      }
    } finally {
      setIsGenerating(false);
      setGenerationStatus('');
    }
  };

  // Instant template use: build the deck from the seeded outline (no LLM round
  // trip), save it, and open the outline editor. Users can then hit Redesign
  // in the preview to let AI polish the template.
  const handleUseTemplate = async (template) => {

    const deck = templateToDeck(template);
    const theme = themes.find((t) => t.id === template.themeId);
    if (theme && onThemeChange) {
      onThemeChange({
        name: theme.name,
        colors: theme.colors,
        fontFamily: theme.fontFamily,
        headingWeight: theme.headingWeight,
      });
    }

    let savedPresentationId = null;
    try {
      const saveResponse = await savePresentation({
        title: template.name,
        prompt: template.description,
        content: deck.content,
        theme: template.themeId,
        slidesCount: deck.slidesCount,
      });
      savedPresentationId = saveResponse?.data?._id || null;
      window.dispatchEvent(new CustomEvent('refresh-sidebar-decks'));
    } catch (saveError) {
      console.error("Failed to save template presentation:", saveError);
    }

    toast.success(`Template "${template.name}" loaded`);
    navigate("/preview", {
      state: {
        presentation: deck.presentation,
        presentationId: savedPresentationId,
        title: template.name,
        theme,
        themeId: template.themeId,
        textAmount: template.textAmount,
      },
    });
  };

  // Helper to slice 3 themes for the interactive stack rendering
  const getVisibleThemeStack = () => {
    const stack = [];
    for (let i = 0; i < 3; i++) {
      const index = (stackIndex + i) % themes.length;
      stack.push({ ...themes[index], stackIndex: i });
    }
    return stack;
  };

  return (
    <div className="relative flex-1 w-full max-w-2xl mx-auto flex flex-col justify-center items-center py-4 select-none gap-7">
      
      {/* Decorative Radial Background */}
      <div 
        className="absolute inset-0 pointer-events-none -z-10 blur-3xl opacity-30 transition-all duration-700"
        style={{
          background: `radial-gradient(circle at center, ${currentTheme?.colors.accent}15 0%, transparent 60%)`
        }}
      />

      {/* 1. Brand Greeting Header */}
      <div className="text-center flex flex-col gap-2">
        <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-foreground font-sans">
          What will you present next?
        </h1>
        <p className="text-sm text-muted-foreground font-medium max-w-md mx-auto leading-relaxed">
          Type a topic outline or select a quick starter pill below to generate your slide blueprint.
        </p>
      </div>

      {/* 2. Spotlight Command Bar */}
      <div className="w-full flex flex-col gap-2 relative z-20">
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          aria-label="Attach PDF document"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handlePdfSelect(file);
          }}
        />
        <input
          ref={imageInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          aria-label="Attach images"
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            if (files.length > 0) handleImagesSelect(files);
            e.target.value = '';
          }}
        />
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingPdf(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) {
              setIsDraggingPdf(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingPdf(false);
            const { pdfs, images } = extractFilesFromDrop(e.dataTransfer);
            if (pdfs[0]) handlePdfSelect(pdfs[0]);
            if (images.length > 0) handleImagesSelect(images);
          }}
          className={`w-full bg-sidebar-accent border rounded-2xl shadow-[0_25px_50px_-12px_rgba(15,23,42,0.12),0_4px_16px_rgba(15,23,42,0.03)] p-2.5 flex flex-col gap-2 transition-all duration-150 ${
            isDraggingPdf ? 'border-orange-500 ring-2 ring-orange-500/30' : 'border-border/90'
          }`}
        >
          {(isParsingPdf || attachedPdf) && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-background/70 border border-border/80">
              {isParsingPdf ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-500" />
                  <span>Reading PDF pages & extracting visuals...</span>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-orange-500/10 text-orange-500 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground truncate max-w-[220px]">
                        {attachedPdf.fileName}
                      </div>
                      <div className="text-[10px] text-muted-foreground font-medium">
                        {attachedPdf.processedPages} page{attachedPdf.processedPages === 1 ? '' : 's'}
                        {attachedPdf.truncated ? ` (of ${attachedPdf.totalPages})` : ''}
                        {attachedPdf.scannedCount > 0 ? ` • ${attachedPdf.scannedCount} OCR` : ''}
                        {attachedPdf.figureCount > 0 ? ` • ${attachedPdf.figureCount} visual${attachedPdf.figureCount === 1 ? '' : 's'}` : ''}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={clearAttachedPdf}
                    aria-label="Remove attached PDF"
                    title="Remove PDF"
                    className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          )}

          {(attachedImages.length > 0 || isProcessingImages) && (
            <div className="flex flex-wrap items-center gap-2 px-1.5 pt-1">
              {attachedImages.map((img) => (
                <div
                  key={img.id}
                  className="group relative flex items-center gap-2 bg-background/80 border border-border/80 rounded-xl p-1.5 pr-7 max-w-[190px]"
                >
                  <img
                    src={img.thumbDataUrl || img.dataUrl}
                    alt={img.name}
                    className="w-9 h-9 rounded-lg object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-foreground truncate">
                      {img.name}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      {img.width}×{img.height}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeAttachedImage(img.id)}
                    aria-label={`Remove image ${img.name}`}
                    title="Remove image"
                    className="absolute right-1.5 top-1.5 p-0.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {isProcessingImages && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground px-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-500" />
                  <span>Processing image...</span>
                </div>
              )}
            </div>
          )}

          <textarea
            ref={promptInputRef}
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleGenerate();
              }
            }}
            onPaste={(e) => {
              const pastedImages = extractImagesFromClipboard(e.clipboardData);
              if (pastedImages.length > 0) {
                e.preventDefault();
                handleImagesSelect(pastedImages);
              }
            }}
            placeholder={
              attachedPdf
                ? `Optional instructions for "${attachedPdf.fileName}" (e.g., focus on key metrics)...`
                : attachedImages.length > 0
                  ? `Optional instructions for your attached image${attachedImages.length === 1 ? '' : 's'} (e.g., use this visual on slide 2)...`
                  : `Message SlideOS, paste/drop an image, or drop a PDF... (Style: ${currentTheme?.name})`
            }
            aria-label="Presentation topic or outline"
            className="w-full bg-transparent border-0 text-foreground placeholder-muted-foreground px-2 py-1.5 resize-none text-base leading-relaxed focus-visible:ring-0 focus-visible:rounded-lg outline-none"
          />

            <div className="flex items-center justify-between border-t border-border pt-2.5 px-1.5">
            {/* Left Options Buttons */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isParsingPdf || isGenerating}
                title="Attach PDF (supports OCR & visual mimicry)"
                className={`p-2 rounded-xl border transition-all cursor-pointer flex items-center gap-1 text-xs font-semibold ${
                  attachedPdf
                    ? 'text-orange-500 bg-orange-500/10 border-orange-500/30'
                    : 'text-muted-foreground hover:text-foreground bg-sidebar-accent hover:bg-sidebar-accent/80 border-border/50'
                }`}
              >
                <Paperclip className="w-3.5 h-3.5" />
                <span>{attachedPdf ? 'PDF Attached' : 'Attach PDF'}</span>
              </button>

              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                disabled={isProcessingImages || isGenerating || attachedImages.length >= MAX_CHAT_IMAGES}
                title={`Attach up to ${MAX_CHAT_IMAGES} images (or paste Ctrl+V / drag & drop)`}
                className={`p-2 rounded-xl border transition-all cursor-pointer flex items-center gap-1 text-xs font-semibold ${
                  attachedImages.length > 0
                    ? 'text-orange-500 bg-orange-500/10 border-orange-500/30'
                    : 'text-muted-foreground hover:text-foreground bg-sidebar-accent hover:bg-sidebar-accent/80 border-border/50'
                }`}
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{attachedImages.length > 0 ? `Images (${attachedImages.length})` : 'Add Image'}</span>
              </button>

              <button 
                type="button"
                onClick={() => setActiveMode(activeMode === 'theme' ? 'generate' : 'theme')}
                title="Select Theme"
                className={`p-2 rounded-xl border transition-all cursor-pointer flex items-center gap-1 text-xs font-semibold ${
                  activeMode === 'theme' 
                    ? 'text-foreground bg-sidebar-accent/80 border-border' 
                    : 'text-muted-foreground hover:text-foreground bg-sidebar-accent hover:bg-sidebar-accent/80 border-border/50'
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
                <span>Style: {currentTheme?.name}</span>
              </button>
              
              <button 
                type="button"
                onClick={() => setActiveMode(activeMode === 'layout' ? 'generate' : 'layout')}
                title="Configure Settings"
                className={`p-2 rounded-xl border transition-all cursor-pointer flex items-center gap-1 text-xs font-semibold ${
                  activeMode === 'layout' 
                    ? 'text-foreground bg-sidebar-accent/80 border-border' 
                    : 'text-muted-foreground hover:text-foreground bg-sidebar-accent hover:bg-sidebar-accent/80 border-border/50'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Layout: {slides} Slides</span>
              </button>

              <button 
                type="button"
                onClick={() => setActiveMode(activeMode === 'templates' ? 'generate' : 'templates')}
                title="Browse Templates"
                className={`p-2 rounded-xl border transition-all cursor-pointer flex items-center gap-1 text-xs font-semibold ${
                  activeMode === 'templates' 
                    ? 'text-foreground bg-sidebar-accent/80 border-border' 
                    : 'text-muted-foreground hover:text-foreground bg-sidebar-accent hover:bg-sidebar-accent/80 border-border/50'
                }`}
              >
                <LayoutTemplate className="w-3.5 h-3.5" />
                <span>Templates</span>
              </button>

              <button
                type="button"
                onClick={() => setEngineDialogOpen(true)}
                title="Configure AI Engine (Antigravity, Codex, Claude, OpenCode, Ollama, Groq)"
                className="p-2 rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground bg-sidebar-accent hover:bg-sidebar-accent/80 border-border/50 max-w-[260px]"
              >
                <Cpu className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                <span className="truncate">
                  AI: {activeEngine.label}
                  {activeEngine.model ? ` · ${activeEngine.model}` : ""}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              {/* Generate Arrow Button */}
              <button
                type="button"
                onClick={handleGenerate}
                disabled={(!prompt.trim() && !attachedPdf && attachedImages.length === 0) || isGenerating || isParsingPdf || isProcessingImages}
                aria-label="Generate presentation"
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer active:scale-90 ${
                  (prompt.trim() || attachedPdf || attachedImages.length > 0) && !isGenerating && !isParsingPdf && !isProcessingImages
                    ? 'bg-orange-500 text-white border-t border-white/35 border-x border-white/15 border-b-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(234,88,12,0.3)] hover:bg-orange-600'
                    : 'bg-muted text-muted-foreground/50 cursor-not-allowed border-0'
                }`}
              >
                {isGenerating ? (
                  <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
                ) : (
                  <ArrowUp className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Live Generation Status */}
        {isGenerating && generationStatus && (
          <span className="text-[10px] md:text-xs text-muted-foreground text-center font-medium">
            {generationStatus}
          </span>
        )}
      </div>

      {/* 3. Collapsible Settings Drawer */}
      <div className="w-full">
        <AnimatePresence mode="wait">
          
          {/* Theme Drawer */}
          {activeMode === 'theme' && (
            <motion.div
              key="theme"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
              className="w-full flex flex-col items-center gap-6"
            >
              <div className="flex items-center justify-between w-full border-b border-border/80 pb-4">
                  <div>
                    <h2 className="text-xl font-bold text-foreground">Select Presentation Theme</h2>
                    <span className="text-xs text-muted-foreground font-medium">Click on a card or cycle to preview themes</span>
                  </div>
                <div className="flex bg-sidebar-accent p-1 rounded-xl gap-1">
                  <button 
                    onClick={() => setThemeSelectorView('stack')}
                    className={`p-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                        themeSelectorView === 'stack' ? 'bg-sidebar-accent text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Stack</span>
                  </button>
                  <button 
                    onClick={() => setThemeSelectorView('grid')}
                    className={`p-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                        themeSelectorView === 'grid' ? 'bg-sidebar-accent text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Grid className="w-3.5 h-3.5" />
                    <span>Grid</span>
                  </button>
                </div>
              </div>

              {themeSelectorView === 'stack' ? (
                /* Stack view with Framer Motion stacked slide cards */
                <div className="relative w-full max-w-md h-72 flex justify-center items-center mt-4">
                  {getVisibleThemeStack().slice().reverse().map((theme) => {
                    const isTop = theme.stackIndex === 0;
                    return (
                      <motion.div
                        key={theme.id}
                        style={{
                          transformOrigin: 'top center',
                        }}
                        animate={{
                          y: theme.stackIndex * 16,
                          scale: 1 - theme.stackIndex * 0.04,
                          zIndex: 30 - theme.stackIndex,
                          opacity: 1 - theme.stackIndex * 0.2,
                        }}
                        transition={{ 
                          type: 'spring', 
                          stiffness: 280, 
                          damping: 22 
                        }}
                        onClick={() => isTop ? cycleThemeStack(1) : handleThemeChange(theme.id)}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (isTop) cycleThemeStack(1); else handleThemeChange(theme.id); } }}
                        role="button"
                        tabIndex={0}
                        aria-label={`Select ${theme.name} theme`}
                        className={`absolute w-full max-w-sm bg-sidebar-accent rounded-2xl border border-border p-5 shadow-lg select-none cursor-pointer hover:border-foreground/30 hover:shadow-xl transition-colors duration-350 focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
                          selectedTheme === theme.id ? 'border-foreground ring-2 ring-foreground/10' : 'border-border/80'
                        }`}
                      >
                        {/* Slide Layout Header Preview */}
                        <div 
                          className="h-28 rounded-xl p-4 flex flex-col justify-between mb-4 relative overflow-hidden"
                          style={{
                            background: `linear-gradient(135deg, ${theme.colors.primary}, ${theme.colors.accent})`
                          }}
                        >
                          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-white/15 to-transparent pointer-events-none" />
                          <div className="text-[10px] font-bold text-white/70 uppercase tracking-widest leading-none">
                            Slide Preview
                          </div>
                          <div>
                            <h4 className="text-white font-semibold text-lg drop-shadow-sm font-sans line-clamp-1">
                              Creating with SlideOS
                            </h4>
                            <p className="text-white/80 text-xs drop-shadow-sm line-clamp-1 mt-0.5">
                              {theme.fontFamily?.heading} / {theme.fontFamily?.body}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="font-bold text-foreground text-base">{theme.name}</h3>
                            <p className="text-muted-foreground text-xs mt-0.5">{theme.fontFamily?.heading} / {theme.fontFamily?.body}</p>
                          </div>
                          
                          <div className="flex items-center gap-2">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setPreviewThemeModal({ isOpen: true, themeId: theme.id });
                              }}
                              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-muted hover:bg-muted/80 text-foreground border border-border/80 flex items-center gap-1 cursor-pointer transition-all"
                              title="Preview theme demo slides"
                            >
                              <Eye className="w-3.5 h-3.5 text-orange-500" />
                              <span>Preview</span>
                            </button>
                            <div className="flex gap-1 bg-sidebar-accent p-1.5 rounded-lg border border-border">
                              <div className="w-4 h-4 rounded-full border border-white" style={{ backgroundColor: theme.colors.primary }} />
                              <div className="w-4 h-4 rounded-full border border-white" style={{ backgroundColor: theme.colors.accent }} />
                              <div className="w-4 h-4 rounded-full border border-border" style={{ backgroundColor: theme.colors.background }} />
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                  
                  {/* Overlay arrow controls */}
                  <div className="absolute -left-12 top-1/2 -translate-y-1/2 flex items-center justify-center">
                    <button 
                      onClick={() => cycleThemeStack(-1)}
                      aria-label="Previous theme"
                      className="w-10 h-10 rounded-full border border-border bg-sidebar-accent hover:bg-sidebar-accent/80 flex items-center justify-center shadow-md text-muted-foreground active:scale-95 transition-all cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="absolute -right-12 top-1/2 -translate-y-1/2 flex items-center justify-center">
                    <button 
                      onClick={() => cycleThemeStack(1)}
                      aria-label="Next theme"
                      className="w-10 h-10 rounded-full border border-border bg-sidebar-accent hover:bg-sidebar-accent/80 flex items-center justify-center shadow-md text-muted-foreground active:scale-95 transition-all cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              ) : (
                /* Grid view of all themes */
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 w-full mt-2">
                  {themes.map((theme) => (
                    <div
                      key={theme.id}
                      onClick={() => handleThemeChange(theme.id)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleThemeChange(theme.id); } }}
                      role="button"
                      tabIndex={0}
                      aria-label={`Select ${theme.name} theme`}
                      className={`bg-sidebar-accent border rounded-2xl p-4 text-left cursor-pointer hover:border-foreground/30 hover:shadow-md transition-all flex flex-col gap-3 relative ${
                        selectedTheme === theme.id ? 'border-foreground ring-2 ring-foreground/10' : 'border-border/80'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="font-bold text-foreground text-sm">{theme.name}</h3>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewThemeModal({ isOpen: true, themeId: theme.id });
                            }}
                            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer transition-all"
                            title="Preview theme demo slides"
                          >
                            <Eye className="w-3.5 h-3.5 text-orange-500" />
                          </button>
                          <div className="w-3.5 h-3.5 rounded-full border border-white" style={{ backgroundColor: theme.colors.primary }} />
                          <div className="w-3.5 h-3.5 rounded-full border border-white" style={{ backgroundColor: theme.colors.accent }} />
                        </div>
                      </div>
                      <p className="text-muted-foreground text-2xs uppercase tracking-wider">{theme.fontFamily?.heading} / {theme.fontFamily?.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* Layout Configuration Drawer */}
          {activeMode === 'layout' && (
            <motion.div
              key="layout"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
              className="w-full flex flex-col items-center gap-6"
            >
              <div className="text-left w-full border-b border-border/80 pb-4">
                <h2 className="text-xl font-bold text-foreground">Configure Layout Parameters</h2>
                <span className="text-xs text-muted-foreground font-medium">Fine-tune slide count, text lengths, and target audience settings</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full text-left bg-sidebar-accent p-6 rounded-2xl border border-border/80 shadow-md">
                
                {/* 1. Slide Count */}
                <div className="md:col-span-2 flex flex-col gap-2.5">
                  <Label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Number of slides</Label>
                  <div className="flex flex-wrap gap-2">
                    {['3', '5', '8', '10', '15'].map((num) => (
                      <button
                        key={num}
                        onClick={() => setSlides(num)}
                        className={`px-5 py-2 rounded-xl text-sm font-semibold border transition-all cursor-pointer ${
                          slides === num 
                            ? 'bg-sidebar-accent/80 border-foreground text-foreground shadow-2xs' 
                            : 'bg-sidebar-accent border-border text-muted-foreground hover:bg-sidebar-accent/80'
                        }`}
                      >
                        {num} slides
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Text density */}
                <div className="md:col-span-2 flex flex-col gap-2.5">
                  <Label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Text density per slide</Label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {['minimal', 'concise', 'detailed', 'extensive'].map((amount) => (
                      <button
                        key={amount}
                        onClick={() => setTextAmount(amount)}
                        className={`px-4 py-3 rounded-xl text-xs font-bold border capitalize transition-all text-center cursor-pointer ${
                          textAmount === amount 
                            ? 'bg-sidebar-accent/80 border-foreground text-foreground shadow-2xs' 
                            : 'bg-sidebar-accent border-border text-muted-foreground hover:bg-sidebar-accent/80'
                        }`}
                      >
                        {amount}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 3. Tone Dropdown */}
                <div className="flex flex-col gap-2">
                  <Label htmlFor="tone-select" className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Tone of writing</Label>
                  <select 
                    id="tone-select"
                    value={tone} 
                    onChange={(e) => setTone(e.target.value)}
                    className="w-full bg-sidebar-accent border border-border/80 rounded-xl px-3 py-2.5 text-sm text-foreground focus:ring-1.5 focus:ring-orange-500/25 focus:border-orange-500 outline-none transition-all cursor-pointer"
                  >
                    <option value="auto">Auto (Context aware)</option>
                    <option value="professional">Professional</option>
                    <option value="casual">Casual</option>
                    <option value="enthusiastic">Enthusiastic</option>
                  </select>
                </div>

                {/* 4. Scenario Dropdown */}
                <div className="flex flex-col gap-2">
                  <Label htmlFor="scenario-select" className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Scenario</Label>
                  <select 
                    id="scenario-select"
                    value={scenario} 
                    onChange={(e) => setScenario(e.target.value)}
                    className="w-full bg-sidebar-accent border border-border/80 rounded-xl px-3 py-2.5 text-sm text-foreground focus:ring-1.5 focus:ring-orange-500/25 focus:border-orange-500 outline-none transition-all cursor-pointer"
                  >
                    <option value="auto">Auto</option>
                    <option value="presentation">Standard Presentation</option>
                    <option value="training">Training Workshop</option>
                    <option value="pitch">Business Pitch Deck</option>
                  </select>
                </div>

                {/* 5. Audience Dropdown */}
                <div className="flex flex-col gap-2">
                  <Label htmlFor="audience-select" className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Target audience</Label>
                  <select 
                    id="audience-select"
                    value={audience} 
                    onChange={(e) => setAudience(e.target.value)}
                    className="w-full bg-sidebar-accent border border-border/80 rounded-xl px-3 py-2.5 text-sm text-foreground focus:ring-1.5 focus:ring-orange-500/25 focus:border-orange-500 outline-none transition-all cursor-pointer"
                  >
                    <option value="auto">Auto (Context aware)</option>
                    <option value="general">General / Public</option>
                    <option value="students">Students</option>
                    <option value="executives">Executives</option>
                    <option value="investors">Investors</option>
                    <option value="technical">Technical / Experts</option>
                  </select>
                </div>
              </div>

              <Button
                variant="destructive"
                onClick={() => setActiveMode('generate')}
                className="mt-2 font-semibold py-2 px-6 rounded-xl shadow-md cursor-pointer transition-all active:scale-[0.98] border-t border-white/20 border-x border-white/10"
              >
                Apply Parameters
              </Button>
            </motion.div>
          )}

          {/* Templates Drawer */}
          {activeMode === 'templates' && (
            <motion.div
              key="templates"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
              className="w-full flex flex-col items-center gap-6"
            >
              <div className="text-left w-full border-b border-border/80 pb-4">
                <h2 className="text-xl font-bold text-foreground">Start from a Template</h2>
                <span className="text-xs text-muted-foreground font-medium">Instant decks you can edit or redesign with AI</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
                {DECK_TEMPLATES.map((tpl) => {
                  const tTheme = themes.find((t) => t.id === tpl.themeId);
                  return (
                    <button
                      key={tpl.id}
                      onClick={() => handleUseTemplate(tpl)}
                      className="bg-sidebar-accent border border-border/80 rounded-2xl p-4 text-left cursor-pointer hover:border-foreground/30 hover:shadow-md transition-all flex flex-col gap-3 group"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-[9px] font-bold px-2 py-1 rounded-lg border border-border text-muted-foreground uppercase tracking-wider">
                            {tpl.category}
                          </span>
                          <span className="text-[9px] font-bold px-2 py-1 rounded-lg border border-border text-muted-foreground">
                            {tpl.slides.length} slides
                          </span>
                        </div>
                        <div className="flex gap-0.5">
                          <div className="w-3.5 h-3.5 rounded-full border border-white" style={{ backgroundColor: tTheme?.colors.primary }} />
                          <div className="w-3.5 h-3.5 rounded-full border border-white" style={{ backgroundColor: tTheme?.colors.accent }} />
                        </div>
                      </div>
                      <div>
                        <h3 className="font-bold text-foreground text-base group-hover:text-orange-500 transition-colors">{tpl.name}</h3>
                        <p className="text-muted-foreground text-xs mt-1 leading-relaxed">{tpl.description}</p>
                      </div>
                      <div className="flex items-center justify-between mt-auto">
                        <span className="text-2xs uppercase tracking-wider text-muted-foreground">{tTheme?.name || tpl.themeId}</span>
                        <span className="text-xs font-bold text-orange-500 flex items-center gap-1">
                          <LayoutTemplate className="w-3.5 h-3.5" />
                          Use template
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* Suggestions View (Only shown when drawers are closed) */}
          {activeMode === 'generate' && (
            <motion.div
              key="generate"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
              className="flex flex-wrap items-center justify-center gap-2 max-w-lg mt-2 mx-auto"
            >
              <span className="text-xs text-muted-foreground font-bold mr-1">Starters:</span>
              {[
                { tag: "#CreativePitch", label: "Creative Pitch", theme: "orbit", slides: "8", text: "minimal", tone: "enthusiastic" },
                { tag: "#SaaSOutline", label: "SaaS Blueprint", theme: "cosmos", slides: "5", text: "concise", tone: "professional" },
                { tag: "#MinimalTalk", label: "Minimalist Slides", theme: "noir", slides: "6", text: "minimal", tone: "casual" },
                { tag: "#CorporateBrief", label: "Corporate Summary", theme: "cornflower", slides: "5", text: "detailed", tone: "professional" }
              ].map((s) => (
                <button
                  key={s.tag}
                  onClick={() => {
                    setSelectedTheme(s.theme);
                    handleThemeChange(s.theme);
                    setSlides(s.slides);
                    setTextAmount(s.text);
                    setTone(s.tone);
                    setPrompt(`Outline for a ${s.label} about `);
                    if (promptInputRef.current) {
                      promptInputRef.current.focus();
                    }
                  }}
                  className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-sidebar-accent hover:bg-sidebar-accent/80 text-muted-foreground border border-border transition-all cursor-pointer shadow-2xs hover:border-foreground/30"
                >
                  {s.tag}
                </button>
              ))}
            </motion.div>
          )}

        </AnimatePresence>
      </div>

      {/* Theme Live Preview Modal */}
      <ThemePreviewDialog
        isOpen={previewThemeModal.isOpen}
        onClose={() => setPreviewThemeModal((p) => ({ ...p, isOpen: false }))}
        initialThemeId={previewThemeModal.themeId}
        onApplyTheme={(th) => {
          handleThemeChange(th.id);
        }}
        showSlideScope={false}
      />

      <CustomModelDialog
        open={engineDialogOpen}
        onOpenChange={setEngineDialogOpen}
        onSaved={() => setActiveEngine(formatActiveEngineLabel())}
      />
    </div>
  );
}
