/**
 * Words that depend on the card type, so every screen, pass, email and report says
 * "stamps" for stamp cards and "points" for points cards. Safe on server and client.
 */
export type CardMode = "stamps" | "points";
type Rules = { mode: CardMode | string; stamps_required: number; points_required: number; points_per_visit: number; stamps_per_visit?: number };

export function termsFor(r: Rules) {
  const points = r.mode === "points";
  const ppv = Math.max(1, r.points_per_visit || 1);
  const spv = Math.max(1, r.stamps_per_visit || 1);
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return {
    mode: (points ? "points" : "stamps") as CardMode,
    /** "stamp" / "point" */
    unit: points ? "point" : "stamp",
    /** "stamps" / "points" */
    units: points ? "points" : "stamps",
    Units: points ? "Points" : "Stamps",
    /** How much one visit (one scan, or one +1) gives. */
    perVisit: points ? ppv : spv,
    /** "3 of 10 stamps" / "30 of 100 points" */
    progress: (stamps: number, pts: number) =>
      points ? `${pts} of ${r.points_required} points` : `${stamps} of ${r.stamps_required} stamps`,
    /** Big till confirmation after n visits: "Stamp added" / "2 stamps added" / "20 points added" */
    added: (visits: number) =>
      points ? `${visits * ppv} points added` : visits * spv > 1 ? `${visits * spv} stamps added` : "Stamp added",
    /** Till button for another purchase on the same visit: "Add another stamp" / "Add another 10 points" */
    extra: points ? `Add another ${ppv} points` : spv > 1 ? `Add another ${spv} stamps` : "Add another stamp",
    /** "5 stamps" / "50 points" for an amount of visits */
    amount: (visits: number) => (points ? plural(visits * ppv, "point", "points") : plural(visits * spv, "stamp", "stamps")),
    /** "a stamp" / "points" in sentences like "When do customers get a stamp?" */
    earnVerb: points ? "earn points" : "get a stamp",
    /** How far until the reward: "2 more visits" works for both */
    toGo: (stamps: number, pts: number) => {
      const visits = points ? Math.ceil(Math.max(0, r.points_required - pts) / ppv) : Math.ceil(Math.max(0, r.stamps_required - stamps) / spv);
      return visits;
    },
  };
}
export type Terms = ReturnType<typeof termsFor>;
