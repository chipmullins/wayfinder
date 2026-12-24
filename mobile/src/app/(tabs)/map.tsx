import { MapExplorer } from "@/components/map/MapExplorer";
import { FullScreen } from "@/components/Screen";

export default function Map() {
  return (
    <FullScreen main title="Map">
      <MapExplorer />
    </FullScreen>
  );
}
