import { Text } from "./Text";
import { SERVER } from "@/lib/api";
import { Link, WikiLink, openWeb } from "./ui";

export const Disclaimer = ({ color }: { color?: string }) => (
  <Text kind="small" color={color}>
    Mistlog is a free fan project. It isn't affiliated with or endorsed by ArenaNet or NCSOFT. Guild Wars 2, its icons,
    the world map, the desert background and all game content belong to ArenaNet, LLC.
  </Text>
);

export const openPrivacy = () => openWeb(`${SERVER}/privacy`);

export const Credits = () => (
  <>
    <Disclaimer />
    <Text kind="small">
      Event times follow the Guild Wars 2 Wiki's event timers. Mystic Forge recipes and vendor prices come from the wiki
      too.
    </Text>
    <WikiLink title="Event timers">See the wiki's event timers</WikiLink>
    <Text kind="small">
      Mistlog counts which screens get used, to see what's worth working on. It has no ads or outside trackers, and
      doesn't share this with anyone.
    </Text>
    <Link onPress={openPrivacy}>Privacy policy</Link>
  </>
);
