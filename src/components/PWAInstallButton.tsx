import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../lib/usePWAInstall';

export function PWAInstallButton() {
  const { canInstall, isInstalled, showIOSGuide, setShowIOSGuide, triggerInstall } = usePWAInstall();

  if (isInstalled || !canInstall) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => void triggerInstall()}
        className="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        Install app
      </button>

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-sm font-semibold text-[#0F172A]">Install Pravaah Prep</h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="text-[#64748B] hover:text-[#0F172A] p-0.5"
                aria-label="Close install instructions"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="text-xs text-[#475569] space-y-2 list-decimal list-inside">
              <li>
                Tap the <Share className="w-3.5 h-3.5 inline mx-0.5 text-[#1D4ED8]" /> Share button in Safari.
              </li>
              <li>Scroll down and tap <span className="font-semibold text-[#0F172A]">Add to Home Screen</span>.</li>
              <li>Tap <span className="font-semibold text-[#0F172A]">Add</span> to launch offline like an app.</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
