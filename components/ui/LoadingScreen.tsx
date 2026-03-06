import { Shield, Activity } from 'lucide-react';

export function LoadingScreen() {
  return (
    <div className="min-h-screen bg-background bg-mesh flex flex-col items-center justify-center gap-6">
      <div className="relative">
        <div className="w-24 h-24 rounded-3xl bg-guardian-500/20 border border-guardian-500/30 flex items-center justify-center animate-glow">
          <Shield className="w-12 h-12 text-guardian-400" />
        </div>
        <div className="absolute -bottom-2 -right-2 w-8 h-8 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center">
          <Activity className="w-4 h-4 text-emerald-400 animate-spin" />
        </div>
      </div>
      <div className="text-center">
        <h2 className="text-2xl font-bold gradient-text">DOSEUP</h2>
        <p className="text-muted-foreground mt-1 text-sm">Loading your care dashboard…</p>
      </div>
      <div className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="w-2 h-2 rounded-full bg-guardian-500 animate-bounce"
            style={{ animationDelay: `${i * 0.15}s` }}
          />
        ))}
      </div>
    </div>
  );
}
