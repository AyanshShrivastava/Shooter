import fs from 'fs';
import path from 'path';

export type ReferenceImageCategory =
  | 'Vehicles'
  | 'Weapons & Character'
  | 'Street & Arena Props'
  | 'Trees & Biomes';

export interface ReferenceImageEntry {
  id: string;
  label: string;
  category: ReferenceImageCategory;
  sourceFile: string;
  downloadName: string;
  targetGlb: string;
}

export const REFERENCE_IMAGES: ReferenceImageEntry[] = [
  // Vehicles (4)
  {
    id: 'sedan_car',
    label: 'Sedan Car',
    category: 'Vehicles',
    sourceFile: 'sedan_car_1797072409441.jpg',
    downloadName: 'sedan_car.jpg',
    targetGlb: 'sedan_car.glb',
  },
  {
    id: 'pickup_truck',
    label: 'Pickup Truck',
    category: 'Vehicles',
    sourceFile: 'pickup_truck_1797072409663.jpg',
    downloadName: 'pickup_truck.jpg',
    targetGlb: 'pickup_truck.glb',
  },
  {
    id: 'cargo_van',
    label: 'Cargo Van',
    category: 'Vehicles',
    sourceFile: 'cargo_van_1797072411486.jpg',
    downloadName: 'cargo_van.jpg',
    targetGlb: 'cargo_van.glb',
  },
  {
    id: 'police_cruiser',
    label: 'Police Cruiser',
    category: 'Vehicles',
    sourceFile: 'police_cruiser_1797072412682.jpg',
    downloadName: 'police_cruiser.jpg',
    targetGlb: 'police_cruiser.glb',
  },

  // Weapons & Character (4)
  {
    id: 'pulse_carbine',
    label: 'Pulse Carbine',
    category: 'Weapons & Character',
    sourceFile: 'pulse_carbine_1797072412782.jpg',
    downloadName: 'pulse_carbine.jpg',
    targetGlb: 'pulse_carbine.glb',
  },
  {
    id: 'scatter_gun',
    label: 'Scatter Gun',
    category: 'Weapons & Character',
    sourceFile: 'scatter_gun_1797072413762.jpg',
    downloadName: 'scatter_gun.jpg',
    targetGlb: 'scatter_gun.glb',
  },
  {
    id: 'frag_launcher',
    label: 'Frag Launcher',
    category: 'Weapons & Character',
    sourceFile: 'frag_launcher_1797072413616.jpg',
    downloadName: 'frag_launcher.jpg',
    targetGlb: 'frag_launcher.glb',
  },
  {
    id: 'armored_operative',
    label: 'Armored Operative',
    category: 'Weapons & Character',
    sourceFile: 'armored_operative_1797072413593.jpg',
    downloadName: 'armored_operative.jpg',
    targetGlb: 'armored_operative.glb',
  },

  // Street & Arena Props (12)
  {
    id: 'shipping_container',
    label: 'Shipping Container',
    category: 'Street & Arena Props',
    sourceFile: 'shipping_container_1797072413900.jpg',
    downloadName: 'shipping_container.jpg',
    targetGlb: 'shipping_container.glb',
  },
  {
    id: 'gas_pump',
    label: 'Gas Pump',
    category: 'Street & Arena Props',
    sourceFile: 'gas_pump_1797072414930.jpg',
    downloadName: 'gas_pump.jpg',
    targetGlb: 'gas_pump.glb',
  },
  {
    id: 'bus_shelter',
    label: 'Bus Shelter',
    category: 'Street & Arena Props',
    sourceFile: 'bus_shelter_1797072414583.jpg',
    downloadName: 'bus_shelter.jpg',
    targetGlb: 'bus_shelter.glb',
  },
  {
    id: 'jump_pad',
    label: 'Jump Pad',
    category: 'Street & Arena Props',
    sourceFile: 'jump_pad_1797072414476.jpg',
    downloadName: 'jump_pad.jpg',
    targetGlb: 'jump_pad.glb',
  },
  {
    id: 'streetlamp_post',
    label: 'Streetlamp Post',
    category: 'Street & Arena Props',
    sourceFile: 'streetlamp_post_1797072430165.jpg',
    downloadName: 'streetlamp_post.jpg',
    targetGlb: 'streetlamp_post.glb',
  },
  {
    id: 'traffic_light',
    label: 'Traffic Light',
    category: 'Street & Arena Props',
    sourceFile: 'traffic_light_1797072430926.jpg',
    downloadName: 'traffic_light.jpg',
    targetGlb: 'traffic_light.glb',
  },
  {
    id: 'road_billboard',
    label: 'Road Billboard',
    category: 'Street & Arena Props',
    sourceFile: 'road_billboard_1797072431289.jpg',
    downloadName: 'road_billboard.jpg',
    targetGlb: 'road_billboard.glb',
  },
  {
    id: 'rooftop_hvac',
    label: 'Rooftop HVAC',
    category: 'Street & Arena Props',
    sourceFile: 'rooftop_hvac_1797072432587.jpg',
    downloadName: 'rooftop_hvac.jpg',
    targetGlb: 'rooftop_hvac.glb',
  },
  {
    id: 'radar_dish',
    label: 'Radar Dish',
    category: 'Street & Arena Props',
    sourceFile: 'radar_dish_1797072434219.jpg',
    downloadName: 'radar_dish.jpg',
    targetGlb: 'radar_dish.glb',
  },
  {
    id: 'cyber_crate',
    label: 'Cyber Crate',
    category: 'Street & Arena Props',
    sourceFile: 'cyber_crate_1797072434426.jpg',
    downloadName: 'cyber_crate.jpg',
    targetGlb: 'cyber_crate.glb',
  },
  {
    id: 'jersey_barrier',
    label: 'Jersey Barrier',
    category: 'Street & Arena Props',
    sourceFile: 'jersey_barrier_1797072433742.jpg',
    downloadName: 'jersey_barrier.jpg',
    targetGlb: 'jersey_barrier.glb',
  },
  {
    id: 'chainlink_fence',
    label: 'Chainlink Fence',
    category: 'Street & Arena Props',
    sourceFile: 'chainlink_fence_1797072434169.jpg',
    downloadName: 'chainlink_fence.jpg',
    targetGlb: 'chainlink_fence.glb',
  },

  // Trees & Biomes (8)
  {
    id: 'oak_tree',
    label: 'Oak Tree',
    category: 'Trees & Biomes',
    sourceFile: 'oak_tree_1797072433735.jpg',
    downloadName: 'oak_tree.jpg',
    targetGlb: 'oak_tree.glb',
  },
  {
    id: 'pine_tree',
    label: 'Pine Tree',
    category: 'Trees & Biomes',
    sourceFile: 'pine_tree_1797072435279.jpg',
    downloadName: 'pine_tree.jpg',
    targetGlb: 'pine_tree.glb',
  },
  {
    id: 'palm_tree',
    label: 'Palm Tree',
    category: 'Trees & Biomes',
    sourceFile: 'palm_tree_1797072435911.jpg',
    downloadName: 'palm_tree.jpg',
    targetGlb: 'palm_tree.glb',
  },
  {
    id: 'maple_tree',
    label: 'Maple Tree',
    category: 'Trees & Biomes',
    sourceFile: 'maple_tree_1797072436157.jpg',
    downloadName: 'maple_tree.jpg',
    targetGlb: 'maple_tree.glb',
  },
  {
    id: 'saguaro_cactus',
    label: 'Saguaro Cactus',
    category: 'Trees & Biomes',
    sourceFile: 'saguaro_cactus_1797072436365.jpg',
    downloadName: 'saguaro_cactus.jpg',
    targetGlb: 'saguaro_cactus.glb',
  },
  {
    id: 'sandstone_pillar',
    label: 'Sandstone Pillar',
    category: 'Trees & Biomes',
    sourceFile: 'sandstone_pillar_1797072438554.jpg',
    downloadName: 'sandstone_pillar.jpg',
    targetGlb: 'sandstone_pillar.glb',
  },
  {
    id: 'torii_lantern',
    label: 'Torii Lantern',
    category: 'Trees & Biomes',
    sourceFile: 'torii_lantern_1797072437848.jpg',
    downloadName: 'torii_lantern.jpg',
    targetGlb: 'torii_lantern.glb',
  },
  {
    id: 'ice_crystal_spire',
    label: 'Ice Crystal Spire',
    category: 'Trees & Biomes',
    sourceFile: 'ice_crystal_spire_1797072437173.jpg',
    downloadName: 'ice_crystal_spire.jpg',
    targetGlb: 'ice_crystal_spire.glb',
  },
];

