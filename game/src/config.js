// config.js — every tunable number for EMBERFALL in one place.
export const GAME_TITLE = 'EMBERFALL';
export const GAME_SUBTITLE = 'Survive the Long Night';
export const WORLD_SEED = 20261130;
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TILE = 48;
export const WORLD_W = 46;
export const WORLD_H = 34;
export const DAY_LENGTH = 90;
export const PLAYER_SPEED = 178;
export const PLAYER_SPRINT = 262;
export const DODGE_COST = 18;
export const DODGE_TIME = 0.22;
export const DODGE_SPEED = 520;
export const ATTACK_RANGE = 74;
export const ATTACK_ARC = 1.15;
export const ATTACK_COOLDOWN = 0.38;
export const WOLF_SPEED = 132;
export const WOLF_LUNGE_SPEED = 300;
export const WOLF_HP = 3;
export const WOLF_DAMAGE = 12;
export const PLAYER_MAX_HP = 100;
export const PLAYER_MAX_HUNGER = 100;
export const PLAYER_MAX_WARMTH = 100;
export const PLAYER_MAX_STAMINA = 100;
export const HUNGER_DRAIN = 0.55;
export const HUNGER_DRAIN_NIGHT = 0.95;
export const WARMTH_DRAIN_NIGHT = 1.6;
export const WARMTH_DRAIN_RAIN = 1.1;
export const STAMINA_REGEN = 16;
export const SPRINT_DRAIN = 14;
export const FIRE_WARMTH_RADIUS = 190;
export const FIRE_LIGHT_RADIUS = 260;
export const TORCH_LIGHT_RADIUS = 170;
export const PLAYER_LIGHT_RADIUS = 120;
export const CAMPFIRE_RECIPE = { wood: 5, stone: 3 };
export const TORCH_RECIPE = { wood: 2, flint: 1 };
export const AXE_RECIPE = { wood: 3, stone: 2 };
export const PICK_RECIPE = { wood: 3, stone: 3 };
export const SHELTER_RECIPE = { wood: 10 };
export const MEAL_RECIPE = { berry: 3 };
export const ROAST_RECIPE = { meat: 1 };
export const TOOL_POWER = { hands: 1, axe: 2, pick: 2 };
export const NODE_HP = { tree: 5, rock: 6, bush: 3, flint: 2 };
export const NODE_YIELD = { tree: 'wood', rock: 'stone', bush: 'berry', flint: 'flint' };
export const ITEM_NAMES = {
  wood: 'Wood', stone: 'Stone', berry: 'Berry', flint: 'Flint',
  meat: 'Raw Meat', meal: 'Berry Meal', roast: 'Roast Meat',
  torch: 'Torch', axe: 'Stone Axe', pick: 'Stone Pick',
};
export const ITEM_COLORS = {
  wood: '#b07a3e', stone: '#9aa3ad', berry: '#e5484d', flint: '#d8d3c3',
  meat: '#d66a6a', meal: '#f2a541', roast: '#c96a2e',
  torch: '#ffb347', axe: '#8a6f4d', pick: '#7d838c',
};
export const HOTBAR_SLOTS = 8;
export const HOTBAR_ITEMS = ['wood', 'stone', 'berry', 'flint', 'meat', 'meal', 'roast', 'torch'];
