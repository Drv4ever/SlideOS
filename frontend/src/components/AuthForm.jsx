import { useState } from "react";
import { GoogleLogin } from "@react-oauth/google";
import { Sparkles, CheckCircle2, ArrowRight } from "lucide-react";
import { Button } from "./ui/button";
import { claimGuestDecks } from "../services/presentationService";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";

export function AuthForm({ onAuthSuccess, onDismiss, theme, isModal = false }) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const handleAuthSuccess = async (data) => {
    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));
    
    // Automatically claim any guest decks created locally
    try {
      await claimGuestDecks();
    } catch (e) {
      console.warn("Failed to claim guest decks:", e);
    }

    window.dispatchEvent(new CustomEvent("auth-state-changed", { detail: data.user }));
    window.dispatchEvent(new CustomEvent("refresh-sidebar-decks"));
    if (onAuthSuccess) {
      onAuthSuccess(data.user);
    }
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential: credentialResponse.credential }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || "Google sign-in failed");
      }

      await handleAuthSuccess(data);
    } catch (error) {
      console.error("Google sign-in error:", error);
      setErrorMsg(error.message || "Google sign-in failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleError = () => {
    setErrorMsg("Google sign-in was cancelled or encountered an error.");
  };

  return (
    <div className={`w-full flex justify-center items-center select-none font-jakarta ${isModal ? "" : "py-12 px-4"}`}>
      <div className={`w-full ${isModal ? "bg-transparent" : "max-w-md border border-border bg-card p-6 md:p-8 rounded-2xl shadow-xl relative"}`}>
        {!isModal && (
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-orange-500 to-cyan-400 rounded-t-2xl" />
        )}

        {/* Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-500/10 text-orange-500 text-xs font-semibold mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Optional Cloud Sync</span>
          </div>
          <h2 className="text-2xl font-extrabold text-foreground tracking-tight">
            Sign in with Google
          </h2>
          <p className="text-xs text-muted-foreground mt-2 leading-relaxed max-w-sm mx-auto">
            SlideOS is free to use without an account. Signing in with Google optionally syncs your decks to the cloud across devices.
          </p>
        </div>

        {/* Benefits bullets */}
        <div className="bg-muted/40 border border-border/60 rounded-xl p-3.5 mb-6 space-y-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>Instant deck backup to your Google account</span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>No passwords to remember — 1-click Google sign in</span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>All guest decks you already made will be saved automatically</span>
          </div>
        </div>

        {/* Google OAuth Login Button */}
        <div className="flex flex-col items-center justify-center gap-3">
          {loading ? (
            <div className="flex items-center justify-center p-3 text-sm text-muted-foreground">
              <div className="w-5 h-5 rounded-full border-2 border-orange-500 border-t-transparent animate-spin mr-2" />
              Signing in...
            </div>
          ) : (
            <div className="flex justify-center w-full">
              <GoogleLogin
                onSuccess={handleGoogleSuccess}
                onError={handleGoogleError}
                shape="pill"
                size="large"
                theme="outline"
                text="signin_with"
                width="280"
              />
            </div>
          )}

          {errorMsg && (
            <p className="text-xs text-red-500 font-medium text-center mt-2">
              {errorMsg}
            </p>
          )}

          {/* Continue as guest action */}
          {onDismiss && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onDismiss}
              className="text-xs text-muted-foreground hover:text-foreground mt-2"
            >
              Continue as Guest without signing in
              <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export default AuthForm;
