/** Whole years between a YYYY-MM-DD date of birth and today, or undefined if the date isn't real or is in the future. */
export function ageOn(dateOfBirth: string, today: Date): number | undefined {
  const [y, m, d] = dateOfBirth.split("-").map(Number);
  if (!y || !m || !d) return undefined;
  const dob = new Date(Date.UTC(y, m - 1, d));
  if (dob.getUTCFullYear() !== y || dob.getUTCMonth() !== m - 1 || dob.getUTCDate() !== d) return undefined;
  if (dob > today) return undefined;
  let age = today.getUTCFullYear() - y;
  const birthdayPassed = today.getUTCMonth() + 1 > m || (today.getUTCMonth() + 1 === m && today.getUTCDate() >= d);
  if (!birthdayPassed) age -= 1;
  return age;
}
