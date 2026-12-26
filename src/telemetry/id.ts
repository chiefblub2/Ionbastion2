/** An ID that says nothing about the player or the run. Chance of its own: the seeds of the game never see it. */
export function newId(): string {
  // Pages without https, such as the development server on a phone, have no `randomUUID`.
  if (crypto.randomUUID) return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, "0")).join("");
}
