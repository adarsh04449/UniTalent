"use client";

import { Star } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

export function ReviewDialog({
  children,
  reopen,
}: {
  children: ReactNode;
  reopen: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (reopen && !dialog.current?.open) dialog.current?.showModal();
  }, [reopen]);

  return (
    <>
      <button
        type="button"
        className="mt-4 rounded-full bg-primary px-5 py-2 font-semibold text-primary-foreground"
        onClick={() => dialog.current?.showModal()}
      >
        Leave a review
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="review-title"
        className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl border bg-card p-6 text-card-foreground shadow-xl backdrop:bg-black/50"
      >
        <div className="flex items-center justify-between gap-4">
          <h3 id="review-title" className="font-heading text-2xl">
            Leave a review
          </h3>
          <button
            type="button"
            className="rounded-lg border px-3 py-1 text-sm font-semibold"
            onClick={() => dialog.current?.close()}
          >
            Close
          </button>
        </div>
        {children}
      </dialog>
    </>
  );
}

export function ReviewRating() {
  const [rating, setRating] = useState(0);

  return (
    <fieldset>
      <legend className="font-semibold">Rating</legend>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((value) => (
          <label key={value} className="cursor-pointer">
            <input
              aria-label={value === 1 ? "1 star" : `${value} stars`}
              className="peer sr-only"
              type="radio"
              name="rating"
              value={value}
              checked={rating === value}
              onChange={() => setRating(value)}
              required
            />
            <span className="flex size-11 items-center justify-center rounded-md peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
              <Star
                aria-hidden="true"
                className={
                  value <= rating
                    ? "size-7 fill-amber-500 text-amber-700"
                    : "size-7 text-muted-foreground"
                }
              />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
