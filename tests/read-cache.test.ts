import { describe, expect, it } from "vitest";
import type { Repository } from "@/lib/store/repository";
import { withReadCache } from "@/lib/store/cached";

function fakeRepo() {
  let users = [{ id: "a" }];
  let calls = 0;
  let release: (() => void) | null = null;
  const repo = {
    async listUsers() {
      calls++;
      const snapshot = [...users];
      if (release === null) return snapshot;
      await new Promise<void>((r) => { release = r; });
      return snapshot;
    },
    async createUser(u: { id: string }) {
      users = [...users, u];
      return u;
    },
    async getCredentials() {
      calls++;
      return null;
    },
  } as unknown as Repository;
  return { repo, calls: () => calls, hold: () => { release = () => undefined; }, go: () => { const r = release; release = null; r?.(); } };
}

describe("read cache", () => {
  it("serves a repeated read from memory", async () => {
    const f = fakeRepo();
    const r = withReadCache(f.repo);
    await r.listUsers();
    await r.listUsers();
    expect(f.calls()).toBe(1);
  });

  it("forgets everything after a write", async () => {
    const f = fakeRepo();
    const r = withReadCache(f.repo);
    await r.listUsers();
    await r.createUser({ id: "b" } as never);
    expect((await r.listUsers()).length).toBe(2);
    expect(f.calls()).toBe(2);
  });

  it("never caches sign-in lookups", async () => {
    const f = fakeRepo();
    const r = withReadCache(f.repo);
    await r.getCredentials("x");
    await r.getCredentials("x");
    expect(f.calls()).toBe(2);
  });

  it("hands each caller its own array", async () => {
    const f = fakeRepo();
    const r = withReadCache(f.repo);
    const first = await r.listUsers();
    first.push({ id: "junk" } as never);
    expect((await r.listUsers()).length).toBe(1);
  });

  it("does not keep a read that overlapped a write", async () => {
    const f = fakeRepo();
    const r = withReadCache(f.repo);
    f.hold();
    const slow = r.listUsers();
    await Promise.resolve();
    await r.createUser({ id: "b" } as never);
    f.go();
    await slow;
    const after = await r.listUsers();
    expect(after.length).toBe(2);
  });
});
