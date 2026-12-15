import { useTranslation } from "react-i18next";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { createBooking } from "../api/bookings";
import { ApiError } from "../api/apiError";
import type { Listing, CancellationPolicy } from "../api/types";
import { getAvailability, type UnavailableRange } from "../api/calendar";
import { POLICY_LABEL, POLICY_TEXT } from "./policy";
import "./BookingPanel.css";

interface BookingPanelProps {
  listing: Listing;
}

const NON_BOOKING_ROLES = ["landlord", "agent", "hotel_manager", "institution", "real_estate", "tourism_operator"];

function nightsBetween(checkIn: string, checkOut: string): number {
  const inDate = new Date(checkIn);
  const outDate = new Date(checkOut);
  const diff = (outDate.getTime() - inDate.getTime()) / (1000 * 60 * 60 * 24);
  return Math.max(0, Math.round(diff));
}

export function BookingPanel({ listing }: BookingPanelProps) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const cannotBook = user ? NON_BOOKING_ROLES.includes(user.role) : false;

  const hasRoomTypes = listing.type === "hotel" && (listing.roomTypes?.length ?? 0) > 0;
  const usesDates = listing.type === "hotel" || listing.type === "hostel" || listing.type === "rental";

  const [selectedRoomTypeId, setSelectedRoomTypeId] = useState(listing.roomTypes?.[0]?.id ?? "");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const isTourism = listing.type === "tourism";
  const [visitDate, setVisitDate] = useState("");
  const [guests, setGuests] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [unavailable, setUnavailable] = useState<UnavailableRange[]>([]);
  const [policy, setPolicy] = useState<CancellationPolicy | null>(listing.cancellationPolicy ?? null);

  useEffect(() => {
    if (!usesDates) return;
    let gone = false;
    getAvailability(listing.id)
      .then((a) => { if (!gone) { setUnavailable(Array.isArray(a?.unavailable) ? a.unavailable : []); setPolicy(a?.cancellationPolicy ?? null); } })
      .catch(() => {});
    return () => { gone = true; };
  }, [listing.id, usesDates]);

  const day = (v: string) => v.slice(0, 10);
  const clash = useMemo(() => {
    if (!checkIn || !checkOut) return false;
    // Stay covers nights checkIn .. checkOut-1; ranges are inclusive of both ends.
    const lastNight = new Date(new Date(checkOut).getTime() - 86400000).toISOString().slice(0, 10);
    return unavailable.some((r) => day(r.from) <= lastNight && day(r.to) >= checkIn);
  }, [checkIn, checkOut, unavailable]);

  const selectedRoomType = listing.roomTypes?.find((rt) => rt.id === selectedRoomTypeId);
  const unitPrice = selectedRoomType ? parseFloat(selectedRoomType.pricePerNight) : parseFloat(listing.price);

  const nights = useMemo(() => {
    if (!usesDates || !checkIn || !checkOut) return listing.type === "hotel" ? 0 : 1;
    return nightsBetween(checkIn, checkOut) || 0;
  }, [checkIn, checkOut, usesDates, listing.type]);

  const total = listing.type === "hotel" ? unitPrice * Math.max(nights, 0) : isTourism ? unitPrice * Math.max(guests, 1) : unitPrice;
  const canSubmit = listing.type !== "hotel" || (checkIn && checkOut && nights > 0);

  async function handleBook() {
    setError(null);
    setSuccessMessage(null);

    if (cannotBook) {
      setError("Landlord, agent, and hotel manager accounts can't book listings.");
      return;
    }

    if (!user) {
      navigate("/login", { state: { redirectTo: location.pathname } });
      return;
    }

    if (clash) {
      setError("Those dates aren't available. Please pick other dates.");
      return;
    }

    if (usesDates && listing.type === "hotel" && (!checkIn || !checkOut)) {
      setError("Select both check-in and check-out dates.");
      return;
    }

    setIsSubmitting(true);
    try {
      const booking = await createBooking({
        listingId: listing.id,
        roomTypeId: hasRoomTypes ? selectedRoomTypeId : undefined,
        checkIn: usesDates && checkIn ? checkIn : undefined,
        checkOut: usesDates && checkOut ? checkOut : undefined,
        ...(isTourism ? { guests: Math.max(guests, 1), ...(visitDate ? { checkIn: visitDate } : {}) } : {}),
        totalAmount: total,
        currency: listing.currency,
      });
      setSuccessMessage(
        `Booking request sent, status: ${booking.status}. The listing owner will confirm shortly.`
      );
    } catch (err) {
      // A 409 here is the backend's double-booking conflict check -
      // its message is already specific and user-facing, so just show it.
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="booking-panel">
      <p className="booking-panel__price">
        {listing.currency} {unitPrice.toLocaleString()}
        {listing.type === "hotel" && <span> {t("booking.perNight")}</span>}
        {listing.type === "rental" && <span> {t("booking.perMonth")}</span>}
        {isTourism && <span> per person</span>}
      </p>
      {listing.priceNegotiable && <p className="booking-panel__negotiable">{t("booking.negotiable")}</p>}

      {cannotBook ? (
        <p className="booking-panel__hint booking-panel__hint--notice">
          Landlord, agent, and hotel manager accounts can't book listings, bookings are made by
          seekers. Log in with a seeker account to book.
        </p>
      ) : (
        <>
          {hasRoomTypes && (
        <div className="booking-panel__field">
          <label>{t("booking.roomType")}</label>
          <select value={selectedRoomTypeId} onChange={(e) => setSelectedRoomTypeId(e.target.value)}>
            {listing.roomTypes!.map((rt) => (
              <option key={rt.id} value={rt.id}>
                {rt.name}, {listing.currency} {parseFloat(rt.pricePerNight).toLocaleString()}/night
              </option>
            ))}
          </select>
        </div>
      )}

      {usesDates && (
        <div className="booking-panel__dates">
          <div className="booking-panel__field">
            <label>{t("booking.checkIn")}</label>
            <input type="date" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
          </div>
          <div className="booking-panel__field">
            <label>{t("booking.checkOut")}</label>
            <input type="date" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
          </div>
        </div>
      )}

      {isTourism && (
        <div className="booking-panel__dates">
          <div className="booking-panel__field">
            <label>Visit date</label>
            <input type="date" value={visitDate} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setVisitDate(e.target.value)} />
          </div>
          <div className="booking-panel__field">
            <label>Guests</label>
            <input type="number" min={1} max={listing.tourismDetails?.maxGuests ?? 100} value={guests}
              onChange={(e) => setGuests(Math.max(1, Math.floor(Number(e.target.value) || 1)))} />
          </div>
        </div>
      )}
      {isTourism && guests > 1 && (
        <p className="booking-panel__breakdown">{listing.currency} {unitPrice.toLocaleString()} × {guests} guests</p>
      )}

      {listing.type === "hotel" && nights > 0 && (
        <p className="booking-panel__breakdown">
          {listing.currency} {unitPrice.toLocaleString()} × {nights} night{nights > 1 ? "s" : ""}
        </p>
      )}

      {usesDates && unavailable.length > 0 && (
        <div className="booking-panel__taken">
          <p>Not available on these dates:</p>
          <ul>
            {unavailable.slice(0, 6).map((r, i) => (
              <li key={i}>
                {new Date(r.from).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                {day(r.from) !== day(r.to) && ` to ${new Date(r.to).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`}
              </li>
            ))}
          </ul>
        </div>
      )}
      {clash && <div className="booking-panel__error">Those dates overlap a period that isn't available.</div>}

      <div className="booking-panel__total">
        <span>{t("booking.total")}</span>
        <span>
          {listing.currency} {total.toLocaleString()}
        </span>
      </div>

      {error && <div className="booking-panel__error">{error}</div>}
      {successMessage && <div className="booking-panel__success">{successMessage}</div>}

      <button
        className="booking-panel__submit"
        type="button"
        onClick={handleBook}
        disabled={isSubmitting || !canSubmit || !!successMessage || clash}
      >
        {isSubmitting
          ? "Sending request…"
          : listing.type === "sale"
          ? "Request Viewing"
          : t("booking.bookNow")}
      </button>

      {usesDates && policy && (
        <p className="booking-panel__hint">
          <strong>{POLICY_LABEL[policy]} cancellation.</strong> {POLICY_TEXT[policy]}
        </p>
      )}

      {!user && <p className="booking-panel__hint">You'll be asked to log in before confirming.</p>}
        </>
      )}
    </div>
  );
}
