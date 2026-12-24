import type { Floor, FloorMap } from "../src/gw2/types.js";

type Point = [number, number];

// Invented areas in roughly the right spots. Neighbours share their corners, so the pieces fit together.
function area(name: string, levels: Point, [left, top]: Point, [right, bottom]: Point, first: number): FloorMap {
  const size = 4;
  const corner = (col: number, row: number): Point => {
    const drift = (n: number) => Math.sin(n * 12.9898 + first) * 90;
    return [
      left + ((right - left) * col) / size + drift(col * 7 + row),
      top + ((bottom - top) * row) / size + drift(col + row * 11),
    ];
  };
  const map: FloorMap = {
    name,
    min_level: levels[0],
    max_level: levels[1],
    points_of_interest: {},
    tasks: {},
    skill_challenges: [],
    mastery_points: [],
    sectors: {},
  };
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const id = first + row * size + col;
      const bounds = [corner(col, row), corner(col + 1, row), corner(col + 1, row + 1), corner(col, row + 1)];
      const at: Point = [(bounds[0]![0] + bounds[2]![0]) / 2, (bounds[0]![1] + bounds[2]![1]) / 2];
      map.sectors[id] = { name: `${name} ${id - first + 1}`, coord: at, bounds };
      const type = ["waypoint", "landmark", "vista"][id % 3]!;
      const link = `[&${Buffer.from([4, id & 255, id >> 8, 0, 0]).toString("base64")}]`;
      map.points_of_interest[id] = {
        type,
        coord: at,
        chat_link: link,
        name: type === "vista" ? undefined : `${name} ${type}`,
      };
      if (id % 5 === 0) map.skill_challenges.push({ coord: [at[0] + 150, at[1] - 150] });
    }
  }
  return map;
}

const queensdale = area("Queensdale", [1, 15], [42624, 28032], [46208, 30464], 240);
queensdale.tasks[1] = { objective: "Help the farmers.", coord: [44100, 29100] };
// The Shadow Behemoth's waypoint, so the event timer has something to show.
queensdale.points_of_interest[246]!.chat_link = "[&BPcAAAA=]";
queensdale.points_of_interest[999] = {
  type: "unlock",
  name: "Caudecus's Manor",
  coord: [46046, 28325],
  chat_link: "[&BMkGAAA=]",
  icon: "https://render.guildwars2.com/file/943538394A94A491C8632FBEF6203C2013443555/102478.png",
};
queensdale.points_of_interest[998] = {
  type: "unlock",
  name: "Mount: Raptor",
  coord: [45000, 29000],
  chat_link: "[&BEgKAAA=]",
};

export const floors: Record<string, Floor> = {
  1: {
    regions: {
      4: {
        name: "Kryta",
        maps: {
          15: queensdale,
          23: area("Kessex Hills", [15, 25], [42112, 30464], [46208, 32512], 300),
          37: area("Arson at the Orphanage", [10, 10], [43008, 26240], [44928, 28032], 400),
        },
      },
    },
  },
  49: {
    regions: {
      12: {
        name: "Crystal Desert",
        maps: { 1210: area("Crystal Oasis", [80, 80], [57256, 42304], [62376, 44864], 2700) },
      },
    },
  },
};

/** A plain green square with a line along two edges, 256 pixels wide. */
export const sampleTile = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9VXVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/2wBDARweHigjKE4rK06kbl1upKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKT/wAARCAEAAQADASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAAAAIB/8QAHhABAAEFAQADAAAAAAAAAAAAAAIBEjJScZEiMVH/xAAWAQEBAQAAAAAAAAAAAAAAAAAAAgP/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCIRjZH40+vxtkdaeEMI8UxSmyOtPCyOtPFAJsjrTwsjrTxQCbI608LI608UAmyOtPCyOtPFAJsjrTwsjrTxQCbI608LI608UAmyOtPCyOtPFAJsjrTwsjrTxQCbI608LI608UAmyOtPCyOtPFAJsjrTwsjrTxQCbI608LI608UAmyOtPCyOtPFAJsjrTwsjrTxQCbI608LI608UAmGEeKTDCPFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmGEeKTDCPFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmGEeKTDCPFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmGEeKTDCPFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmGEeKTDCPFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmGEeKTDCPFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmGEeKTDCPFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmGEeKTDCPFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmGEeKTDCPFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmGEeKTDCPFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmGEeKTDCPFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmGEeKTDCPFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmGEeKTDCPFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmGEeKTDCPFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmGEeKTDCPFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//Z",
  "base64",
);
