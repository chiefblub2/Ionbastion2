/** Less than this is what adding up steps leaves over, not time. */
const NOTHING = 1e-9;

/**
 * What is left of a wait after `pass` seconds; whoever waits is ready at 0 or below. What a wait ran over stays as a
 * negative rest, so the next one starts with `+=` and is shorter by it: otherwise every interval would be rounded up to
 * whole ticks. Who stays ready has nothing saved up.
 */
export function countDown(left: number, pass: number) {
  if (left <= 0) return 0;
  const rest = left - pass;
  return rest > NOTHING ? rest : Math.min(0, rest);
}
