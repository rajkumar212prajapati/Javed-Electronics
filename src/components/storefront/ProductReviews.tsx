import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useStore } from '../../context/StoreContext';
import { ProductReview } from '../../types';
import {
  Star,
  CheckCircle2,
  ThumbsUp,
  Image as ImageIcon,
  MessageSquare,
  ShieldCheck,
  Plus,
  X,
  Upload,
  Camera,
  Filter,
  Lock,
  Clock,
  ChevronLeft,
  ChevronRight,
  Quote,
  Flag,
} from 'lucide-react';
import { cleanCustomerName } from '../../utils/cleaners';
import { reportProductReviewApi } from '../../services/complianceService';

interface ProductReviewsProps {
  productId: string;
}

export const ProductReviews: React.FC<ProductReviewsProps> = ({ productId }) => {
  const {
    products,
    productReviews,
    submitProductReview,
    voteReviewHelpful,
    currentUser,
    orders,
  } = useStore();

  const currentProduct = useMemo(
    () => products.find((p) => p.id === productId),
    [products, productId]
  );

  // ONLY show reviews if the moderation status is 'approved'
  const approvedReviews = useMemo(() => {
    return productReviews.filter(
      (r) => r.productId === productId && r.moderationStatus === 'approved'
    );
  }, [productReviews, productId]);

  // Genuine verified-purchase approved reviews ONLY (zero fabricated or placeholder reviews)
  const carouselReviews = useMemo<ProductReview[]>(() => {
    return [...approvedReviews];
  }, [approvedReviews]);

  const [reportedIds, setReportedIds] = useState<Record<string, boolean>>({});

  // Customer Review Carousel State
  const [activeCarouselIdx, setActiveCarouselIdx] = useState(0);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);
  const reviewScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setActiveCarouselIdx(0);
  }, [productId]);

  useEffect(() => {
    if (isCarouselPaused || carouselReviews.length <= 1) return;
    const timer = setInterval(() => {
      setActiveCarouselIdx((prev) => (prev + 1) % carouselReviews.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [isCarouselPaused, carouselReviews.length]);

  const scrollToReviewSlide = (index: number) => {
    if (carouselReviews.length === 0) return;
    const normalized =
      ((index % carouselReviews.length) + carouselReviews.length) % carouselReviews.length;
    setActiveCarouselIdx(normalized);
    if (reviewScrollRef.current) {
      const cardWidth = reviewScrollRef.current.clientWidth;
      reviewScrollRef.current.scrollTo({
        left: normalized * Math.min(380, cardWidth * 0.85),
        behavior: 'smooth',
      });
    }
  };

  // Aggregate stats strictly from genuine approved reviews
  const totalReviews = carouselReviews.length;
  const avgRating = useMemo(() => {
    if (totalReviews === 0) return 0;
    const sum = carouselReviews.reduce((acc, r) => acc + r.rating, 0);
    return Math.round((sum / totalReviews) * 10) / 10;
  }, [carouselReviews, totalReviews]);

  const recommendPct = useMemo(() => {
    if (totalReviews === 0) return null;
    const positive = carouselReviews.filter((r) => r.rating >= 4).length;
    return Math.round((positive / totalReviews) * 100);
  }, [carouselReviews, totalReviews]);

  // Star breakdown counts
  const starCounts = useMemo(() => {
    const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    carouselReviews.forEach((r) => {
      const star = Math.min(5, Math.max(1, Math.round(r.rating))) as 1 | 2 | 3 | 4 | 5;
      counts[star] = (counts[star] || 0) + 1;
    });
    return counts;
  }, [carouselReviews]);

  // All approved customer photos across reviews
  const allCustomerPhotos = useMemo(() => {
    const list: { url: string; reviewId: string; author: string }[] = [];
    carouselReviews.forEach((r) => {
      if (r.images && r.images.length > 0) {
        r.images.forEach((img) => {
          list.push({ url: img, reviewId: r.id, author: r.customerName });
        });
      }
    });
    return list;
  }, [carouselReviews]);

  // Interactive UI state
  const [activePhotoModal, setActivePhotoModal] = useState<string | null>(null);
  const [selectedStarFilter, setSelectedStarFilter] = useState<number | 'all'>('all');
  const [sortBy, setSortBy] = useState<'helpful' | 'highest' | 'lowest' | 'newest'>('helpful');
  const [votedMap, setVotedMap] = useState<Record<string, boolean>>({});

  // Delivered Order Check: Only customers with a DELIVERED order containing this product can review
  const deliveredOrdersForProduct = useMemo(() => {
    return orders.filter((o) => {
      const hasItem = o.items.some((i) => i.productId === productId);
      const isDelivered = o.orderStatus === 'delivered';
      const matchesCustomer =
        (currentUser.phone && o.customer.phone === currentUser.phone) ||
        (currentUser.email && o.customer.email === currentUser.email) ||
        (currentUser.name &&
          o.customer.name.trim().toLowerCase() === currentUser.name.trim().toLowerCase()) ||
        o.customer.id === currentUser.id;
      return hasItem && isDelivered && matchesCustomer;
    });
  }, [orders, productId, currentUser]);

  // In-Transit Orders Check: Placed order containing this item, but not delivered yet
  const inTransitOrdersForProduct = useMemo(() => {
    return orders.filter((o) => {
      const hasItem = o.items.some((i) => i.productId === productId);
      const notDelivered = o.orderStatus !== 'delivered' && o.orderStatus !== 'cancelled';
      const matchesCustomer =
        (currentUser.phone && o.customer.phone === currentUser.phone) ||
        (currentUser.email && o.customer.email === currentUser.email) ||
        (currentUser.name &&
          o.customer.name.trim().toLowerCase() === currentUser.name.trim().toLowerCase()) ||
        o.customer.id === currentUser.id;
      return hasItem && notDelivered && matchesCustomer;
    });
  }, [orders, productId, currentUser]);

  const isEligibleToReview = deliveredOrdersForProduct.length > 0;
  const activeDeliveredOrder = deliveredOrdersForProduct[0];
  const inTransitOrder = inTransitOrdersForProduct[0];

  // Has this customer already reviewed this product?
  const alreadyReviewed = useMemo(() => {
    return productReviews.some(
      (r) =>
        r.productId === productId &&
        (deliveredOrdersForProduct.some((o) => o.id === r.orderId) ||
          (currentUser.id && r.customerId === currentUser.id) ||
          (currentUser.name && r.customerName.toLowerCase() === currentUser.name.toLowerCase()))
    );
  }, [productReviews, productId, deliveredOrdersForProduct, currentUser]);

  // Review submission form state
  const [showAddReviewForm, setShowAddReviewForm] = useState(false);
  const [newRating, setNewRating] = useState(5);
  const [newTitle, setNewTitle] = useState('');
  const [newComment, setNewComment] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [attachedImages, setAttachedImages] = useState<string[]>([]);
  const [formFeedback, setFormFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Filtered & sorted reviews
  const displayReviews = useMemo(() => {
    let list = [...carouselReviews];
    if (selectedStarFilter !== 'all') {
      list = list.filter((r) => Math.round(r.rating) === selectedStarFilter);
    }
    if (sortBy === 'helpful') {
      list.sort((a, b) => b.helpfulVotes - a.helpfulVotes);
    } else if (sortBy === 'highest') {
      list.sort((a, b) => b.rating - a.rating);
    } else if (sortBy === 'lowest') {
      list.sort((a, b) => a.rating - b.rating);
    } else if (sortBy === 'newest') {
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return list;
  }, [carouselReviews, selectedStarFilter, sortBy]);

  // Handle helpful voting
  const handleVote = (reviewId: string) => {
    if (votedMap[reviewId]) return;
    voteReviewHelpful(reviewId);
    setVotedMap((prev) => ({ ...prev, [reviewId]: true }));
  };

  const handleReportReview = async (reviewId: string) => {
    if (reportedIds[reviewId]) return;
    try {
      await reportProductReviewApi({
        reviewId,
        productId,
        reportedByUserId: currentUser?.id || null,
        reason: 'fake_or_unverified',
        details: 'Flagged by storefront user for moderation review.',
      });
      setReportedIds((prev) => ({ ...prev, [reviewId]: true }));
    } catch {
      // Ignore transient network errors
    }
  };

  // Handle local image upload for review
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 3 * 1024 * 1024) {
        setFormFeedback({
          type: 'error',
          message: 'Photo file size exceeds 3MB limit. Please choose a smaller image.',
        });
        return;
      }
      setFormFeedback(null);
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setAttachedImages((prev) => [...prev, event.target!.result as string]);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAddImageUrl = () => {
    if (newImageUrl.trim()) {
      setAttachedImages((prev) => [...prev, newImageUrl.trim()]);
      setNewImageUrl('');
    }
  };

  // Submit review - strictly verified delivered orders only
  const handleSubmitReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) {
      setFormFeedback({ type: 'error', message: 'Please write your feedback comment.' });
      return;
    }

    if (!isEligibleToReview || !activeDeliveredOrder) {
      setFormFeedback({
        type: 'error',
        message:
          'Review submission restricted: Only verified customers with a confirmed delivered order can submit feedback.',
      });
      return;
    }

    const res = submitProductReview({
      productId,
      orderId: activeDeliveredOrder.id,
      customerName: cleanCustomerName(currentUser.name) || 'Verified Customer',
      customerId: currentUser.id || 'cust_verified',
      customerCity:
        currentUser.savedAddresses[0]?.city ||
        activeDeliveredOrder.customer.city ||
        'Nalasopara East',
      rating: newRating,
      title: newTitle.trim() || undefined,
      comment: newComment.trim(),
      images: attachedImages,
      isVerifiedPurchase: true,
    });

    if (res.success) {
      setFormFeedback({ type: 'success', message: res.message });
      setNewTitle('');
      setNewComment('');
      setAttachedImages([]);
      setTimeout(() => {
        setShowAddReviewForm(false);
        setFormFeedback(null);
      }, 2000);
    } else {
      setFormFeedback({ type: 'error', message: res.message });
    }
  };

  return (
    <div className="space-y-6 pt-2">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 text-[10px] font-bold uppercase tracking-wider border border-emerald-200">
              Customer Review Carousel
            </span>
            <span className="text-xs font-semibold text-slate-500">
              100% Verified Buyer Feedback
            </span>
          </div>
          <h3 className="text-base sm:text-xl font-black text-slate-900 flex items-center gap-2 mt-1">
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>Verified Customer Reviews &amp; Ratings Carousel</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Swipe or use the arrows to browse verified buyer reviews, unboxing photos, and store ratings.
          </p>
        </div>

        {/* Action Button: Strictly gated by delivery eligibility */}
        {alreadyReviewed ? (
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-800 rounded-lg text-xs font-bold border border-emerald-200 shrink-0 shadow-2xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Review Submitted</span>
          </div>
        ) : isEligibleToReview ? (
          <button
            onClick={() => setShowAddReviewForm(!showAddReviewForm)}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer shrink-0"
          >
            {showAddReviewForm ? (
              <>
                <X className="w-4 h-4" />
                <span>Cancel Review</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-200" />
                <span>Write Verified Review</span>
              </>
            )}
          </button>
        ) : inTransitOrder ? (
          <div
            className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-800 rounded-lg text-xs font-medium border border-amber-200 shrink-0"
            title="Your order is currently on the way. Review unlocks once delivered."
          >
            <Clock className="w-3.5 h-3.5 text-amber-600" />
            <span>Order #{inTransitOrder.id} In Transit</span>
          </div>
        ) : (
          <div
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-600 rounded-lg text-xs font-semibold border border-slate-200 shrink-0"
            title="Only customers who purchased and received this product can review"
          >
            <Lock className="w-3.5 h-3.5 text-slate-400" />
            <span>Delivered Buyers Only</span>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* VERIFIED CUSTOMER REVIEWS (GENUINE DELIVERED BUYERS ONLY)                 */}
      {/* ========================================================================= */}
      {carouselReviews.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center space-y-2">
          <ShieldCheck className="w-7 h-7 text-emerald-600 mx-auto" />
          <h4 className="text-sm font-extrabold text-slate-900">
            No Verified Customer Reviews Yet
          </h4>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            In compliance with Consumer Protection &amp; BIS IS 19000 review authenticity standards, only customers with a confirmed delivered order can publish reviews. No sample or synthetic reviews are displayed.
          </p>
        </div>
      ) : (
      <div
        className="relative bg-white rounded-xl p-4 sm:p-5 text-slate-900 border border-slate-200/90 overflow-hidden"
        onMouseEnter={() => setIsCarouselPaused(true)}
        onMouseLeave={() => setIsCarouselPaused(false)}
      >
        {/* Carousel Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center shrink-0">
              <Quote className="w-4 h-4 text-[#0F7652]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm sm:text-base font-semibold text-slate-900">
                  Spotlight Customer Review Carousel
                </span>
                <span className="text-xs font-medium text-[#0F7652]">
                  · {avgRating} ★ Avg ({totalReviews} Verified)
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Real experiences from verified doorstep-delivered orders
              </p>
            </div>
          </div>

          {/* Carousel Controls & Slide Counter */}
          <div className="flex items-center gap-2 self-end sm:self-center">
            <span className="text-xs font-mono text-slate-500 mr-1 tabular-nums">
              Review {activeCarouselIdx + 1} of {carouselReviews.length}
            </span>
            <button
              type="button"
              onClick={() => scrollToReviewSlide(activeCarouselIdx - 1)}
              className="w-8 h-8 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer transition-colors"
              title="Previous Customer Review"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollToReviewSlide(activeCarouselIdx + 1)}
              className="w-8 h-8 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer transition-colors"
              title="Next Customer Review"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Horizontal Multi-Card Customer Review Carousel Track */}
        <div
          ref={reviewScrollRef}
          className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-2 scrollbar-none"
        >
          {carouselReviews.map((rev, idx) => {
            const isFocused = idx === activeCarouselIdx;
            const hasVoted = votedMap[rev.id];
            return (
              <div
                key={rev.id}
                onClick={() => setActiveCarouselIdx(idx)}
                className={`snap-start shrink-0 w-[88%] sm:w-[360px] lg:w-[380px] rounded-xl p-4 transition-colors cursor-pointer flex flex-col justify-between border ${
                  isFocused
                    ? 'bg-white text-slate-900 border-[#0F7652]/50'
                    : 'bg-slate-50/70 text-slate-900 border-slate-200/80 hover:border-slate-300'
                }`}
              >
                <div className="space-y-3">
                  {/* Reviewer Info & Stars */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-full bg-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                        {cleanCustomerName(rev.customerName).charAt(0)}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-extrabold text-slate-900">
                            {cleanCustomerName(rev.customerName)}
                          </span>
                          <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded border border-emerald-200 flex items-center gap-0.5">
                            <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                            <span>Verified</span>
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-500 block">
                          {rev.customerCity || 'Lucknow'} •{' '}
                          {new Date(rev.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md shrink-0">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      <span className="text-xs font-black text-amber-900 font-mono">
                        {rev.rating}.0
                      </span>
                    </div>
                  </div>

                  {/* Title & Comment */}
                  <div>
                    {rev.title && (
                      <h4 className="text-xs font-extrabold text-slate-900 mb-1 line-clamp-1">
                        “{rev.title}”
                      </h4>
                    )}
                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                      {rev.comment}
                    </p>
                  </div>

                  {/* Attached Photo in Carousel Card */}
                  {rev.images && rev.images.length > 0 && (
                    <div className="flex items-center gap-2 pt-1">
                      {rev.images.map((imgUrl, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActivePhotoModal(imgUrl);
                          }}
                          className="w-12 h-12 rounded-lg overflow-hidden border border-slate-200 bg-slate-50 shrink-0 hover:border-indigo-500 transition-colors cursor-pointer"
                        >
                          <img
                            src={imgUrl}
                            alt="Customer unboxing"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                      <span className="text-[10px] font-semibold text-indigo-600">
                        Verified Buyer Photo
                      </span>
                    </div>
                  )}
                </div>

                {/* Card Footer */}
                <div className="flex items-center justify-between gap-2 pt-3 mt-3 border-t border-slate-100 text-[11px] text-slate-500">
                  <span className="font-mono text-[10px] text-slate-400">
                    Order #{rev.orderId}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleVote(rev.id);
                      }}
                      disabled={hasVoted}
                      className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                        hasVoted
                          ? 'bg-indigo-50 text-indigo-700'
                          : 'hover:bg-slate-100 text-slate-600'
                      }`}
                    >
                      <ThumbsUp className="w-3 h-3" />
                      <span>Helpful ({rev.helpfulVotes + (hasVoted ? 1 : 0)})</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleReportReview(rev.id);
                      }}
                      disabled={Boolean(reportedIds[rev.id])}
                      title="Report suspicious or spam review"
                      className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-60"
                    >
                      <Flag className="w-3 h-3" />
                      <span>{reportedIds[rev.id] ? 'Reported' : 'Report'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Carousel Dot Indicators */}
        <div className="flex items-center justify-center gap-1.5 mt-4">
          {carouselReviews.map((rev, idx) => (
            <button
              key={rev.id}
              type="button"
              onClick={() => scrollToReviewSlide(idx)}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === activeCarouselIdx
                  ? 'w-6 bg-amber-400'
                  : 'w-1.5 bg-white/30 hover:bg-white/60'
              }`}
              title={`Go to review ${idx + 1}`}
            />
          ))}
        </div>
      </div>
      )}

      {/* Review Submission Form Drawer / Accordion */}
      {showAddReviewForm && isEligibleToReview && activeDeliveredOrder && (
        <form
          onSubmit={handleSubmitReview}
          className="bg-emerald-50/60 border-2 border-emerald-300 rounded-2xl p-4 sm:p-5 space-y-4 animate-in fade-in duration-200"
        >
          {/* Verified Delivery Badge */}
          <div className="p-3 bg-white border border-emerald-200 rounded-xl flex items-center justify-between text-xs text-slate-800 shadow-2xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                <strong className="text-emerald-800">Delivered Order Verified:</strong>{' '}
                <span className="font-mono font-bold">{activeDeliveredOrder.id}</span>
              </span>
            </div>
            <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
              Delivered
            </span>
          </div>
          <div className="flex items-center justify-between">
            <h4 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-blue-600" />
              <span>Submit Verified Feedback for this Product</span>
            </h4>
            <span className="text-[11px] text-blue-700 font-medium">
              Posting as {cleanCustomerName(currentUser.name)}
            </span>
          </div>

          {/* Star selector */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Overall Rating
            </label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  type="button"
                  key={star}
                  onClick={() => setNewRating(star)}
                  className="p-1 text-slate-300 hover:text-amber-400 cursor-pointer transition-colors"
                >
                  <Star
                    className={`w-6 h-6 ${
                      star <= newRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
              <span className="text-xs font-bold text-slate-700 ml-2">
                {newRating === 5
                  ? '5.0 - Outstanding'
                  : newRating === 4
                  ? '4.0 - Very Good'
                  : `${newRating}.0 Stars`}
              </span>
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Review Title (Optional)
            </label>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Best battery life and genuine Indian sealed unit!"
              className="w-full text-xs px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {/* Comment */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Your Written Feedback <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Share details of delivery speed, product condition, performance, and warranty card..."
              className="w-full text-xs px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              required
            />
          </div>

          {/* Image attachments */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Attach Product Photos (Unboxing, Invoice, Device)
            </label>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <label className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg cursor-pointer transition-colors shadow-2xs">
                <Upload className="w-3.5 h-3.5 text-blue-600" />
                <span>Upload Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>

              <div className="flex items-center gap-1 text-xs">
                <input
                  type="url"
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  placeholder="Or paste image URL"
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs w-48 sm:w-60"
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  disabled={!newImageUrl.trim()}
                  className="px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 disabled:opacity-50 text-slate-800 rounded-lg font-medium cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>

            {/* Thumbnail previews of attached images */}
            {attachedImages.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {attachedImages.map((img, idx) => (
                  <div
                    key={idx}
                    className="relative w-16 h-16 rounded-lg overflow-hidden border border-slate-300 shadow-2xs group"
                  >
                    <img
                      src={img}
                      alt="review attachment"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setAttachedImages((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="absolute top-1 right-1 bg-slate-900/80 text-white rounded-full p-0.5 hover:bg-rose-600 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {formFeedback && (
            <div
              className={`p-2.5 rounded-lg text-xs font-semibold ${
                formFeedback.type === 'success'
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  : 'bg-rose-100 text-rose-800 border border-rose-300'
              }`}
            >
              {formFeedback.message}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAddReviewForm(false)}
              className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-sm cursor-pointer"
            >
              Submit Review
            </button>
          </div>
        </form>
      )}

      {/* Aggregate Rating Breakdown & Customer Photo Strip */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        {/* Left: Overall Rating Box */}
        <div className="md:col-span-4 flex flex-col items-center justify-center text-center p-3 bg-white rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight font-mono">
            {totalReviews > 0 ? avgRating.toFixed(1) : '—'}
          </span>
          <div className="flex items-center text-amber-400 my-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                className={`w-4 h-4 ${
                  totalReviews > 0 && star <= Math.round(avgRating)
                    ? 'fill-amber-400 text-amber-400'
                    : 'fill-slate-200 text-slate-200'
                }`}
              />
            ))}
          </div>
          <span className="text-xs font-bold text-slate-700">
            {totalReviews > 0
              ? `Based on ${totalReviews} ${totalReviews === 1 ? 'verified review' : 'verified reviews'}`
              : 'No verified ratings yet'}
          </span>
          {recommendPct !== null && (
            <span className="text-[11px] text-emerald-600 font-semibold mt-1 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{recommendPct}% of verified reviewers rated 4★ or higher</span>
            </span>
          )}
        </div>

        {/* Center: Rating Distribution Bars */}
        <div className="md:col-span-5 space-y-1.5">
          {[5, 4, 3, 2, 1].map((stars) => {
            const count = starCounts[stars as 1 | 2 | 3 | 4 | 5] || 0;
            const pct = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
            return (
              <button
                key={stars}
                onClick={() =>
                  setSelectedStarFilter(selectedStarFilter === stars ? 'all' : stars)
                }
                className={`w-full flex items-center gap-2 text-xs text-left cursor-pointer group py-0.5 px-1 rounded transition-colors ${
                  selectedStarFilter === stars ? 'bg-blue-100 font-bold' : 'hover:bg-slate-200/50'
                }`}
              >
                <span className="w-8 text-[11px] font-semibold text-slate-600 shrink-0">
                  {stars} ★
                </span>
                <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-400 rounded-full transition-all duration-300 group-hover:bg-amber-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-10 text-[10px] text-slate-500 text-right font-mono shrink-0">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right: Quick Photos Highlights */}
        <div className="md:col-span-3 flex flex-col justify-center border-t md:border-t-0 md:border-l border-slate-200 pt-3 md:pt-0 md:pl-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1">
              <ImageIcon className="w-3.5 h-3.5 text-blue-600" />
              <span>Customer Photos</span>
            </span>
            <span className="text-[11px] font-mono text-slate-500 font-bold">
              ({allCustomerPhotos.length})
            </span>
          </div>

          {allCustomerPhotos.length > 0 ? (
            <div className="grid grid-cols-3 gap-1.5">
              {allCustomerPhotos.slice(0, 3).map((item, idx) => (
                <button
                  key={idx}
                  onClick={() => setActivePhotoModal(item.url)}
                  className="aspect-square rounded-lg overflow-hidden border border-slate-300 relative group cursor-pointer"
                >
                  <img
                    src={item.url}
                    alt="Customer photo"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                  {idx === 2 && allCustomerPhotos.length > 3 && (
                    <div className="absolute inset-0 bg-slate-900/60 text-white text-xs font-bold flex items-center justify-center">
                      +{allCustomerPhotos.length - 2}
                    </div>
                  )}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-slate-400 leading-snug">
              No customer photos attached yet. Be the first to upload one!
            </p>
          )}
        </div>
      </div>

      {/* Filter and Sorting Row */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-slate-500 font-medium flex items-center gap-1 text-[11px]">
            <Filter className="w-3 h-3 text-slate-400" />
            <span>Filter:</span>
          </span>
          <button
            onClick={() => setSelectedStarFilter('all')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
              selectedStarFilter === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            All Ratings ({totalReviews})
          </button>
          {[5, 4, 3].map((star) => (
            <button
              key={star}
              onClick={() => setSelectedStarFilter(star)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                selectedStarFilter === star
                  ? 'bg-amber-500 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              {star} Stars ({starCounts[star as 1 | 2 | 3 | 4 | 5] || 0})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] text-slate-500">Sort:</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="text-xs bg-white border border-slate-300 rounded-md px-2 py-1 font-semibold text-slate-700 cursor-pointer"
          >
            <option value="helpful">Most Helpful</option>
            <option value="highest">Highest Rating</option>
            <option value="lowest">Lowest Rating</option>
            <option value="newest">Most Recent</option>
          </select>
        </div>
      </div>

      {/* Photo Lightbox Preview Modal */}
      {activePhotoModal && (
        <div className="fixed inset-0 z-60 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="relative max-w-2xl w-full bg-slate-900 rounded-2xl overflow-hidden shadow-2xl p-2 border border-slate-800 animate-in zoom-in-95 duration-150">
            <button
              onClick={() => setActivePhotoModal(null)}
              className="absolute top-4 right-4 z-20 p-2 bg-black/60 hover:bg-black text-white rounded-full transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="aspect-square sm:aspect-4/3 max-h-[75vh] w-full flex items-center justify-center bg-black rounded-xl overflow-hidden">
              <img
                src={activePhotoModal}
                alt="Customer preview"
                className="max-w-full max-h-full object-contain"
              />
            </div>
            <div className="p-3 text-center text-xs text-slate-400">
              Verified customer photo for {currentProduct?.name || productId}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
