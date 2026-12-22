import argon2 from "argon2";

// Above the OWASP minimum (19 MiB, 2 passes).
const options = { type: argon2.argon2id, memoryCost: 65_536, timeCost: 3, parallelism: 1 } as const;

export const hashPassword = (password: string) => argon2.hash(password, options);

let decoy: Promise<string> | undefined;

/** With no hash (unknown email) this still does the work, so timing doesn't reveal who has an account. */
export async function checkPassword(hash: string | undefined, attempt: string): Promise<boolean> {
  decoy ??= hashPassword("not a real password");
  const ok = await argon2.verify(hash ?? (await decoy), attempt);
  return hash !== undefined && ok;
}
