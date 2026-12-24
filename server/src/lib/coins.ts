/** 12345 → "1g 23s 45c" */
export function coins(copper: number): string {
  const parts = [
    [Math.floor(copper / 10_000), "g"],
    [Math.floor(copper / 100) % 100, "s"],
    [copper % 100, "c"],
  ] as const;
  return (
    parts
      .filter(([amount]) => amount > 0)
      .map(([amount, unit]) => amount.toLocaleString("en-US") + unit)
      .join(" ") || "0c"
  );
}
