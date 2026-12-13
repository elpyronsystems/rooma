// Mirrors the server's password policy so people see the problem before
// submitting. The server still enforces it, and also rejects common,
// personal and breached passwords.
export function passwordProblem(password: string): string | null {
  if (password.length < 10) return "Use at least 10 characters.";
  if (password.length > 128) return "Use at most 128 characters.";
  if (!/[a-z]/.test(password)) return "Include a lowercase letter.";
  if (!/[A-Z]/.test(password)) return "Include an uppercase letter.";
  if (!/\d/.test(password)) return "Include a number.";
  if (!/[^A-Za-z0-9]/.test(password)) return "Include a symbol, for example ! @ # ?";
  return null;
}

export const PASSWORD_HINT =
  "At least 10 characters, with upper and lower case letters, a number and a symbol. Don't use your name or phone number.";
