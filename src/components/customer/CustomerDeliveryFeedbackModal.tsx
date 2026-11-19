import React, { useState, useMemo } from 'react';
import { Star, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { Order } from '../../types';

const FEEDBACK_TAGS = [
  'Fast & On-Time',
  'Polite & Courteous',
  'Package in Good Condition',
  'Smooth Handover',
];

export const CustomerDeliveryFeedbackModal: React.FC = () => {
  const { orders, currentUser, submitDeliveryCustomerFeedback } = useStore();
  const [dismissedOrderIds, setDismissedOrderIds] = useState<string[]>([]);
  const [rating, setRating] = useState<number>(5);
  const [hoveredStar, setHoveredStar] = useState<number>(0);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [comment, setComment] = useState<string>('');

  // Find delivered order awaiting customer feedback
  const pendingFeedbackOrder: Order | undefined = useMemo(() => {
    const curPhone = (currentUser?.phone || '').replace(/\D/g, '').slice(-10);
    const curEmail = (currentUser?.email || '').trim().toLowerCase();
    const curId = currentUser?.id;
    const curName = (currentUser?.name || '').trim().toLowerCase();
    const isAdminPreview = currentUser?.role === 'super_admin';

    return orders.find((o) => {
      if (o.orderStatus !== 'delivered') return false;
      if (o.deliveryProof?.customerFeedback) return false;
      if (dismissedOrderIds.includes(o.id)) return false;
      if (!o.awaitingCustomerFeedback) return false;

      if (isAdminPreview) return true;

      if (o.userId && curId && o.userId === curId) return true;
      if (o.customer?.id && curId && o.customer.id === curId) return true;
      if (curPhone && o.customer?.phone) {
        const ordPhone = o.customer.phone.replace(/\D/g, '').slice(-10);
        if (ordPhone && ordPhone === curPhone) return true;
      }
      if (curEmail && o.customer?.email?.trim().toLowerCase() === curEmail) return true;
      if (curName && o.customer?.name?.trim().toLowerCase() === curName) return true;

      return false;
    });
  }, [orders, currentUser, dismissedOrderIds]);

  if (!pendingFeedbackOrder) return null;

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitDeliveryCustomerFeedback(pendingFeedbackOrder.id, {
      rating,
      tags: selectedTags,
      comment: comment.trim() || undefined,
      submittedAt: new Date().toISOString(),
    });
    // Reset form & auto-close (awaitingCustomerFeedback becomes false immediately)
    setRating(5);
    setSelectedTags([]);
    setComment('');
  };

  const handleClose = () => {
    setDismissedOrderIds((prev) => [...prev, pendingFeedbackOrder.id]);
  };

  return (
    <div className="fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl border border-slate-200 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Rate Your Delivery
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 font-mono">
              Order {pendingFeedbackOrder.id}
              {pendingFeedbackOrder.deliveryStaffName
                ? ` • ${pendingFeedbackOrder.deliveryStaffName}`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Star Rating */}
          <div className="flex items-center justify-center gap-2 py-2">
            {[1, 2, 3, 4, 5].map((star) => {
              const filled = (hoveredStar || rating) >= star;
              return (
                <button
                  key={star}
                  type="button"
                  onMouseEnter={() => setHoveredStar(star)}
                  onMouseLeave={() => setHoveredStar(0)}
                  onClick={() => setRating(star)}
                  className="p-1 cursor-pointer transition-transform hover:scale-110"
                >
                  <Star
                    className={`w-8 h-8 ${
                      filled ? 'text-amber-400 fill-amber-400' : 'text-slate-300'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Feedback Tags */}
          <div className="flex flex-wrap gap-1.5 justify-center">
            {FEEDBACK_TAGS.map((tag) => {
              const active = selectedTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>

          {/* Comment */}
          <textarea
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share your feedback (optional)..."
            className="w-full p-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
          />

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm cursor-pointer transition"
          >
            Submit Feedback
          </button>
        </form>
      </div>
    </div>
  );
};
