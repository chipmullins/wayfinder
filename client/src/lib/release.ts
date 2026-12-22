/** The class that gives an event its release's colours, such as "release-heart-of-thorns". */
export const releaseClass = (group: string) => `release-${group.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
