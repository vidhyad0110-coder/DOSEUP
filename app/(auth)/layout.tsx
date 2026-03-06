import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Sign In — DOSEUP',
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex" style={{background:'hsl(210 40% 97%)'}}>
      {/* ── Left hero panel ── */}
      <div className="hidden lg:flex lg:w-[52%] hero-panel flex-col items-center justify-center p-16 relative overflow-hidden">
        {/* Hex grid overlay */}
        <div className="hex-grid" />
        {/* DNA pattern */}
        <div className="absolute inset-0 bg-dna opacity-60" />
        {/* Soft orbs */}
        <div className="aurora-orb" style={{width:'500px',height:'500px',background:'radial-gradient(circle,rgba(14,165,233,0.20) 0%,transparent 70%)',top:'-15%',left:'-10%'}} />
        <div className="aurora-orb" style={{width:'400px',height:'400px',background:'radial-gradient(circle,rgba(16,185,129,0.18) 0%,transparent 70%)',bottom:'-10%',right:'-8%'}} />
        {/* Content */}
        <div className="relative z-10 max-w-md text-center">
          {/* Logo icon */}
          <div className="inline-flex items-center justify-center w-28 h-28 rounded-3xl mb-8 shadow-2xl animate-float"
               style={{background:'linear-gradient(135deg,#0ea5e9,#059669)',boxShadow:'0 20px 60px rgba(14,165,233,0.35)'}}>
            <span className="text-6xl select-none">💊</span>
          </div>
          <h1 className="text-5xl font-black tracking-tight mb-3" style={{background:'linear-gradient(135deg,#0284c7,#059669)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>DOSEUP</h1>
          <p className="text-lg font-bold mb-8 tracking-widest uppercase" style={{color:'#0369a1'}}>Because Every Dose Matters</p>
          {/* Feature chips */}
          <div className="flex flex-wrap gap-3 justify-center">
            {[{icon:'🤖',label:'AI Assistant'},{icon:'📸',label:'Camera Verify'},{icon:'🚨',label:'Smart Alerts'},{icon:'👥',label:'Care Circle'}].map(f => (
              <span key={f.label} className="flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold shadow-sm"
                    style={{background:'rgba(255,255,255,0.75)',border:'1px solid rgba(14,165,233,0.25)',color:'#0369a1',backdropFilter:'blur(8px)'}}>
                <span>{f.icon}</span>{f.label}
              </span>
            ))}
          </div>

        </div>
      </div>

      {/* ── Right auth form ── */}
      <div className="flex-1 flex items-center justify-center p-6 relative overflow-hidden">
        <div className="aurora-orb aurora-orb-1 lg:hidden" />
        <div className="aurora-orb aurora-orb-3 lg:hidden" />
        <div className="absolute inset-0 bg-pills opacity-70" />
        <div className="relative z-10 w-full max-w-md">
          {children}
        </div>
      </div>
    </div>
  );
}
