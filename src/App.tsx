/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AlertCircle, X } from 'lucide-react';
import { BookingSection, type BookingStep } from './components/BookingSection';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { ReviewsSection } from './components/ReviewsSection';
import { TELEPON_DARURAT, TELEPON_DARURAT_DISPLAY } from './config/constants';
import { auth, signInWithGooglePopup, signOutUser } from './firebase';

function LowKeyAppContent() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [bookingStep, setBookingStep] = useState<BookingStep>('form');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const handleSignIn = async (): Promise<User | null> => {
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      const { user: signedInUser, errorMessage } = await signInWithGooglePopup();
      if (errorMessage) {
        setAuthNotice(errorMessage);
      }
      return signedInUser;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async (): Promise<void> => {
    setAuthNotice(null);
    await signOutUser();
  };

  const handleNavigateMain = (anchorId?: string) => {
    setBookingStep('form');
    if (anchorId && typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        if (anchorId === 'top') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          document.getElementById(anchorId)?.scrollIntoView({ behavior: 'smooth' });
        }
      });
    }
  };

  return (
    <div
      id="top"
      className="min-h-screen bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#0A0A0A] dark:text-[#FFFFFF]"
    >
      <Header
        user={user}
        authReady={authReady}
        authLoading={authLoading}
        onNavigateMain={handleNavigateMain}
        onSignIn={() => {
          void handleSignIn();
        }}
        onSignOut={() => {
          void handleSignOut();
        }}
      />

      {authNotice && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4">
          <div
            role="alert"
            className="rounded-xl bg-[#F5F5F5] dark:bg-[#171717] border border-[#0A0A0A] dark:border-[#FFFFFF] px-4 py-3 flex items-center justify-between gap-3 text-sm"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{authNotice}</span>
            </div>
            <button
              type="button"
              aria-label="Tutup pesan autentikasi"
              onClick={() => setAuthNotice(null)}
              className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-lg hover:opacity-75 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 sm:px-6">
        <BookingSection
          user={user}
          step={bookingStep}
          onStepChange={setBookingStep}
          onRequireSignIn={handleSignIn}
        />
        {bookingStep === 'form' && (
          <ReviewsSection user={user} onRequireSignIn={handleSignIn} />
        )}
      </main>

      <footer className="border-t border-[#E5E5E5] dark:border-[#262626] py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#525252] dark:text-[#A3A3A3]">
          <p className="font-medium">
            LowKey Towing · Malang Raya &amp; Surabaya Raya · Siaga 24 Jam
          </p>
          <a
            href={`tel:${TELEPON_DARURAT}`}
            className="font-semibold text-[#0A0A0A] dark:text-[#FFFFFF] underline underline-offset-4"
          >
            Telepon Darurat {TELEPON_DARURAT_DISPLAY}
          </a>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LowKeyAppContent />
    </ErrorBoundary>
  );
}
