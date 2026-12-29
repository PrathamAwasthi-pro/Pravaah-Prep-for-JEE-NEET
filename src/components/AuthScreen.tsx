import { useState } from 'react';
import { ArrowRight, BarChart3, CalendarCheck2, MessageSquareText, Moon, Sun } from 'lucide-react';

interface AuthScreenProps {
  onSignIn: () => Promise<void>;
  error: string | null;
  loading: boolean;
  isDark?: boolean;
  onToggleTheme?: () => void;
}

export function AuthScreen({ onSignIn, error, loading, isDark = false, onToggleTheme }: AuthScreenProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <header className="w-full border-b border-[#E2E8F0] bg-white">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0">
            Pravaah Prep
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]">
            <a href="#modules" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Modules
            </a>
            <a href="#tracks" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              JEE, NEET & UPSC
            </a>
          </nav>
          <div className="flex items-center gap-2 shrink-0">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="inline-flex items-center justify-center w-8 h-8 text-[#475569] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg transition-colors"
              >
                {isDark ? <Sun className="w-3.5 h-3.5 text-[#FBBF24]" /> : <Moon className="w-3.5 h-3.5" />}
              </button>
            )}
            <button
              type="button"
              onClick={onSignIn}
              disabled={loading}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-12 lg:py-16 flex flex-col gap-12">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-xs font-medium text-[#475569]">
              JEE Main & Advanced <span aria-hidden="true" className="mx-1.5 text-[#CBD5E1]">·</span> NEET UG <span aria-hidden="true" className="mx-1.5 text-[#CBD5E1]">·</span> UPSC CSE
            </p>
            <h1 className="font-display text-[clamp(2.25rem,4vw,3.35rem)] font-bold leading-[1.08] tracking-tight text-[#0F172A]">
              Study with precision, fix weak topics faster
            </h1>
            <p className="text-base text-[#475569] leading-relaxed max-w-xl">
              Combine an interactive AI quiz tutor, a personalized daily study planner, and live performance analytics across JEE, NEET, and UPSC Civil Services (Prelims, CSAT & Mains).
            </p>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-4">
              <button
                type="button"
                onClick={onSignIn}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] whitespace-nowrap shrink-0"
              >
                {loading ? 'Connecting Google...' : 'Continue with Google'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-[#64748B]">
                Progress syncs securely to your personal workspace
              </span>
            </div>

            {error && (
              <div className="p-3.5 text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg max-w-xl">
                {error}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 min-h-[320px] lg:min-h-[420px] rounded-xl overflow-hidden border border-[#E2E8F0] bg-[#E2E8F0] relative">
            {!imgFailed ? (
              <img
                src="/src/assets/images/welcome_study_sanctuary_1798259149670.jpg"
                alt="Minimalist sunlit study desk with physics notebook and molecular model"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#E2E8F0] to-[#CBD5E1] text-[#334155] p-8 text-center">
                <p className="font-display text-lg font-semibold">Focused JEE, NEET & UPSC Preparation</p>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-6">
              <p className="text-sm font-medium text-white">
                Daily study hours, live quiz accuracy, and chapter-level weak-topic diagnostics in one calm workspace.
              </p>
            </div>
          </div>
        </section>

        <section
          id="modules"
          className="grid grid-cols-1 md:grid-cols-3 border-t border-b border-[#E2E8F0] divide-y md:divide-y-0 md:divide-x divide-[#E2E8F0] bg-white"
        >
          <div className="p-6 space-y-2">
            <MessageSquareText className="w-5 h-5 text-[#1D4ED8]" />
            <h2 className="text-base font-semibold text-[#0F172A]">Quiz Chatbot & MCQ Drills</h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Generate syllabus-aligned MCQs at any difficulty and ask step-by-step conceptual doubts with instant grading.
            </p>
          </div>
          <div className="p-6 space-y-2">
            <CalendarCheck2 className="w-5 h-5 text-[#1D4ED8]" />
            <h2 className="text-base font-semibold text-[#0F172A]">Personalized Study Planner</h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Build a weekly schedule or let the planner allocate extra revision time directly to your weakest chapters.
            </p>
          </div>
          <div id="tracks" className="p-6 space-y-2">
            <BarChart3 className="w-5 h-5 text-[#1D4ED8]" />
            <h2 className="text-base font-semibold text-[#0F172A]">Weak-Topic Analytics</h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Monitor daily study hours against your target, track accuracy trends, and pinpoint topics below 60% mastery.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E2E8F0] py-5 px-6 text-center text-xs text-[#64748B]">
        Pravaah Prep — Built for JEE, NEET, and UPSC aspirants
      </footer>
    </div>
  );
}
