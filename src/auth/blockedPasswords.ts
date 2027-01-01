// Long passwords that are still easy to guess.
// WHY only entries of 15+ characters: shorter ones already fail the length rule.
// WHY lowercase: the check lowercases the input, so "PasswordPassword" is caught too.
// This is a small starting list, not full coverage. A real product should check a large
// list of leaked passwords (e.g. the Have I Been Pwned API).
export const BLOCKED_PASSWORDS: ReadonlySet<string> = new Set([
    // Repeated or extended common passwords
    'passwordpassword',
    'password12345678',
    'password123456789',
    'password1234567890',
    'passwordpassword1',
    'passwordpassword123',
    'mypasswordispassword',
    'thisismypassword',
    'changemechangeme',
    'letmeinletmeinletmein',
    'welcomewelcome1',
    'iloveyouiloveyou',
    'administrator123',

    // Keyboard walks and sequences
    'qwertyuiopasdfghjkl',
    'qwertyuiopasdfghjklzxcvbnm',
    'qwertyuiop123456',
    'qwertyuiop1234567890',
    'qwertyqwertyqwerty',
    '1qaz2wsx3edc4rfv',
    '1q2w3e4r5t6y7u8i9o0p',
    'abcdefghijklmnop',
    'abcdefghijklmnopqrstuvwxyz',
    '123456789012345',
    '1234567890123456',
    '12345678901234567890',
    '123456789123456789',
    '111111111111111',
    '000000000000000',
    'aaaaaaaaaaaaaaa',

    // Well-known example passphrase
    'correcthorsebatterystaple',
    'correct horse battery staple',

    // Words an attacker would try for this app
    'habittrackerhabittracker',
    'habittracker123',
    'habittracker1234',
    'myhabittracker123',
]);
