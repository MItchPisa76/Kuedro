// Level exported from the Unity scene TestNewE (GameObject "Importati").
// cells: cube coordinates of each piece, Unity z flipped for the right-handed three.js space.
// color: the baked Unity colour (gamma space). id 13 = jolly forms.
// Every form of the jolly has the same colour (it is one piece): the yellow of the Unity form L3D1.
import type { Level, RGB } from "./game.js";

export const JOLLY_COLOR: RGB = [0.9028, 0.8841, 0.2878];
export const LEVEL: Level = {
  name: "TestNewE",
  dims: [4, 4, 4],
  pieces: [
    { name: "X", pretty: "X", id: 1, color: [1.0, 0.0, 0.0], cells: [[-1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 0, -1], [1, 0, 0]] },
    { name: "T", pretty: "T", id: 2, color: [0.8991, 0.4972, 0.4037], cells: [[-1, 0, 1], [-1, 0, 0], [-1, 0, -1], [0, 0, 0], [1, 0, 0]] },
    { name: "U", pretty: "U", id: 3, color: [0.5009, 0.2266, 0.6857], cells: [[-1, 0, 1], [-1, 0, -1], [0, 0, 1], [0, 0, 0], [0, 0, -1]] },
    { name: "W", pretty: "W", id: 4, color: [0.7228, 0.2854, 0.4216], cells: [[-1, 0, 0], [-1, 0, -1], [0, 0, 1], [0, 0, 0], [1, 0, 1]] },
    { name: "Z", pretty: "Z", id: 5, color: [0.9072, 0.6968, 0.9838], cells: [[-1, 0, 0], [-1, 0, -1], [0, 0, 0], [1, 0, 1], [1, 0, 0]] },
    { name: "V", pretty: "V", id: 6, color: [0.4664, 0.2053, 0.8779], cells: [[-1, 0, 0], [0, 0, 0], [1, 0, 0], [1, 0, -1], [1, 0, -2]] },
    { name: "N", pretty: "N", id: 7, color: [0.9506, 0.2231, 0.5743], cells: [[-2, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, 0], [1, 0, 1]] },
    { name: "F", pretty: "F", id: 8, color: [0.515, 0.5046, 0.9602], cells: [[-1, 0, 0], [-1, 0, -1], [0, 0, 1], [0, 0, 0], [1, 0, 0]] },
    { name: "Y", pretty: "Y", id: 9, color: [0.4946, 0.7992, 0.3104], cells: [[-1, 0, 0], [0, 0, 0], [0, 0, -1], [1, 0, 0], [2, 0, 0]] },
    { name: "L", pretty: "L", id: 10, color: [0.7306, 0.5458, 0.257], cells: [[-2, 0, 0], [-1, 0, 0], [0, 0, 0], [1, 0, 0], [1, 0, -1]] },
    { name: "P", pretty: "P", id: 11, color: [0.2538, 0.5429, 0.346], cells: [[-1, 0, 0], [-1, 0, -1], [0, 0, 0], [0, 0, -1], [1, 0, 0]] },
    { name: "O", pretty: "O", id: 12, color: [0.0, 0.2, 0.2], cells: [[0, 0, 0], [0, 0, -1], [1, 0, 0], [1, 0, -1]] },
  ],
  jollyForms: [
    { name: "L3D1", color: JOLLY_COLOR, cells: [[0, -1, 1], [1, -1, 1], [0, 0, 1], [0, 0, 0], [0, 0, -1]] },
    { name: "L3D3", color: JOLLY_COLOR, cells: [[1, -1, 1], [0, 0, 1], [0, 0, 0], [0, 0, -1], [1, 0, 1]] },
    { name: "MI", color: JOLLY_COLOR, cells: [[-2, 0, 0], [-1, 0, 0], [0, 0, 0], [1, 0, 0], [2, 0, 0]] },
    { name: "ML", color: JOLLY_COLOR, cells: [[-2, 0, 0], [-1, 0, 0], [0, 0, 0], [1, 0, 0], [1, 0, -1]] },
    { name: "MN", color: JOLLY_COLOR, cells: [[-2, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, 0], [1, 0, 1]] },
    { name: "MP", color: JOLLY_COLOR, cells: [[-1, 0, 0], [-1, 0, -1], [0, 0, 0], [0, 0, -1], [1, 0, 0]] },
    { name: "MU", color: JOLLY_COLOR, cells: [[-1, 0, 1], [-1, 0, -1], [0, 0, 1], [0, 0, 0], [0, 0, -1]] },
    { name: "MV", color: JOLLY_COLOR, cells: [[-1, 0, 0], [0, 0, 0], [1, 0, 0], [1, 0, -1], [1, 0, -2]] },
    { name: "MW", color: JOLLY_COLOR, cells: [[-1, 0, 0], [-1, 0, -1], [0, 0, 1], [0, 0, 0], [1, 0, 1]] },
    { name: "MZ", color: JOLLY_COLOR, cells: [[-1, 0, 0], [-1, 0, -1], [0, 0, 0], [1, 0, 1], [1, 0, 0]] },
    { name: "P3D1", color: JOLLY_COLOR, cells: [[-1, 0, 0], [0, 0, 0], [0, 0, -1], [0, 1, 0], [0, 1, -1]] },
    { name: "U3D2", color: JOLLY_COLOR, cells: [[-1, 0, -1], [0, 0, 1], [0, 0, 0], [0, 0, -1], [0, 1, 1]] },
    { name: "U3D3", color: JOLLY_COLOR, cells: [[-1, 0, 1], [0, 0, 1], [0, 0, 0], [0, 0, -1], [0, 1, -1]] },
    { name: "V3D1", color: JOLLY_COLOR, cells: [[-1, -1, 0], [0, -1, -1], [-1, 0, 0], [0, 0, 0], [0, 0, -1]] },
    { name: "V3D2", color: JOLLY_COLOR, cells: [[-1, -1, 0], [-1, 0, 0], [0, 0, 0], [0, 0, -1], [0, 1, -1]] },
    { name: "W3D1", color: JOLLY_COLOR, cells: [[0, 0, 1], [0, 0, 0], [1, 0, 1], [0, 1, 0], [0, 1, -1]] },
  ],
};