const IMAGES_DIR = path.resolve(process.cwd(), 'src', 'assets', 'images');

const BY_ID_OR_FILE = new Map<string, ReferenceImageEntry>();
for (const entry of REFERENCE_IMAGES) {
  BY_ID_OR_FILE.set(entry.id, entry);
  BY_ID_OR_FILE.set(entry.sourceFile, entry);
  BY_ID_OR_FILE.set(entry.downloadName, entry);
}

export function resolveReferenceImage(
  key: string,
): { entry: ReferenceImageEntry; absPath: string } | null {
  const entry = BY_ID_OR_FILE.get(key);
  if (!entry) return null;
  const absPath = path.join(IMAGES_DIR, entry.sourceFile);
  if (!fs.existsSync(absPath)) return null;
  return { entry, absPath };
}

export function listAvailableReferenceImages(): ReferenceImageEntry[] {
  return REFERENCE_IMAGES.filter((entry) =>
    fs.existsSync(path.join(IMAGES_DIR, entry.sourceFile)),
  );
}

// Standard CRC32 table for valid Store (method 0) ZIP generation
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function buildReferenceImagesZip(): Buffer {
  const entries = listAvailableReferenceImages();
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const absPath = path.join(IMAGES_DIR, entry.sourceFile);
    const data = fs.readFileSync(absPath);
    const nameBuf = Buffer.from(entry.downloadName, 'utf8');
    const crc = crc32(data);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // Local file header signature
    localHeader.writeUInt16LE(20, 4); // Version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(0, 8); // Compression: Store (0)
    localHeader.writeUInt16LE(0, 10); // Mod time
    localHeader.writeUInt16LE(0x5421, 12); // Mod date
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(data.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // Extra length

    localParts.push(localHeader, nameBuf, data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // Central directory signature
    centralHeader.writeUInt16LE(20, 4); // Version made by
    centralHeader.writeUInt16LE(20, 6); // Version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(0, 10); // Store (0)
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0x5421, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(data.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + data.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // End of central directory signature
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}
