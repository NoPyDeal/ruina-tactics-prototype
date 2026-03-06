export enum DieType {
  ATTACK = 'ATTACK',
  DEFENSE = 'DEFENSE',
  EVADE = 'EVADE'
}

export interface Die {
  type: DieType;
  value: number;
}

export interface Card {
  id: string;
  name: string;
  cost: number;
  dice: Die[];
}

export interface IntendedAction {
  targetId: string;
  cardId: string;
}

export interface Character {
  id: string;
  name: string;
  team: 'player' | 'enemy';
  isPlayerControlled: boolean;
  hp: number;
  maxHp: number;
  morale: number;
  agility: number;
  hand: Card[];
  intendedAction?: IntendedAction | null;
  acted?: boolean;
}

export interface GameLog {
  id: string;
  message: string;
  type: 'info' | 'damage' | 'morale' | 'clash' | 'warning';
}
