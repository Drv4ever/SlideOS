import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../ui/dialog";
import { Progress } from "../ui/progress";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { ScrollArea } from "../ui/scroll-area";
import { Separator } from "../ui/separator";
import {
  Stethoscope,
  CheckCircle2,
  AlertTriangle,
  Briefcase,
  TrendingUp,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { auditDeckPresentation } from "../../services/agentService";
import { toast } from "sonner";

export default function PitchDoctorModal({
  open,
  onOpenChange,
  slides,
  theme,
  presentationTitle,
  onApplyActions,
}) {
  const [loading, setLoading] = useState(false);
  const [auditData, setAuditData] = useState(null);
  const [appliedFixes, setAppliedFixes] = useState({});
  const [includeAiFixes, setIncludeAiFixes] = useState(false);

  const runAudit = async (withAi = includeAiFixes) => {
    setLoading(true);
    try {
      const result = await auditDeckPresentation({
        deck: {
          title: presentationTitle,
          slides,
          theme,
        },
        includeAiFixes: withAi,
      });
      setAuditData(result);
    } catch (err) {
      toast.error(err.message || "Failed to audit deck");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      runAudit(includeAiFixes);
    }
  }, [open]);

  const handleApplyFix = (fix) => {
    if (!fix.actions || appliedFixes[fix.id]) return;
    onApplyActions(fix.actions);
    setAppliedFixes((prev) => ({ ...prev, [fix.id]: true }));
    toast.success(`Applied fix: "${fix.title}"`);
  };

  const score = auditData?.score ?? 75;
  const scoreColor =
    score >= 80 ? "text-emerald-500" : score >= 65 ? "text-amber-500" : "text-rose-500";
  const badgeColor =
    score >= 80
      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
      : score >= 65
        ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
        : "bg-rose-500/10 text-rose-400 border-rose-500/30";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[88vh] flex flex-col gap-0 bg-zinc-950 text-zinc-100 border-zinc-800 p-0 overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 pr-12 border-b border-zinc-800 bg-zinc-900/50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-white shadow-md shadow-emerald-500/20">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-semibold text-white flex items-center gap-2">
                Pitch Doctor & Deck Auditor
                <Badge variant="outline" className={badgeColor}>
                  {score >= 80 ? "Presentation Ready" : "Needs Polish"}
                </Badge>
                {auditData?.aiPowered && (
                  <Badge variant="outline" className="bg-orange-500/10 text-orange-300 border-orange-500/30">
                    AI-Powered
                  </Badge>
                )}
              </DialogTitle>
              <DialogDescription className="text-xs text-zinc-400">
                Autonomous heuristic & persona evaluation of pacing, density, and design
              </DialogDescription>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              variant={includeAiFixes ? "default" : "outline"}
              size="sm"
              disabled={loading}
              onClick={() => {
                const next = !includeAiFixes;
                setIncludeAiFixes(next);
                runAudit(next);
              }}
              className={`text-xs gap-1.5 ${
                includeAiFixes
                  ? "bg-orange-600 hover:bg-orange-500 text-white"
                  : "border-zinc-700 text-zinc-300 hover:bg-zinc-800"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Deep AI Audit
            </Button>

            <Button
              variant="ghost"
              size="sm"
              disabled={loading}
              onClick={() => runAudit(includeAiFixes)}
              className="text-zinc-400 hover:text-white hover:bg-zinc-800 text-xs gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Re-Audit
            </Button>
          </div>
        </div>

        {/* Content Body */}
        <ScrollArea className="flex-1 min-h-0 overflow-y-auto p-6">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-zinc-400">
              <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
              <p className="text-sm font-medium">Auditing narrative flow & slide metrics...</p>
            </div>
          ) : auditData ? (
            <div className="space-y-6">
              {/* Scorecard Overview */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-zinc-900/60 border border-zinc-800">
                <div className="flex flex-col items-center justify-center text-center p-2 border-r border-zinc-800/80">
                  <span className={`text-4xl font-extrabold tracking-tight ${scoreColor}`}>
                    {auditData.score}
                  </span>
                  <span className="text-[11px] text-zinc-400 font-medium mt-1">Overall Health</span>
                </div>

                <div className="col-span-3 space-y-2.5 justify-center flex flex-col pl-2">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-zinc-300">Visual Diversity</span>
                      <span className="font-semibold text-zinc-200">{auditData.visualScore}%</span>
                    </div>
                    <Progress value={auditData.visualScore} className="h-1.5 bg-zinc-800" />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-zinc-300">Text Density & Scannability</span>
                      <span className="font-semibold text-zinc-200">{auditData.densityScore}%</span>
                    </div>
                    <Progress value={auditData.densityScore} className="h-1.5 bg-zinc-800" />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-zinc-300">Narrative Pacing</span>
                      <span className="font-semibold text-zinc-200">{auditData.pacingScore}%</span>
                    </div>
                    <Progress value={auditData.pacingScore} className="h-1.5 bg-zinc-800" />
                  </div>
                </div>
              </div>

              {/* Feedback Points */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Diagnostic Findings
                </h4>
                <div className="space-y-2">
                  {auditData.feedback.map((item, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-2.5 text-xs text-zinc-300 bg-zinc-900/40 border border-zinc-800/80 p-2.5 rounded-lg"
                    >
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Persona Reviews */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Persona Feedback
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Card className="bg-zinc-900/50 border-zinc-800 text-zinc-200">
                    <CardHeader className="p-3 pb-2 flex flex-row items-center gap-2">
                      <Briefcase className="w-4 h-4 text-emerald-400" />
                      <CardTitle className="text-xs font-medium text-white">
                        VC Investor Lens
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="p-3 pt-0 text-[11px] text-zinc-400 leading-relaxed">
                      {auditData.personas.investor}
                    </CardContent>
                  </Card>

                  <Card className="bg-zinc-900/50 border-zinc-800 text-zinc-200">
                    <CardHeader className="p-3 pb-2 flex flex-row items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-cyan-400" />
                      <CardTitle className="text-xs font-medium text-white">
                        Executive / C-Suite Lens
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="p-3 pt-0 text-[11px] text-zinc-400 leading-relaxed">
                      {auditData.personas.executive}
                    </CardContent>
                  </Card>
                </div>
              </div>

              {/* 1-Click Fixes */}
              {auditData.recommendedFixes && auditData.recommendedFixes.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-zinc-800">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-orange-400" />
                    Recommended 1-Click Agent Fixes
                  </h4>
                  <div className="space-y-2.5">
                    {auditData.recommendedFixes.map((fix) => {
                      const isApplied = appliedFixes[fix.id];
                      return (
                        <div
                          key={fix.id}
                          className="flex items-center justify-between p-3 rounded-xl bg-zinc-900 border border-zinc-800 gap-3"
                        >
                          <div>
                            <div className="text-xs font-medium text-white">{fix.title}</div>
                            <div className="text-[11px] text-zinc-400 mt-0.5">
                              {fix.description}
                            </div>
                          </div>
                          <Button
                            size="sm"
                            disabled={isApplied}
                            onClick={() => handleApplyFix(fix)}
                            className={`shrink-0 text-xs h-7 px-3 rounded-lg font-medium transition-all ${
                              isApplied
                                ? "bg-emerald-950 text-emerald-400 border border-emerald-800 cursor-default"
                                : "bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white shadow-sm"
                            }`}
                          >
                            {isApplied ? (
                              <span className="flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Applied
                              </span>
                            ) : (
                              "Auto-Fix"
                            )}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
