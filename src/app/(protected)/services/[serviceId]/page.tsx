import {
  ArrowLeft,
  BadgeCheck,
  CalendarClock,
  ExternalLink,
  Mail,
  Phone,
  Star,
  UserRound,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";

import {
  ReviewDialog,
  ReviewRating,
} from "@/components/services/review-dialog";
import { PortfolioLightbox } from "@/components/services/portfolio-lightbox";
import { contactHref, SERVICE_IMAGE_BUCKET } from "@/lib/services/portfolio";
import { AVATAR_BUCKET } from "@/lib/profile/avatar";
import {
  formatAvailabilityTime,
  formatServicePrice,
  isPricingUnit,
  serviceWeekdays,
} from "@/lib/services/validation";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Service details" };
export const instant = false;

export default async function ServiceDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ serviceId: string }>;
  searchParams: Promise<{ review?: string }>;
}) {
  await connection();
  const { serviceId } = await params;
  const supabase = await createClient();
  const { data: service, error } = await supabase
    .from("services")
    .select(
      "id,student_id,title,description,price_cents,price_unit,status,published_at",
    )
    .eq("id", serviceId)
    .maybeSingle();
  if (error || !service) notFound();

  const [
    profileResult,
    contactsResult,
    skillsResult,
    imagesResult,
    availabilityResult,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name,bio,avatar_path")
      .eq("id", service.student_id)
      .single(),
    supabase
      .from("contact_methods")
      .select("type,value")
      .eq("profile_id", service.student_id)
      .eq("is_visible", true)
      .order("type"),
    supabase
      .from("service_skills")
      .select("position,skills(name)")
      .eq("service_id", service.id)
      .order("position"),
    supabase
      .from("portfolio_items")
      .select("id,storage_path,caption,is_cover,sort_order")
      .eq("service_id", service.id)
      .order("sort_order"),
    supabase
      .from("service_availability")
      .select("day_of_week,start_time,end_time")
      .eq("service_id", service.id)
      .order("day_of_week"),
  ]);
  if (
    profileResult.error ||
    !profileResult.data ||
    contactsResult.error ||
    skillsResult.error ||
    imagesResult.error ||
    availabilityResult.error
  )
    notFound();

  const images = await Promise.all(
    (imagesResult.data ?? []).map(async (item) => {
      const { data } = await supabase.storage
        .from(SERVICE_IMAGE_BUCKET)
        .createSignedUrl(item.storage_path, 60 * 60);
      return { ...item, signedUrl: data?.signedUrl ?? "" };
    }),
  );
  images.sort(
    (left, right) =>
      Number(right.is_cover) - Number(left.is_cover) ||
      left.sort_order - right.sort_order,
  );
  const skills = (skillsResult.data ?? []).flatMap((link) => {
    const related = link.skills as
      { name?: string } | { name?: string }[] | null;
    const name = Array.isArray(related) ? related[0]?.name : related?.name;
    return name ? [name] : [];
  });
  const unit = isPricingUnit(service.price_unit) ? service.price_unit : "hour";
  const profile = profileResult.data;
  const avatarResult = profile.avatar_path
    ? await supabase.storage
        .from(AVATAR_BUCKET)
        .createSignedUrl(profile.avatar_path, 15 * 60)
    : null;
  const avatarUrl = avatarResult?.data?.signedUrl ?? null;

  const { review } = await searchParams;
  const [reviewsResult, claimsResult] = await Promise.all([
    supabase
      .from("service_reviews")
      .select("id,reviewer_id,rating,comment,created_at")
      .eq("service_id", service.id)
      .order("created_at", { ascending: false }),
    supabase.auth.getClaims(),
  ]);
  const viewerId = claimsResult.data?.claims?.sub;
  const reviews = reviewsResult.data ?? [];
  const reviewers = reviews.length
    ? await supabase
        .from("profiles")
        .select("id,full_name")
        .in("id", [...new Set(reviews.map((entry) => entry.reviewer_id))])
    : null;
  const reviewerNames = new Map<string, string | null>(
    reviewers?.data?.map((profile) => [profile.id, profile.full_name]),
  );
  const reviewPath = `/services/${service.id}`;

  async function postReview(formData: FormData) {
    "use server";

    const rating = Number(formData.get("rating"));
    const value = formData.get("comment");
    const comment = typeof value === "string" ? value.trim() : "";
    if (
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5 ||
      !comment ||
      Array.from(comment).length > 1000
    ) {
      redirect(`${reviewPath}?review=invalid#reviews`);
    }
    const client = await createClient();
    const { error } = await client.from("service_reviews").insert({
      service_id: serviceId,
      rating,
      comment,
    });
    const result = error ? "failed" : "posted";
    redirect(`${reviewPath}?review=${result}#reviews`);
  }

  return (
    <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
      <Link
        className="inline-flex items-center gap-2 text-sm font-bold text-muted-foreground hover:text-foreground"
        href="/explore"
      >
        <ArrowLeft className="size-4" />
        Back to explore
      </Link>
      <div className="mt-7 grid gap-9 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.65fr)]">
        <section>
          {images.length ? (
            <PortfolioLightbox images={images} serviceTitle={service.title} />
          ) : (
            <div className="flex aspect-[16/8] items-center justify-center rounded-3xl bg-secondary text-sm text-muted-foreground">
              Portfolio images coming soon
            </div>
          )}

          <p className="mt-9 text-xs font-bold uppercase tracking-[0.18em] text-accent">
            {service.status === "published"
              ? "Available on campus"
              : service.status}
          </p>
          <h1 className="mt-3 font-heading text-5xl leading-none tracking-[-0.04em] sm:text-6xl">
            {service.title}
          </h1>
          <p className="mt-6 whitespace-pre-line text-base leading-8 text-muted-foreground">
            {service.description}
          </p>
          {skills.length ? (
            <div className="mt-6 flex flex-wrap gap-2">
              {skills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-full bg-muted px-3 py-2 text-xs font-bold"
                >
                  {skill}
                </span>
              ))}
            </div>
          ) : null}
        </section>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-3xl border border-border bg-card p-6 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">
              Starting at
            </p>
            <p className="mt-2 font-heading text-4xl">
              {formatServicePrice(service.price_cents, unit)}
            </p>
            <section className="mt-6 border-t border-border pt-6">
              <div className="flex items-center gap-2">
                <CalendarClock
                  aria-hidden="true"
                  className="size-4 text-accent"
                />
                <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">
                  Weekly availability
                </h2>
              </div>
              {(availabilityResult.data ?? []).length ? (
                <>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Pacific Time
                  </p>
                  <dl className="mt-4 space-y-2 text-sm">
                    {(availabilityResult.data ?? []).map((slot) => {
                      const day = serviceWeekdays.find(
                        (weekday) => weekday.value === slot.day_of_week,
                      );
                      return (
                        <div
                          className="flex items-center justify-between gap-4"
                          key={slot.day_of_week}
                        >
                          <dt className="font-semibold">{day?.label}</dt>
                          <dd className="text-right text-muted-foreground">
                            {formatAvailabilityTime(slot.start_time)}–
                            {formatAvailabilityTime(slot.end_time)}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </>
              ) : (
                <p className="mt-3 text-sm leading-6 text-muted-foreground">
                  Contact the provider to arrange a time.
                </p>
              )}
            </section>
            <div className="mt-6 border-t border-border pt-6">
              <Link
                className="flex items-center gap-3"
                href={`/students/${service.student_id}`}
              >
                <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary">
                  {avatarUrl ? (
                    <Image
                      alt={`${profile.full_name ?? "Student"} profile photo`}
                      className="object-cover"
                      fill
                      sizes="48px"
                      src={avatarUrl}
                    />
                  ) : (
                    <UserRound className="size-5" />
                  )}
                </span>
                <span>
                  <strong className="block">
                    {profile.full_name ?? "SDSU student"}
                  </strong>
                  <span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                    <BadgeCheck className="size-3.5" />
                    Verified student
                  </span>
                </span>
              </Link>
              {profile.bio ? (
                <p className="mt-4 text-sm leading-6 text-muted-foreground">
                  {profile.bio}
                </p>
              ) : null}
            </div>
            <div className="mt-6 space-y-2">
              {(contactsResult.data ?? []).map((contact) => {
                const Icon =
                  contact.type === "email"
                    ? Mail
                    : contact.type === "phone"
                      ? Phone
                      : ExternalLink;
                return contact.type === "phone" ? (
                  <div
                    className="flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground"
                    key={contact.type}
                  >
                    <Icon className="size-4" />
                    {contact.value}
                  </div>
                ) : (
                  <a
                    key={contact.type}
                    className="flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground"
                    href={contactHref(contact.type, contact.value)}
                    rel="noreferrer"
                    target={
                      contact.type === "instagram" ||
                      contact.type === "linkedin"
                        ? "_blank"
                        : undefined
                    }
                  >
                    <Icon className="size-4" />
                    Contact via {contact.type}
                  </a>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
      {service.status === "published" && (
        <section id="reviews" className="mt-12 border-t pt-8">
          <h2 className="font-heading text-3xl">Customer reviews</h2>
          {review === "posted" && <p role="status">Your review was posted.</p>}
          {reviewsResult.error ? (
            <p className="mt-4 text-muted-foreground">
              Reviews are currently unavailable.
            </p>
          ) : (
            <>
              {viewerId && viewerId !== service.student_id && (
                <ReviewDialog
                  key={review}
                  reopen={review === "invalid" || review === "failed"}
                >
                  {review === "invalid" && (
                    <p role="alert">
                      Choose a rating and write a review of up to 1,000
                      characters.
                    </p>
                  )}
                  {review === "failed" && (
                    <p role="alert">Couldn’t post your review. Try again.</p>
                  )}
                  <form
                    action={postReview}
                    className="mt-6 grid max-w-xl gap-4"
                  >
                    <p className="text-sm text-muted-foreground">
                      Share your experience if you’ve used this service. Your
                      profile name will appear with your review.
                    </p>
                    <ReviewRating />
                    <label className="grid gap-1 font-semibold">
                      Your review
                      <textarea
                        name="comment"
                        required
                        maxLength={1000}
                        rows={4}
                        className="rounded-lg border bg-card p-2 font-normal"
                      />
                    </label>
                    <button className="w-fit rounded-full bg-primary px-5 py-2 font-semibold text-primary-foreground">
                      Post review
                    </button>
                  </form>
                </ReviewDialog>
              )}
              {reviews.length === 0 && (
                <p className="mt-4 text-muted-foreground">No reviews yet.</p>
              )}
              {reviews.length > 0 && (
                <div
                  className="mt-5 overflow-x-auto pb-3"
                  tabIndex={0}
                  role="region"
                  aria-label="Posted reviews"
                >
                  <ul className="flex items-start gap-4">
                    {reviews.map((entry) => {
                      const name =
                        reviewerNames.get(entry.reviewer_id)?.trim() ||
                        "SDSU student";
                      const initials = name
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((part) => Array.from(part)[0])
                        .join("")
                        .toUpperCase();
                      return (
                        <li
                          key={entry.id}
                          className="w-[min(85%,22rem)] shrink-0 rounded-3xl border border-border bg-card p-7 shadow-sm"
                        >
                          <div className="flex items-center gap-3">
                            <span
                              aria-hidden="true"
                              className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-secondary-foreground"
                            >
                              {initials}
                            </span>
                            <div className="min-w-0">
                              <p className="wrap-anywhere font-bold">{name}</p>
                              <div
                                role="img"
                                aria-label={`${entry.rating} out of 5 stars`}
                                className="mt-1 flex gap-1 text-accent"
                              >
                                {[1, 2, 3, 4, 5].map((star) => (
                                  <Star
                                    key={star}
                                    aria-hidden="true"
                                    className={
                                      star <= entry.rating
                                        ? "size-4 fill-current"
                                        : "size-4 fill-muted text-muted-foreground"
                                    }
                                  />
                                ))}
                              </div>
                            </div>
                          </div>
                          <blockquote className="mt-6 font-heading text-2xl leading-snug wrap-anywhere whitespace-pre-wrap">
                            “{entry.comment}”
                          </blockquote>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}
