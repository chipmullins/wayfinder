import { MapExplorer } from "@/components/map/MapExplorer";
import { FullScreen } from "@/components/Screen";

export default function GuestMap() {
  return (
    <FullScreen title="World map">
      <MapExplorer />
    </FullScreen>
  );
}
