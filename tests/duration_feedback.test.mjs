// Issue #2: regression tests for duration feedback (0, 120 and 121 minutes)
// plus retests of overlap, blocked room and adjacent intervals (AC1-AC6).
import test from "node:test";
import assert from "node:assert/strict";
import { checkAvailability } from "../src/lib/checkAvailability.ts";

const NOW = 540; // 09:00

function makeRoom(blocked = false) {
  return {
    id: "room-101",
    name: "Room 101",
    building: "Engineering Block",
    capacity: 30,
    blocked,
    bookings: [{ id: "b1", label: "Calculus 201", start: 600, end: 660 }],
  };
}

test("D01 - 0 minutes (12:00-12:00) is rejected as an invalid interval", () => {
  const r = checkAvailability(makeRoom(), 720, 720, NOW);
  assert.equal(r.available, false);
  assert.equal(r.code, "INVALID_TIME");
  assert.match(r.reason, /End time must be later than the start time \(12:00\)/);
});

test("D02 - exactly 120 minutes (12:00-14:00) is available", () => {
  const r = checkAvailability(makeRoom(), 720, 840, NOW);
  assert.equal(r.available, true);
  assert.equal(r.code, "AVAILABLE");
});

test("D03 - 121 minutes (12:00-14:01) is rejected with clear feedback", () => {
  const r = checkAvailability(makeRoom(), 720, 841, NOW);
  assert.equal(r.available, false);
  assert.equal(r.code, "TOO_LONG");
  assert.match(r.reason, /121 minutes/);
  assert.match(r.reason, /1 minute over the 120-minute limit/);
  assert.match(r.reason, /no later than 14:00/);
});

test("D04 - 150 minutes (11:30-14:00) uses the plural form and the right latest end", () => {
  const r = checkAvailability(makeRoom(), 690, 840, NOW);
  assert.equal(r.available, false);
  assert.equal(r.code, "TOO_LONG");
  assert.match(r.reason, /30 minutes over the 120-minute limit/);
  assert.match(r.reason, /no later than 13:30/);
});

test("D05 - overlap with Calculus 201 (10:30-11:30) is still rejected", () => {
  const r = checkAvailability(makeRoom(), 630, 690, NOW);
  assert.equal(r.available, false);
  assert.equal(r.code, "OVERLAP");
});

test("D06 - blocked room is still unavailable", () => {
  const r = checkAvailability(makeRoom(true), 720, 780, NOW);
  assert.equal(r.available, false);
  assert.equal(r.code, "ROOM_BLOCKED");
});

test("D07 - adjacent intervals 09:30-10:00 and 11:00-12:00 stay available", () => {
  assert.equal(checkAvailability(makeRoom(), 570, 600, NOW).code, "AVAILABLE");
  assert.equal(checkAvailability(makeRoom(), 660, 720, NOW).code, "AVAILABLE");
});

test("D08 - existing bookings are unchanged after all checks (open and blocked room)", () => {
  for (const room of [makeRoom(), makeRoom(true)]) {
    const before = structuredClone(room.bookings);
    for (const [s, e] of [[720, 720], [720, 840], [720, 841], [630, 690], [570, 600], [660, 720]]) {
      checkAvailability(room, s, e, NOW);
    }
    assert.deepEqual(room.bookings, before);
  }
});
