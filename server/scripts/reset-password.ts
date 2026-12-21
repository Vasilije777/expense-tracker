import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  const newPassword = process.argv[3] ?? process.env.NEW_PASSWORD;

  if (!email || !newPassword) {
    console.error("Upotreba: npx tsx scripts/reset-password.ts 'email' 'nova-lozinka'");
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);

  const updated = await prisma.user.update({
    where: { email },
    data: { passwordHash },
  });

  console.log(`Lozinka je promenjena za: ${updated.email}`);
}

main()
  .catch((err) => {
    console.error("Greška:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
