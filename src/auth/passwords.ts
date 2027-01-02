import argon2 from 'argon2';
import { BLOCKED_PASSWORDS } from './blockedPasswords.ts';

// WHY Argon2id: it is slow and needs memory (19 MiB per hash) on purpose. One sign-up
// doesn't notice, but guessing millions of passwords from a stolen table gets expensive.
// These numbers are OWASP's recommended minimum.
const ARGON = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

// argon2 adds a random salt and stores it, with the settings, inside the returned string.
// So two users with the same password get different hashes, and no salt column is needed.
export const hashPassword = (password: string) => argon2.hash(password, ARGON);

// WHY a fake hash: if an unknown email skipped the slow check, the faster answer would
// reveal which emails have accounts. Same ARGON settings, so it takes the same time.
const DUMMY_HASH = await hashPassword('no user has this password');

// Pass undefined when the user doesn't exist: the same work is done, and the answer is false.
export const verifyPassword = async (hash: string | undefined, password: string) => {
    const matches = await argon2.verify(hash ?? DUMMY_HASH, password); // the hash goes first
    return hash !== undefined && matches;
};

export const MIN_PASSWORD_LENGTH = 15;
export const MAX_PASSWORD_LENGTH = 128;

// WHY length and not "one capital, one symbol": character rules lead to "Password1!",
// while length really does make guessing harder. The maximum limits hashing work.
// WHY [...password]: it counts an emoji as 1 character; .length would count it as 2.
export const isAcceptableLength = (password: string) => {
    const length = [...password].length;
    return length >= MIN_PASSWORD_LENGTH && length <= MAX_PASSWORD_LENGTH;
};

export const isBlockedPassword = (password: string) => BLOCKED_PASSWORDS.has(password.toLowerCase());
