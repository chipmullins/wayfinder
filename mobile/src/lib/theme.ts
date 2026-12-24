export const colors = {
  paper: "#eeb163",
  card: "#fffcf5",
  well: "#f8efdf",
  line: "#ecdfc8",
  edge: "#c9b291",
  ink: "#33241c",
  dark: "#26150e",
  soft: "#6a564a",
  red: "#8e2a1e",
  stroke: "#b5432d",
  gold: "#855a0c",
  green: "#1f7a3a",
  violet: "#6b41bd",
  plum: "#5e2433",
  bad: "#a02c17",
  ribbon: "#fff3d6",
} as const;

export const fonts = {
  title: "Alegreya_700Bold",
  body: "AlegreyaSans_400Regular",
  medium: "AlegreyaSans_500Medium",
  bold: "AlegreyaSans_700Bold",
} as const;

const rarities: Record<string, string> = {
  junk: "#6e675d",
  basic: "#5e574d",
  fine: "#2f6fa8",
  masterwork: "#237a14",
  rare: "#7a6100",
  exotic: "#a05500",
  ascended: "#c0145e",
  legendary: "#6a2fc0",
};
export const rarityColor = (rarity: string) => rarities[rarity.toLowerCase()] ?? rarities.basic!;

/** Two washes for backgrounds and two inks for text, sampled from each release's logo. */
export interface ReleaseColors {
  wash: string;
  wash2: string;
  ink: string;
  strong: string;
}
const release = (wash: string, wash2: string, ink: string, strong: string): ReleaseColors => ({
  wash,
  wash2,
  ink,
  strong,
});
const releases: Record<string, ReleaseColors> = {
  "World bosses": release("201,73,8", "154,19,4", "#6a0a03", "#a82a0c"),
  "Core Tyria": release("178,116,84", "142,60,34", "#5c2a16", "#934a2a"),
  "Heart of Thorns": release("164,196,62", "92,140,40", "#2f5416", "#55781a"),
  "Path of Fire": release("228,110,160", "169,2,103", "#6b0653", "#ad055b"),
  "Living World Season 4": release("240,140,212", "124,38,154", "#581885", "#9c3596"),
  "The Icebrood Saga": release("121,189,234", "130,117,200", "#3c4ca2", "#3670b8"),
  "End of Dragons": release("104,214,200", "16,134,142", "#0a5a63", "#0f7d7c"),
  "Secrets of the Obscure": release("226,190,92", "176,132,65", "#6d4c14", "#8f6820"),
  "Janthir Wilds": release("81,160,198", "36,53,117", "#243575", "#336a96"),
  "Visions of Eternity": release("252,166,37", "184,74,126", "#9a3568", "#b8482a"),
};
const other = release("168,160,146", "104,100,96", "#403c38", "#6a6259");
export const releaseColors = (group: string) => releases[group] ?? other;
