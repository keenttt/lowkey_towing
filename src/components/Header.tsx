import type { User } from 'firebase/auth';
import { LogIn, LogOut } from 'lucide-react';

interface HeaderProps {
  user: User | null;
  authReady: boolean;
  authLoading: boolean;
  onNavigateMain: (anchorId?: string) => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function Header({
  user,
  authReady,
  authLoading,
  onNavigateMain,
  onSignIn,
  onSignOut,
}: HeaderProps) {
  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Pengguna';
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E5E5] dark:border-[#262626] bg-[#FFFFFF]/95 dark:bg-[#0A0A0A]/95 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onNavigateMain('top');
          }}
          className="text-xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF] whitespace-nowrap shrink-0"
        >
          LowKey
        </a>

        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#525252] dark:text-[#A3A3A3]"
        >
          <a
            href="#pemesanan"
            onClick={(e) => {
              e.preventDefault();
              onNavigateMain('pemesanan');
            }}
            className="hover:text-[#0A0A0A] dark:hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0"
          >
            Pemesanan
          </a>
          <a
            href="#ulasan"
            onClick={(e) => {
              e.preventDefault();
              onNavigateMain('ulasan');
            }}
            className="hover:text-[#0A0A0A] dark:hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0"
          >
            Ulasan Pelanggan
          </a>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {!authReady ? (
            <div className="h-12 w-28 rounded-xl bg-[#F5F5F5] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#262626]" />
          ) : user ? (
            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={`Foto profil ${displayName}`}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-full object-cover border border-[#E5E5E5] dark:border-[#262626] shrink-0"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="w-9 h-9 rounded-full bg-[#F5F5F5] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#262626] flex items-center justify-center text-xs font-bold shrink-0"
                  >
                    {initials}
                  </div>
                )}
                <span className="hidden sm:inline text-sm font-semibold truncate max-w-[140px]">
                  {displayName}
                </span>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="min-h-[48px] px-3.5 rounded-xl border border-[#E5E5E5] dark:border-[#262626] bg-[#F5F5F5] dark:bg-[#171717] text-[#0A0A0A] dark:text-[#FFFFFF] text-sm font-semibold hover:opacity-80 transition-opacity flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Keluar</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              className="min-h-[48px] px-4 rounded-xl bg-[#0A0A0A] text-[#FFFFFF] dark:bg-[#FFFFFF] dark:text-[#0A0A0A] text-sm font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{authLoading ? 'Menghubungkan...' : 'Masuk Gmail'}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
