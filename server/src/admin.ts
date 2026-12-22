import { createResetLink } from "./auth/resets.js";
import { db } from "./lib/db.js";

const usage = `Usage:
  npm run admin grant you@example.com        make someone an admin
  npm run admin revoke you@example.com       take the role away
  npm run admin reset-link you@example.com   make a password reset link`;

async function main() {
  const [command, email] = process.argv.slice(2);
  if (!command || !email || !["grant", "revoke", "reset-link"].includes(command)) throw new Error(usage);
  const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user) throw new Error(`Nobody has signed up with ${email}.`);

  if (command === "reset-link") {
    console.log(`${(await createResetLink(user.id)).url}\nWorks once, for 24 hours.`);
    return;
  }
  const isAdmin = command === "grant";
  await db.user.update({ where: { id: user.id }, data: { isAdmin } });
  console.log(`${user.displayName} (${user.email}) ${isAdmin ? "is now" : "is no longer"} an admin.`);
}

try {
  await main();
} catch (err) {
  console.error((err as Error).message);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
