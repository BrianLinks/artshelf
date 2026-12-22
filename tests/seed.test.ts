import request from "supertest";
import { describe, expect, it } from "vitest";
import { LocalStorage } from "../src/assets/storage.js";
import { verifyLedger } from "../src/ledger/ledger.js";
import { DEMO_PASSWORD, seedDemoData } from "../src/seed/demo.js";
import { makeTestApp } from "./helpers.js";

describe("demo data", () => {
  it("fills an empty database with a working marketplace", async () => {
    const ctx = makeTestApp();
    const summary = await seedDemoData(ctx.db, new LocalStorage(ctx.uploadDir), ctx.config);
    expect(summary).toMatchObject({ created: true, listings: 17, orders: 5, reviews: 4, requests: 1, password: DEMO_PASSWORD });
    expect(summary.accounts).toHaveLength(8);

    const browse = await request(ctx.app).get("/api/listings?limit=50");
    expect(browse.body.total).toBe(17);
    for (const listing of browse.body.listings) {
      expect(listing.licenses.length).toBeGreaterThan(0);
      if (listing.asset.mime.startsWith("image/")) {
        expect(listing.asset.previewUrl).toBeTruthy();
        expect(listing.asset.palette.length).toBeGreaterThan(0);
      } else {
        // audio and video files have no picture to preview or analyze
        expect(listing.asset.previewUrl).toBeNull();
        expect(listing.asset.palette).toEqual([]);
      }
    }

    const premium = await request(ctx.app).get("/api/artists?tier=premium");
    expect(premium.body.artists).toHaveLength(2);
  });

  it("creates accounts that can sign in with the demo password", async () => {
    const ctx = makeTestApp();
    await seedDemoData(ctx.db, new LocalStorage(ctx.uploadDir), ctx.config);
    for (const email of ["ada@demo.artshelf.test", "lena@demo.artshelf.test", "mod@demo.artshelf.test", "admin@demo.artshelf.test"]) {
      const response = await request(ctx.app).post("/api/auth/login").send({ email, password: DEMO_PASSWORD });
      expect(response.status).toBe(200);
    }
  });

  it("produces sales, reviews, a wallet history and a request with proposals", async () => {
    const ctx = makeTestApp();
    await seedDemoData(ctx.db, new LocalStorage(ctx.uploadDir), ctx.config);

    const dragon = (await request(ctx.app).get("/api/search?q=crimson+dragon")).body.listings[0];
    expect(dragon.title).toBe("Crimson Dragon");
    expect(dragon.rating).toMatchObject({ count: 2, average: 4.5 });

    const ada = request.agent(ctx.app);
    await ada.post("/api/auth/login").send({ email: "ada@demo.artshelf.test", password: DEMO_PASSWORD });
    const wallet = await ada.get("/api/wallet");
    expect(wallet.body.balanceCents).toBe(1_000_000 - 112_500 - 87_500 - 30_000);

    const board = await request(ctx.app).get("/api/requests");
    expect(board.body.total).toBe(1);
    expect(board.body.requests[0]).toMatchObject({ status: "proposed", proposalCount: 2 });

    expect(verifyLedger(ctx.db)).toMatchObject({ ok: true, problems: [] });
  });

  it("leaves existing data alone when run twice", async () => {
    const ctx = makeTestApp();
    const storage = new LocalStorage(ctx.uploadDir);
    await seedDemoData(ctx.db, storage, ctx.config);
    const again = await seedDemoData(ctx.db, storage, ctx.config);
    expect(again.created).toBe(false);
    expect(again.listings).toBe(0);
    expect(ctx.db.prepare("SELECT COUNT(*) AS n FROM users").get()).toEqual({ n: 8 });
    expect(ctx.db.prepare("SELECT COUNT(*) AS n FROM listings").get()).toEqual({ n: 17 });
  });

  it("uses a password of your choice", async () => {
    const ctx = makeTestApp();
    await seedDemoData(ctx.db, new LocalStorage(ctx.uploadDir), ctx.config, "another-long-password");
    const response = await request(ctx.app).post("/api/auth/login").send({ email: "ada@demo.artshelf.test", password: "another-long-password" });
    expect(response.status).toBe(200);
    expect((await request(ctx.app).post("/api/auth/login").send({ email: "ada@demo.artshelf.test", password: DEMO_PASSWORD })).status).toBe(401);
  });
});

describe("demo data in every category", () => {
  it("leaves no category page empty", async () => {
    const ctx = makeTestApp();
    await seedDemoData(ctx.db, new LocalStorage(ctx.uploadDir), ctx.config);
    const categories = (await request(ctx.app).get("/api/categories")).body.categories as { slug: string }[];
    expect(categories).toHaveLength(8);
    for (const category of categories) {
      const response = await request(ctx.app).get(`/api/listings?category=${category.slug}`);
      expect(response.body.total, category.slug).toBeGreaterThanOrEqual(1);
    }
  });

  it("uses a real audio file and a clearly labelled placeholder video", async () => {
    const ctx = makeTestApp();
    await seedDemoData(ctx.db, new LocalStorage(ctx.uploadDir), ctx.config);
    const rows = ctx.db.prepare("SELECT l.title, a.mime FROM listings l JOIN assets a ON a.id = l.asset_id WHERE a.mime NOT LIKE 'image/%' ORDER BY l.title").all();
    expect(rows).toEqual([
      { title: "Rainy Window Loop", mime: "audio/wav" },
      { title: "Title Card Animation (demo file)", mime: "video/mp4" },
    ]);
    const video = (await request(ctx.app).get("/api/search?q=title+card")).body.listings[0];
    expect(video.description).toMatch(/no footage/i);
  });

  it("tops up an older database that only has some of the demo listings", async () => {
    const ctx = makeTestApp();
    const storage = new LocalStorage(ctx.uploadDir);
    await seedDemoData(ctx.db, storage, ctx.config);
    const added = ["Kitsune Rig Preview", "Low-poly Fox Render", "Moonlit Commute, Chapter 1", "Rainy Window Loop", "Title Card Animation (demo file)"];
    ctx.db.prepare(`DELETE FROM listings WHERE title IN (${added.map(() => "?").join(",")})`).run(...added);
    ctx.db.prepare("DELETE FROM assets WHERE id NOT IN (SELECT asset_id FROM listings)").run();
    expect(ctx.db.prepare("SELECT COUNT(*) AS n FROM listings").get()).toEqual({ n: 12 });

    const summary = await seedDemoData(ctx.db, storage, ctx.config);
    expect(summary).toMatchObject({ created: false, listings: 5 });
    expect(ctx.db.prepare("SELECT COUNT(*) AS n FROM listings WHERE status = 'published'").get()).toEqual({ n: 17 });
    expect(ctx.db.prepare("SELECT COUNT(*) AS n FROM users").get()).toEqual({ n: 8 });
    expect((await request(ctx.app).get("/api/search?q=rainy")).body.total).toBe(1);
  });
});
