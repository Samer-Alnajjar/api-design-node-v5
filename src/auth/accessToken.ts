import { SignJWT } from 'jose';
import { env } from '../../env.ts';

// jose works with bytes, not strings.
const SECRET = new TextEncoder().encode(env.JWT_SECRET);

// Who made the token and who it is for. Exported so the code that verifies tokens
// checks the same values and rejects a token that was made for something else.
export const TOKEN_ISSUER = 'habits-api';
export const TOKEN_AUDIENCE = 'habits-web';

// WHY only the user id: a JWT is signed, not encrypted, so anyone holding it can read it.
// WHY no role: a role could change while the token is still valid; read it from the database.
// WHY 15 minutes: the token can't be cancelled, so a short life limits the damage of theft.
export const signAccessToken = (userId: string) =>
    new SignJWT()
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(userId)
        .setIssuer(TOKEN_ISSUER)
        .setAudience(TOKEN_AUDIENCE)
        .setIssuedAt()
        .setExpirationTime('15m')
        .sign(SECRET);
