import { randomBytes, scryptSync } from "node:crypto";

if (!process.stdin.isTTY) {
  process.stderr.write("Run this script in an interactive terminal.\n");
  process.exit(1);
}

process.stdout.write("Initial admin password (minimum 12 characters): ");
process.stdin.setRawMode(true);
process.stdin.resume();
process.stdin.setEncoding("utf8");

let password = "";
process.stdin.on("data", (chunk) => {
  for (const character of chunk) {
    if (character === "\r" || character === "\n") {
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write("\n");
      if (password.length < 12 || password.length > 256) {
        process.stderr.write("Password must be between 12 and 256 characters.\n");
        process.exit(1);
      }
      const salt = randomBytes(16).toString("hex");
      const hash = scryptSync(password, salt, 64).toString("hex");
      process.stdout.write(`ADMIN_PASSWORD_HASH=scrypt$${salt}$${hash}\n`);
      password = "";
      process.exit(0);
    }
    if (character === "\u0003") process.exit(1);
    if (character === "\u007f" || character === "\b") password = password.slice(0, -1);
    else if (password.length < 256) password += character;
  }
});
