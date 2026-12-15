import { useEffect, useState } from "react";
import { getPublicTestimonials, type PublicTestimonial } from "../api/testimonials";
import "./TestimonialCarousel.css";

const AUTO_ADVANCE_MS = 7000;

/**
 * Real, admin-approved testimonials only. With none yet, nothing is shown:
 * no placeholders, no invented quotes.
 */
export function TestimonialCarousel() {
  const [items, setItems] = useState<PublicTestimonial[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getPublicTestimonials()
      .then((rows) => {
        if (!cancelled) setItems(rows);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (items.length < 2) return;
    const timer = setInterval(() => setActiveIndex((prev) => (prev + 1) % items.length), AUTO_ADVANCE_MS);
    return () => clearInterval(timer);
  }, [items.length]);

  if (items.length === 0) return null;
  const active = items[Math.min(activeIndex, items.length - 1)];

  return (
    <div className="testimonial-card">
      <h3>What people say about Rooma</h3>

      <div key={active.id} className="testimonial-card__slide" aria-live="polite">
        <p className="testimonial-card__stars" aria-label={`${active.rating} out of 5 stars`}>
          {"★".repeat(active.rating)}
          <span>{"★".repeat(5 - active.rating)}</span>
        </p>
        <p className="testimonial-card__quote">“{active.quote}”</p>
        <p className="testimonial-card__author">{active.author}</p>
        <p className="testimonial-card__role">{active.role}</p>
      </div>

      {items.length > 1 && (
        <div className="testimonial-card__dots">
          {items.map((t, index) => (
            <button
              key={t.id}
              type="button"
              className={`testimonial-card__dot${index === activeIndex ? " testimonial-card__dot--active" : ""}`}
              onClick={() => setActiveIndex(index)}
              aria-label={`Show testimonial ${index + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
