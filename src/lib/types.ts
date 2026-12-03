export interface Booking {
  id: string;
  label: string;
  start: number; // minutes from midnight
  end: number;
}

export interface Room {
  id: string;
  name: string;
  building: string;
  capacity: number;
  blocked: boolean;
  bookings: Booking[];
}

/**
 * Machine-readable outcome of the deterministic checker.
 * The explanation feature receives only this code, never the booking list.
 */
export type ReasonCode =
  | "AVAILABLE"
  | "INVALID_TIME"
  | "PAST_START"
  | "TOO_LONG"
  | "ROOM_BLOCKED"
  | "OVERLAP";

export interface AvailabilityResult {
  available: boolean;
  reason?: string;
  code: ReasonCode;
}
