import React, { useState } from 'react';
import { Download, Smartphone, X, Share, PlusSquare, Monitor } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'compact';
  onAction?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'sidebar',
  onAction,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Suppress button completely when already running as an installed PWA
  if (isInstalled) {
    return null;
  }

  // Compact mobile header variant: only display when directly installable or on iOS
  if (variant === 'compact') {
    if (!isInstallable && !isIOS) {
      return null;
    }

    const handleCompactClick = async () => {
      if (isInstallable) {
        await install();
      } else if (isIOS) {
        setShowGuideModal(true);
      }
      onAction?.();
    };

    return (
      <>
        <button
          id="btn-pwa-install-compact"
          type="button"
          onClick={handleCompactClick}
          className="bg-purple-800/90 hover:bg-purple-700 text-amber-300 border border-amber-400/40 text-xs font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1 shadow-sm transition active:scale-95 cursor-pointer print:hidden"
          title="Install Aplikasi ke Layar Utama (Bisa Offline)"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Install</span>
        </button>

        {showGuideModal && (
          <InstallGuideModal
            isIOS={isIOS}
            onClose={() => setShowGuideModal(false)}
          />
        )}
      </>
    );
  }

  // Sidebar variant: 1-click native install when supported, or guided install instructions
  const handleSidebarClick = async () => {
    if (isInstallable) {
      await install();
      onAction?.();
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        id="btn-sidebar-pwa-install"
        type="button"
        onClick={handleSidebarClick}
        className={`w-full flex items-center space-x-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition text-left cursor-pointer border print:hidden ${
          isInstallable
            ? 'text-purple-950 bg-gradient-to-r from-amber-300 to-amber-400 hover:from-amber-200 hover:to-amber-300 border-amber-200 shadow-sm shadow-amber-400/20 font-black'
            : 'text-sky-200 hover:bg-sky-500/20 hover:text-sky-100 border-sky-400/30 bg-sky-950/40'
        }`}
        title={
          isInstallable
            ? 'Install Aplikasi LPJ ke Komputer / HP agar bisa dibuka langsung & Offline'
            : 'Cara Install Aplikasi LPJ sebagai Aplikasi (PWA / Offline)'
        }
      >
        {isIOS ? (
          <Smartphone
            className={`w-4 h-4 shrink-0 ${isInstallable ? 'text-purple-950' : 'text-sky-400'}`}
          />
        ) : (
          <Download
            className={`w-4 h-4 shrink-0 ${isInstallable ? 'text-purple-950' : 'text-sky-400'}`}
          />
        )}
        <span className="truncate">
          {isInstallable
            ? 'Install Aplikasi (PWA)'
            : isIOS
              ? 'Install di iPhone / iPad'
              : 'Install Aplikasi (Offline)'}
        </span>
      </button>

      {showGuideModal && (
        <InstallGuideModal
          isIOS={isIOS}
          onClose={() => setShowGuideModal(false)}
        />
      )}
    </>
  );
};

interface InstallGuideModalProps {
  isIOS: boolean;
  onClose: () => void;
}

const InstallGuideModal: React.FC<InstallGuideModalProps> = ({
  isIOS,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-md w-full shadow-2xl border-2 border-purple-700 overflow-hidden text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-[#2b0a46] to-purple-800 px-5 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {isIOS ? (
              <Smartphone className="w-5 h-5 text-amber-300 shrink-0" />
            ) : (
              <Monitor className="w-5 h-5 text-amber-300 shrink-0" />
            )}
            <h3 className="text-sm sm:text-base font-black tracking-wide">
              {isIOS
                ? 'Install di iPhone / iPad (Safari)'
                : 'Install Aplikasi LPJ (PWA)'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-purple-200 hover:text-white rounded-lg cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs sm:text-sm text-slate-700 leading-relaxed">
          {isIOS ? (
            <ol className="space-y-2.5 bg-purple-50 border border-purple-200 rounded-xl p-3.5 text-slate-800">
              <li className="flex items-start gap-2">
                <span className="font-black text-purple-800 shrink-0">1.</span>
                <span>
                  Buka aplikasi ini di browser <strong>Safari</strong>, lalu
                  ketuk tombol{' '}
                  <strong className="inline-flex items-center gap-1 text-purple-900">
                    <Share className="w-3.5 h-3.5" /> Bagikan (Share)
                  </strong>{' '}
                  di bilah bawah.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-black text-purple-800 shrink-0">2.</span>
                <span>
                  Geser ke bawah lalu pilih{' '}
                  <strong className="inline-flex items-center gap-1 text-purple-900">
                    <PlusSquare className="w-3.5 h-3.5" /> Tambahkan ke Layar
                    Utama (Add to Home Screen)
                  </strong>
                  .
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-black text-purple-800 shrink-0">3.</span>
                <span>
                  Ketuk <strong>Tambah (Add)</strong> di pojok kanan atas. Ikon{' '}
                  <strong>LPJ DAK</strong> akan muncul di layar utama Anda.
                </span>
              </li>
            </ol>
          ) : (
            <ol className="space-y-2.5 bg-purple-50 border border-purple-200 rounded-xl p-3.5 text-slate-800">
              <li className="flex items-start gap-2">
                <span className="font-black text-purple-800 shrink-0">1.</span>
                <span>
                  Buka tautan aplikasi ini langsung di tab browser{' '}
                  <strong>Google Chrome</strong> atau{' '}
                  <strong>Microsoft Edge</strong> (bukan di dalam jendela
                  preview).
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-black text-purple-800 shrink-0">2.</span>
                <span>
                  Klik ikon <strong>Install (⊕ / layar dengan panah)</strong> di
                  ujung kanan kotak alamat browser, atau klik menu titik tiga{' '}
                  <strong>⋮ → Install Aplikasi</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-black text-purple-800 shrink-0">3.</span>
                <span>
                  Aplikasi akan terpasang di desktop/layar utama dan tetap dapat
                  dibuka meski <strong>tanpa koneksi internet (Offline)</strong>
                  .
                </span>
              </li>
            </ol>
          )}

          <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-300 rounded-xl p-2.5 font-medium">
            Data setiap sekolah tersimpan lokal secara terpisah di perangkat
            masing-masing. Gunakan menu <strong>Cadangkan &amp; Pulihkan</strong>{' '}
            untuk menyimpan salinan data (.json) secara berkala.
          </p>
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-black text-white bg-purple-800 hover:bg-purple-900 rounded-xl shadow-xs transition cursor-pointer"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
};
