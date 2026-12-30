import { describe, expect, it } from "vitest";
import { driver, sql } from "@/lib/server/db";
import { hold, releaseHold, sweepHolds } from "@/lib/server/reservations";
import { setSlot } from "@/lib/server/admin";
import { buy, checkout, deliver, orderRow, person, realPg, useDatabase } from "./kit";
useDatabase();
const live = async (s: number) => (await sql(`select count(*)::int n from reservations where second_of_day = $1 and state in ('HELD','PAYMENT_PENDING','PAID_PENDING_REVIEW','ACTIVE')`, [s]))[0].n;
const code = (p: Promise<unknown>) => p.then(() => "ok", (e) => e.code);
describe("one second, many customers", () => {
  it.runIf(realPg)("gives the second to exactly one of 30 simultaneous customers", async () => {
    const people = await Promise.all(Array.from({ length: 30 }, () => person())), r = await Promise.all(people.map((u) => code(hold(u.id, 100))));
    expect(r.filter((x) => x === "ok")).toHaveLength(1); expect(r.filter((x) => x === "held")).toHaveLength(29); expect(await live(100)).toBe(1);
  });
  it.runIf(realPg)("is protected by the unique index even when the function is bypassed", async () => {
    const people = await Promise.all(Array.from({ length: 12 }, () => person())), r = await Promise.allSettled(people.map((u) => sql(`insert into reservations (second_of_day, user_id, state, hold_expires_at, price_minor, currency) values (101,$1,'HELD',now() + interval '1 hour',300,'USD')`, [u.id])));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1); for (const x of r) if (x.status === "rejected") expect(x.reason.code).toBe("23505");
  });
  it.runIf(realPg)("keeps the per-person limit under parallel requests", async () => { const u = await person(), r = await Promise.all(Array.from({ length: 10 }, (_, i) => code(hold(u.id, 200 + i)))); expect(r.filter((x) => x === "ok")).toHaveLength(3); expect(r.filter((x) => x === "too_many_holds")).toHaveLength(7); });
  it.runIf(realPg)("starts one payment when the same person clicks many times", async () => { const u = await person(), r = await Promise.allSettled(Array.from({ length: 6 }, () => checkout(u, 300))); expect(r.some((x) => x.status === "fulfilled")).toBe(true); const paid = r.filter((x) => x.status === "fulfilled").map((x: any) => x.value.orderId); for (const id of new Set(paid)) await deliver(id); expect((await sql(`select count(*)::int n from orders o join reservations r on r.id = o.reservation_id where r.second_of_day = 300 and o.payment_status = 'paid'`))[0].n).toBe(1); expect(await live(300)).toBe(1); });
});
describe("holds", () => {
  it("returns the same hold to the same person", async () => { const u = await person(), a = await hold(u.id, 400), b = await hold(u.id, 400); expect(b.reservationId).toBe(a.reservationId); });
  it("can be released and taken by someone else", async () => { const a = await person(), b = await person(); await hold(a.id, 401); expect(await code(hold(b.id, 401))).toBe("held"); await releaseHold(b.id, 401); expect(await code(hold(b.id, 401))).toBe("held"); await releaseHold(a.id, 401); expect(await code(hold(b.id, 401))).toBe("ok"); });
  it("expires by itself, with and without the sweep", async () => { const a = await person(), b = await person(); for (const s of [402, 403]) { await hold(a.id, s); await sql(`update reservations set hold_expires_at = now() - interval '1 second' where second_of_day = $1`, [s]); } expect(await code(hold(b.id, 402))).toBe("ok"); await sweepHolds(); expect(await live(403)).toBe(0); });
  it("never recycles a second while its payment may still settle", async () => { const a = await person(), b = await person(), c = await checkout(a, 404); await sql(`update reservations set hold_expires_at = now() - interval '1 second' where second_of_day = 404`); expect(await code(hold(b.id, 404))).toBe("held"); await sweepHolds(); expect((await orderRow(c.orderId)).payment_status).toBe("expired"); expect(await code(hold(b.id, 404))).toBe("ok"); });
  it("refuses sold and blocked seconds", async () => { await buy(await person(), 405); expect(await code(hold((await person()).id, 405))).toBe("reserved"); await setSlot(await person("admin"), 406, null, "blocked"); expect(await code(hold((await person()).id, 406))).toBe("blocked"); });
  it("rejects a price the customer has not seen", async () => { await setSlot(await person("admin"), 407, 1234, "open"); expect(await code(checkout(await person(), 407))).toBe("price_changed"); expect((await orderRow((await checkout(await person(), 408)).orderId)).amount_minor).toBe(300); });
});
describe("the database guards itself", () => {
  it("refuses illegal transitions and moves", async () => { const o = await buy(await person(), 500); await expect(sql(`update reservations set state = 'HELD', hold_expires_at = now() where id = $1`, [o.reservation_id])).rejects.toThrow(/Illegal/); await expect(sql(`update reservations set second_of_day = 501 where id = $1`, [o.reservation_id])).rejects.toThrow(/never move/); await expect(sql(`insert into reservations (second_of_day, user_id, state, hold_expires_at, price_minor, currency) select 86400, id, 'HELD', now(), 1, 'USD' from profiles limit 1`)).rejects.toThrow(); });
  it("is running the driver we expect", async () => expect((await driver()).kind).toBe(realPg ? "pg" : "pglite"));
});
