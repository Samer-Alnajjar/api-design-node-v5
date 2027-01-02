import { createHash, randomBytes } from 'node:crypto';

// 32 random bytes = 2^256 possibilities, so nobody can guess one.
// base64url uses only characters that are safe in cookies and URLs.
export const randomToken = () => randomBytes(32).toString('base64url');

// WHY a fast hash is fine here: there is nothing to guess in a long random token.
// NEVER use this for passwords: people pick guessable ones, so those need slow Argon2id.
export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
