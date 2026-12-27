export const sizes = {
  small: [4, 3],
  medium: [5, 4],
  large: [7, 6],
} as const;

export const floors = ['wood', 'tile', 'rug', 'matte'] as const;
export const walls = ['matte', 'brick', 'wood', 'tile'] as const;
export const moods = ['day', 'sunset', 'night'] as const;

export interface Room {
  schemaVersion: 1;
  id: string;
  name: string;
  size: keyof typeof sizes;
  floorTexture: typeof floors[number];
  wallTexture: typeof walls[number];
  floorColor: string;
  wallColor: string;
  lighting: typeof moods[number];
  items: never[];
  updatedAt: string;
}

export function newRoom(): Room {
  return {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name: '',
    size: 'medium',
    floorColor: '#d8a36c',
    floorTexture: 'wood',
    wallColor: '#bed3b0',
    wallTexture: 'matte',
    lighting: 'day',
    items: [],
    updatedAt: '',
  };
}

export function readable(room: Room) {
  const color = /^#[0-9a-f]{6}$/i;
  return room?.schemaVersion === 1 && typeof room.name === 'string' &&
    room.name.trim().length > 0 && room.name.length <= 48 &&
    typeof room.id === 'string' && typeof room.updatedAt === 'string' &&
    Number.isFinite(Date.parse(room.updatedAt)) && Object.hasOwn(sizes, room.size) &&
    floors.includes(room.floorTexture) && walls.includes(room.wallTexture) &&
    moods.includes(room.lighting) && color.test(room.floorColor) && color.test(room.wallColor) &&
    Array.isArray(room.items) && room.items.length === 0;
}
