export const reservationStates = ["HELD", "PAYMENT_PENDING", "PAID_PENDING_REVIEW", "ACTIVE", "EXPIRED", "CANCELLED", "REFUNDED"] as const;
export type ReservationState = (typeof reservationStates)[number];
/** AVAILABLE is the absence of a blocking row, so it is never stored. */
export const blockingStates: ReservationState[] = ["HELD", "PAYMENT_PENDING", "PAID_PENDING_REVIEW", "ACTIVE"];

/** Mirrored by the reservations_guard trigger in db/migrations/0001_init.sql. */
export const transitions: Record<ReservationState, ReservationState[]> = {
  HELD: ["PAYMENT_PENDING", "CANCELLED"],
  PAYMENT_PENDING: ["PAID_PENDING_REVIEW", "HELD", "CANCELLED"],
  PAID_PENDING_REVIEW: ["ACTIVE", "CANCELLED", "REFUNDED", "EXPIRED"],
  ACTIVE: ["EXPIRED", "CANCELLED", "REFUNDED", "PAID_PENDING_REVIEW"],
  EXPIRED: ["ACTIVE", "REFUNDED"],
  // A payment that settles after we released the hold can restore the reservation, only if the slot is still free.
  CANCELLED: ["PAID_PENDING_REVIEW", "REFUNDED"],
  REFUNDED: [],
};
export const canTransition = (from: ReservationState, to: ReservationState) => transitions[from].includes(to);
