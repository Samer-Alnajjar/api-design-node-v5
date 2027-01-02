import { randomUUID } from 'node:crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from '../db/connection.ts';
import { refreshTokens } from '../db/schema.ts';
import { randomToken, sha256 } from './secrets.ts';

// WHY a second token: the access token can't be cancelled, so it only lives 15 minutes.
// The refresh token gets new ones without asking for the password again, and because it
// has a database row, the server can cancel it.
// Every refresh starts a new 7 days, so only 7 days WITHOUT use ends the session.
export const REFRESH_MS = 7 * 24 * 60 * 60 * 1000;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// A login passes only userId and starts a new family. A refresh passes the old familyId.
export const issueRefreshToken = async (
    userId: string, familyId: string = randomUUID(), tx: Tx | typeof db = db,
) => {
    const token = randomToken();
    await tx.insert(refreshTokens).values({
        // WHY only the hash: someone who steals this table still has no working token.
        tokenHash: sha256(token),
        userId,
        familyId,
        expiresAt: new Date(Date.now() + REFRESH_MS),
    });
    return token; // the plain token exists only in the user's cookie
};

// Swaps an old token for a new one. Returns null when the old one is not valid.
export const rotateRefreshToken = (token: string) =>
    // WHY a transaction: "old is used" and "new exists" must both happen, or neither.
    db.transaction(async (tx) => {
        const tokenHash = sha256(token);

        // WHY check and mark in ONE statement: with SELECT then UPDATE, two requests could
        // both see "not used yet" and both get a new token.
        const [row] = await tx
            .update(refreshTokens)
            .set({ usedAt: new Date() })
            .where(and(
                eq(refreshTokens.tokenHash, tokenHash),
                isNull(refreshTokens.usedAt),
                eq(refreshTokens.revoked, false),
                gt(refreshTokens.expiresAt, new Date()),
            ))
            .returning({ userId: refreshTokens.userId, familyId: refreshTokens.familyId });

        if (row) {
            return { userId: row.userId, refreshToken: await issueRefreshToken(row.userId, row.familyId, tx) };
        }

        // Not valid. Find out if it is a token that was already used.
        const [old] = await tx
            .select({ usedAt: refreshTokens.usedAt, familyId: refreshTokens.familyId })
            .from(refreshTokens)
            .where(eq(refreshTokens.tokenHash, tokenHash));

        // WHY end the whole session: a second use means two people may hold this token, and
        // we can't tell which one is the real user. The real user can sign in again.
        if (old?.usedAt) {
            await tx.update(refreshTokens).set({ revoked: true }).where(eq(refreshTokens.familyId, old.familyId));
        }
        return null; // WHY not throw: a throw would roll back the revoke above
    });

// Logout on this device: ends only the family this token belongs to.
export const revokeFamilyByToken = (token: string) =>
    db.transaction(async (tx) => {
        // WHY lock the row ('for update'): if a refresh of this token is running right now,
        // we wait for it to finish. The UPDATE below then also sees the token it created;
        // without the lock, that new token would survive the logout.
        const [row] = await tx
            .select({ familyId: refreshTokens.familyId })
            .from(refreshTokens)
            .where(eq(refreshTokens.tokenHash, sha256(token)))
            .for('update');

        if (row) {
            await tx.update(refreshTokens).set({ revoked: true }).where(eq(refreshTokens.familyId, row.familyId));
        }
    });
