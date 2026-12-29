import type { CatalogId, Category } from './catalog';

export interface CatalogSubgroup {
  label: string;
  items: readonly CatalogId[];
}

export const CATALOG_GROUPS: Record<Category, readonly CatalogSubgroup[]> = {
  doors_windows: [
    {
      label: 'Doors & Archways',
      items: ['door', 'double_door', 'glass_door', 'french_door', 'arched_door', 'arched_glass_door', 'door_archway', 'garage_door'],
    },
    {
      label: 'Openable Windows',
      items: ['window', 'casement_window'],
    },
    {
      label: 'Fixed Windows',
      items: ['arched_window', 'gothic_window', 'round_window', 'oval_window', 'panoramic_window', 'blinds_window'],
    },
    {
      label: 'Curtains & Shutters',
      items: ['curtains_open', 'curtains_closed', 'window_shutter'],
    },
  ],
  plants: [
    {
      label: 'Garden Plots & Pots',
      items: ['garden_plot', 'garden_pot', 'planter_box', 'seedling_tray'],
    },
    {
      label: 'Indoor Plants',
      items: ['plant', 'monstera_plant', 'snake_plant', 'potted_cactus', 'hanging_plant', 'wall_ivy', 'ceramic_vase'],
    },
    {
      label: 'Trees & Flowers',
      items: ['oak_tree', 'pine_tree', 'bamboo_stalks', 'garden_bush', 'flower_patch', 'mushroom_cluster'],
    },
    {
      label: 'Yard & Patio',
      items: ['stepping_stones', 'garden_fence', 'garden_rock', 'wooden_trellis', 'wooden_pergola', 'patio_umbrella', 'striped_awning', 'birdhouse', 'beehive', 'hay_bale'],
    },
  ],
  seating: [
    {
      label: 'Sofas',
      items: ['sofa', 'loveseat_sofa', 'sectional_sofa', 'chaise_sofa'],
    },
    {
      label: 'Armchairs & Loungers',
      items: ['armchair', 'wingback_chair', 'recliner_chair', 'rocking_chair', 'floor_chair'],
    },
    {
      label: 'Chairs',
      items: ['dining_chair', 'office_chair', 'gaming_chair', 'folding_chair', 'cat_chair'],
    },
    {
      label: 'Stools & Benches',
      items: ['bar_stool', 'pedestal_stool', 'ottoman_stool', 'modular_ottoman', 'park_bench'],
    },
  ],
  tables: [
    {
      label: 'Desks & Vanity',
      items: ['desk', 'executive_desk', 'standing_desk', 'l_desk', 'vanity_table'],
    },
    {
      label: 'Dining Tables',
      items: ['dining_table', 'round_table', 'cloth_table', 'picnic_table'],
    },
    {
      label: 'Coffee & Side Tables',
      items: ['coffee_table', 'oval_coffee_table', 'side_table', 'kotatsu_table'],
    },
  ],
  bedroom: [
    {
      label: 'Beds',
      items: ['single_bed', 'double_bed', 'bunk_bed', 'loft_bed', 'floor_mattress', 'hammock'],
    },
    {
      label: 'Bedroom Furniture',
      items: ['nightstand', 'wardrobe', 'bed_headboard'],
    },
    {
      label: 'Bedding & Pillows',
      items: ['bed_throw', 'throw_pillow', 'bolster_pillow'],
    },
  ],
  cabinets: [
    {
      label: 'Bookcases & Displays',
      items: ['bookshelf', 'arched_bookcase', 'cube_shelf', 'display_case'],
    },
    {
      label: 'Cabinets & Dressers',
      items: ['mirror_wardrobe', 'chest_drawers', 'rolling_drawers', 'tall_cabinet', 'sideboard', 'console_table', 'tv_stand', 'metal_nightstand', 'clothing_rack'],
    },
    {
      label: 'Wall Shelves',
      items: ['wall_shelf', 'double_shelf', 'strap_shelf', 'hex_shelf', 'pegboard'],
    },
  ],
  kitchen: [
    {
      label: 'Counters & Cabinets',
      items: ['counter', 'kitchen_base', 'kitchen_drawers', 'kitchen_corner', 'kitchen_sink', 'kitchen_pantry', 'kitchen_upper', 'kitchen_upper_open'],
    },
    {
      label: 'Major Appliances',
      items: ['oven_stove', 'range_hood', 'fridge', 'retro_fridge', 'washing_machine', 'dryer', 'bbq_grill'],
    },
    {
      label: 'Small Appliances & Basics',
      items: ['microwave', 'coffee_maker', 'kettle', 'toaster', 'blender', 'stand_mixer', 'mug', 'trash_can'],
    },
  ],
  foods: [
    {
      label: 'Drinks',
      items: ['iced_coffee', 'takeaway_cup', 'soda_can', 'milk_carton', 'wine_glass', 'teapot'],
    },
    {
      label: 'Bakery & Meals',
      items: ['croissant', 'donut', 'bread_loaf', 'pizza', 'sushi_tray', 'fruit_bowl'],
    },
    {
      label: 'Cookware & Prep',
      items: ['frying_pan', 'cooking_pot', 'cutting_board', 'knife_block', 'mortar_pestle', 'spice_rack', 'picnic_basket'],
    },
  ],
  bathroom: [
    {
      label: 'Tubs & Showers',
      items: ['bathtub', 'clawfoot_tub', 'shower_stall', 'wall_shower'],
    },
    {
      label: 'Sinks & Toilets',
      items: ['bathroom_vanity', 'pedestal_sink', 'toilet', 'toilet_brush', 'toilet_paper'],
    },
    {
      label: 'Towels & Bath Care',
      items: ['towel_bar', 'towel_warmer', 'bath_caddy', 'bath_rack', 'vanity_mirror', 'hairdryer', 'soap_dispenser', 'toothbrush_cup', 'makeup_palette', 'lipstick', 'rubber_duck'],
    },
  ],
  rugs: [
    {
      label: 'Classic Rugs',
      items: ['area_rug', 'runner_rug', 'round_rug', 'plaid_rug', 'striped_rug', 'checker_rug'],
    },
    {
      label: 'Shaped & Playful',
      items: ['cloud_rug', 'heart_rug', 'moon_rug', 'daisy_rug', 'paw_rug', 'puzzle_mat'],
    },
  ],
  lighting: [
    {
      label: 'Ceiling & Wall',
      items: ['flush_ceiling_light', 'pendant_lamp', 'chandelier', 'track_light', 'ceiling_lantern', 'star_pendant', 'ceiling_fan', 'wall_sconce', 'string_lights', 'light_switch'],
    },
    {
      label: 'Floor & Table Lamps',
      items: ['floor_lamp', 'tripod_lamp', 'table_lamp', 'desk_lamp', 'paper_lantern', 'salt_lamp', 'lava_lamp'],
    },
    {
      label: 'Candles & Fans',
      items: ['candelabra', 'pillar_candle', 'standing_fan'],
    },
    {
      label: 'Fireplaces',
      items: ['hearth_fireplace', 'modern_fireplace', 'fireplace_screen', 'firewood_stack', 'log_basket'],
    },
  ],
  electronics: [
    {
      label: 'TV & Computers',
      items: ['flatscreen_tv', 'pc_monitor', 'retro_pc', 'pc_tower', 'laptop', 'keyboard_mouse', 'printer'],
    },
    {
      label: 'Gaming',
      items: ['arcade_cabinet', 'game_console', 'handheld_console', 'game_controller'],
    },
    {
      label: 'Audio',
      items: ['record_player', 'retro_radio', 'tower_speaker', 'studio_mic', 'cat_headphones'],
    },
  ],
  wall: [
    {
      label: 'Art & Mirrors',
      items: ['photo_frame', 'oval_art', 'vinyl_frame', 'round_mirror', 'wall_heart', 'wall_banner', 'memo_board'],
    },
    {
      label: 'Clocks',
      items: ['wall_clock', 'cuckoo_clock'],
    },
    {
      label: 'Panels & Dividers',
      items: ['wall_divider', 'slat_divider', 'wood_slat_panel', 'acoustic_panel', 'wall_tiles', 'wall_radiator'],
    },
  ],
  pets: [
    {
      label: 'Pet Friends & Habitats',
      items: ['pet_cat', 'pet_dog', 'pet_bird', 'pet_frog', 'aquarium', 'hamster_cage', 'terrarium'],
    },
    {
      label: 'Pet Care & Toys',
      items: ['cat_tree', 'cactus_scratcher', 'cat_house', 'cat_steps', 'pet_bed', 'pet_bowl', 'litter_box', 'yarn_ball'],
    },
  ],
  accessories: [
    {
      label: 'Books & Study',
      items: ['books', 'open_book', 'book_row', 'pencil_cup', 'desk_tray'],
    },
    {
      label: 'Plushies',
      items: ['bear_plush', 'cat_plush', 'mushroom_plush'],
    },
    {
      label: 'Hobbies & Decor',
      items: ['art_easel', 'acoustic_guitar', 'standing_mirror', 'crystal_cluster', 'chalkboard_sign', 'bunting_flags', 'balloon', 'skateboard', 'toy_train'],
    },
    {
      label: 'Cozy Clutter',
      items: ['folded_blanket', 'slippers', 'storage_bin', 'cardboard_box'],
    },
  ],
};
