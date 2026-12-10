/** Accept the documented --ref form and the original positional form. */
export function requestedRef(args: string[]): string | undefined {
  const index = args.indexOf("--ref");
  const explicit = index < 0 ? undefined : args[index + 1];
  if (index >= 0 && (!explicit || explicit.startsWith("--")))
    throw new Error("--ref requires a branch, tag or commit");
  const positional = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--ref");
  if (positional.length > 1 || (explicit && positional.length))
    throw new Error("Specify only one upstream ref");
  return explicit ?? positional[0];
}
