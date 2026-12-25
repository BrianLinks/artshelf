import { DomainError } from "../errors.js";
import type { Db } from "../db/connection.js";
import { recordAudit } from "./audit.js";
import { hashPassword } from "./password.js";
import { deleteUserSessions, generateToken, hashToken } from "./sessions.js";
import { findById, setPasswordHash } from "./users.js";

/** How long a reset link works. */
export const RESET_TTL_MINUTES = 60;

/**
 * An admin creates a one-time link for someone who lost their password. Any earlier unused link for that person
 * stops working. Only a hash of the token is stored, so a copy of the database cannot be used to take over accounts.
 */
export function issuePasswordReset(db: Db, adminId: number, userId: number, now: Date = new Date()): { token: string; expiresAt: string } {
  if (!findById(db, userId)) throw new DomainError("not_found", "User not found");
  return db.transaction(() => {
    db.prepare("UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL").run(now.toISOString(), userId);
    const token = generateToken();
    const expiresAt = new Date(now.getTime() + RESET_TTL_MINUTES * 60_000).toISOString();
    db.prepare(
      "INSERT INTO password_resets (user_id, token_hash, created_by_user_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
    ).run(userId, hashToken(token), adminId, now.toISOString(), expiresAt);
    recordAudit(db, { actorUserId: adminId, action: "user.password_reset_issued", targetType: "user", targetId: userId });
    return { token, expiresAt };
  })();
}

/**
 * Sets a new password from a reset link. The link works once, until it expires. All of the person's sessions end, so
 * anyone who held the old password or a stolen session is signed out. Invalid, used and expired links give one answer.
 */
export async function completePasswordReset(db: Db, token: string, newPassword: string, rounds: number, now: Date = new Date()): Promise<void> {
  // Hash before looking at the token so a wrong link costs the same time as a right one.
  const passwordHash = await hashPassword(newPassword, rounds);
  db.transaction(() => {
    const row = db
      .prepare("SELECT id, user_id FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?")
      .get(hashToken(token), now.toISOString()) as { id: number; user_id: number } | undefined;
    if (!row) throw new DomainError("invalid_reset_token", "This reset link is invalid or has expired");
    setPasswordHash(db, row.user_id, passwordHash);
    db.prepare("UPDATE password_resets SET used_at = ? WHERE id = ?").run(now.toISOString(), row.id);
    deleteUserSessions(db, row.user_id);
    recordAudit(db, { actorUserId: row.user_id, action: "user.password_reset_completed", targetType: "user", targetId: row.user_id });
  })();
}
