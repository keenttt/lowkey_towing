import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  type Timestamp,
} from 'firebase/firestore';
import { AlertCircle, CheckCircle2, Star } from 'lucide-react';
import { LIMITS } from '../config/constants';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  calculateReviewStats,
  REVIEW_TAGS,
  validateReviewInput,
  type CustomerReview,
  type ReviewTag,
} from '../utils/towing';

interface ReviewsSectionProps {
  user: User | null;
  onRequireSignIn: () => Promise<User | null>;
}

export function ReviewsSection({ user, onRequireSignIn }: ReviewsSectionProps) {
  const [reviews, setReviews] = useState<CustomerReview[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(true);

  const [rating, setRating] = useState<number>(5);
  const [selectedTags, setSelectedTags] = useState<ReviewTag[]>(['Respon cepat']);
  const [comment, setComment] = useState('');

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitStatus, setSubmitStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const path = 'reviews';
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(25),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const mapped: CustomerReview[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data() as {
            userId?: string;
            userName?: string;
            userPhoto?: string;
            rating?: number;
            tags?: ReviewTag[];
            comment?: string;
            createdAt?: Timestamp | null;
          };

          return {
            id: docSnap.id,
            userId: data.userId || '',
            userName: data.userName || 'Pengguna LowKey',
            userPhoto: data.userPhoto || '',
            rating: typeof data.rating === 'number' ? data.rating : 5,
            tags: Array.isArray(data.tags) ? data.tags : [],
            comment: data.comment || '',
            createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
          };
        });
        setReviews(mapped);
        setLoadingReviews(false);
      },
      (error) => {
        setLoadingReviews(false);
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, []);

  const stats = calculateReviewStats(reviews);

  const toggleTag = (tag: ReviewTag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  };

  const handleSubmitReview = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitStatus(null);

    const errors = validateReviewInput({
      rating,
      tags: selectedTags,
      comment,
    });
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    let activeUser = user;
    if (!activeUser) {
      activeUser = await onRequireSignIn();
      if (!activeUser) {
        return;
      }
    }

    const userName =
      activeUser.displayName || activeUser.email?.split('@')[0] || 'Pengguna LowKey';
    const userPhoto = activeUser.photoURL || '';

    setSubmitting(true);
    try {
      try {
        await addDoc(collection(db, 'reviews'), {
          userId: activeUser.uid,
          userName,
          userPhoto,
          rating,
          tags: selectedTags,
          comment: comment.trim(),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'reviews');
      }

      setComment('');
      setSelectedTags(['Respon cepat']);
      setRating(5);
      setSubmitStatus({
        type: 'success',
        message: 'Terima kasih! Ulasan Anda berhasil disimpan dan ditampilkan.',
      });
    } catch {
      setSubmitStatus({
        type: 'error',
        message: 'Gagal menyimpan ulasan. Pastikan akun Google Anda sudah terverifikasi.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="ulasan" className="py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#525252] dark:text-[#A3A3A3]">
            Bukti Layanan Lapangan
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Ulasan &amp; Rating Pelanggan
          </h2>
        </div>

        <div className="flex items-center gap-3 rounded-2xl bg-[#F5F5F5] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#262626] px-4 py-3 self-start sm:self-auto">
          <Star className="w-5 h-5 fill-current shrink-0" aria-hidden="true" />
          <div className="flex items-baseline gap-2">
            <span
              data-testid="average-rating-score"
              className="text-2xl font-extrabold font-mono-tabular"
            >
              {stats.totalCount > 0 ? stats.averageRating.toFixed(1) : '—'}
            </span>
            <span className="text-xs text-[#525252] dark:text-[#A3A3A3]">
              / 5.0 · {stats.totalCount} ulasan
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Daftar Ulasan */}
        <div className="lg:col-span-7 space-y-4">
          {loadingReviews ? (
            <div className="space-y-3">
              {[1, 2].map((item) => (
                <div
                  key={item}
                  className="h-28 rounded-2xl bg-[#F5F5F5] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#262626]"
                />
              ))}
            </div>
          ) : reviews.length === 0 ? (
            <div
              data-testid="reviews-empty-state"
              className="rounded-2xl bg-[#F5F5F5] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#262626] p-6 space-y-1.5"
            >
              <h3 className="text-sm font-bold">Belum ada ulasan</h3>
              <p className="text-sm text-[#525252] dark:text-[#A3A3A3] leading-relaxed">
                Jadilah pelanggan pertama yang membagikan pengalaman menggunakan layanan LowKey.
              </p>
            </div>
          ) : (
            <div className="space-y-4" data-testid="reviews-list">
              {reviews.map((review) => {
                const initials = review.userName.slice(0, 2).toUpperCase();
                const dateLabel = new Date(review.createdAtMs).toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                });

                return (
                  <article
                    key={review.id}
                    className="rounded-2xl bg-[#F5F5F5] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#262626] p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {review.userPhoto ? (
                          <img
                            src={review.userPhoto}
                            alt={`Foto ${review.userName}`}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-full object-cover border border-[#E5E5E5] dark:border-[#262626] shrink-0"
                          />
                        ) : (
                          <div
                            aria-hidden="true"
                            className="w-10 h-10 rounded-full bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E5E5E5] dark:border-[#262626] flex items-center justify-center text-xs font-bold shrink-0"
                          >
                            {initials}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold truncate">{review.userName}</h3>
                          <p className="text-xs text-[#525252] dark:text-[#A3A3A3]">
                            {dateLabel}
                          </p>
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-1 font-mono-tabular text-sm font-bold shrink-0"
                        aria-label={`Rating ${review.rating} dari 5 bintang`}
                      >
                        <Star className="w-4 h-4 fill-current" aria-hidden="true" />
                        <span>{review.rating}.0</span>
                      </div>
                    </div>

                    <p className="text-sm leading-relaxed">{review.comment}</p>

                    {review.tags.length > 0 && (
                      <p className="text-xs text-[#525252] dark:text-[#A3A3A3]">
                        {review.tags.join(' · ')}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Formulir Tulis Ulasan */}
        <div className="lg:col-span-5">
          <form
            onSubmit={handleSubmitReview}
            noValidate
            className="rounded-2xl bg-[#F5F5F5] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#262626] p-5 sm:p-6 space-y-5"
          >
            <div>
              <h3 className="text-lg font-bold tracking-tight">Tulis Ulasan</h3>
              <p className="text-xs text-[#525252] dark:text-[#A3A3A3] mt-0.5">
                Bagikan pengalaman Anda menggunakan armada LowKey.
              </p>
            </div>

            <div className="space-y-2">
              <span className="block text-sm font-semibold">Rating Bintang</span>
              <div className="flex items-center gap-2" role="group" aria-label="Pilih Rating Bintang">
                {[1, 2, 3, 4, 5].map((starValue) => {
                  const active = starValue <= rating;
                  return (
                    <button
                      key={starValue}
                      type="button"
                      aria-label={`Beri ${starValue} bintang`}
                      aria-pressed={rating === starValue}
                      onClick={() => setRating(starValue)}
                      className="min-h-[48px] min-w-[48px] rounded-xl border border-[#E5E5E5] dark:border-[#262626] bg-[#FFFFFF] dark:bg-[#0A0A0A] flex items-center justify-center cursor-pointer hover:border-[#0A0A0A] dark:hover:border-[#FFFFFF]"
                    >
                      <Star
                        className={`w-5 h-5 ${active ? 'fill-current opacity-100' : 'opacity-25'}`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-sm font-semibold">Tag Cepat (Bisa pilih lebih dari satu)</span>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Pilih Tag Ulasan">
                {REVIEW_TAGS.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleTag(tag)}
                      className={`min-h-[48px] px-3 py-2 rounded-xl border text-xs font-semibold text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0A0A0A] text-[#FFFFFF] border-[#0A0A0A] dark:bg-[#FFFFFF] dark:text-[#0A0A0A] dark:border-[#FFFFFF]'
                          : 'bg-[#FFFFFF] text-[#0A0A0A] border-[#E5E5E5] dark:bg-[#0A0A0A] dark:text-[#FFFFFF] dark:border-[#262626]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="reviewComment" className="text-sm font-semibold">
                  Komentar Singkat
                </label>
                <span className="text-xs font-mono-tabular text-[#525252] dark:text-[#A3A3A3]">
                  {comment.length}/{LIMITS.MAX_COMMENT_LEN}
                </span>
              </div>
              <textarea
                id="reviewComment"
                rows={3}
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                  if (formErrors.comment) {
                    setFormErrors((prev) => ({ ...prev, comment: '' }));
                  }
                }}
                maxLength={LIMITS.MAX_COMMENT_LEN}
                placeholder="Ceritakan kecepatan respon, keamanan bumper, atau keramahan driver..."
                className="w-full px-4 py-3 rounded-xl bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E5E5E5] dark:border-[#262626] text-sm placeholder:text-[#525252] dark:placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#0A0A0A] dark:focus:border-[#FFFFFF]"
              />
              {formErrors.comment && (
                <p className="text-xs font-semibold mt-1.5 flex items-center gap-1.5 text-[#0A0A0A] dark:text-[#FFFFFF]">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{formErrors.comment}</span>
                </p>
              )}
            </div>

            {submitStatus && (
              <div
                role="status"
                className="rounded-xl border border-[#0A0A0A] dark:border-[#FFFFFF] bg-[#FFFFFF] dark:bg-[#0A0A0A] px-3.5 py-2.5 text-xs font-medium flex items-start gap-2"
              >
                {submitStatus.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <span>{submitStatus.message}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] px-5 rounded-xl bg-[#0A0A0A] text-[#FFFFFF] dark:bg-[#FFFFFF] dark:text-[#0A0A0A] font-bold text-sm hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
            >
              {submitting
                ? 'Mengirim Ulasan...'
                : user
                  ? 'Kirim Ulasan'
                  : 'Masuk Gmail & Kirim Ulasan'}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
