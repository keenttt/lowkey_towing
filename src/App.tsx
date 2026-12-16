/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AlertCircle, X } from 'lucide-react';
import { BookingSection, type BookingStep } from './components/BookingSection';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { ReviewsSection } from './components/ReviewsSection';
import { TELEPON_DARURAT, TELEPON_DARURAT_DISPLAY } from './config/constants';
import { auth, signInWithGooglePopup, signOutUser } from './firebase';

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const MAPS_LIBRARIES: ('places' | 'marker' | 'routes')[] = ['places', 'marker', 'routes'];

function LowKeyAppContent() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [bookingStep, setBookingStep] = useState<BookingStep>('form');
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const handleQuotaExceeded = () => {
      setMapsQuotaExceeded(true);
    };
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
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
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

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
          mapsEnabled={Boolean(GOOGLE_MAPS_API_KEY)}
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
      {GOOGLE_MAPS_API_KEY ? (
        <APIProvider
          apiKey={GOOGLE_MAPS_API_KEY}
          language="id"
          region="ID"
          libraries={MAPS_LIBRARIES}
        >
          <LowKeyAppContent />
        </APIProvider>
      ) : (
        <LowKeyAppContent />
      )}
    </ErrorBoundary>
  );
}
