import { DieType, Card } from './types';

export const CARD_POOL: Card[] = [
  {
    id: 'c1',
    name: '斩击',
    cost: 2,
    dice: [
      { type: DieType.ATTACK, value: 6 },
      { type: DieType.ATTACK, value: 5 },
      { type: DieType.DEFENSE, value: 4 }
    ]
  },
  {
    id: 'c2',
    name: '格挡反击',
    cost: 1,
    dice: [
      { type: DieType.DEFENSE, value: 7 },
      { type: DieType.ATTACK, value: 5 },
      { type: DieType.ATTACK, value: 4 }
    ]
  },
  {
    id: 'c3',
    name: '灵动闪避',
    cost: 2,
    dice: [
      { type: DieType.EVADE, value: 8 },
      { type: DieType.ATTACK, value: 4 },
      { type: DieType.EVADE, value: 6 }
    ]
  },
  {
    id: 'c4',
    name: '沉重打击',
    cost: 4,
    dice: [
      { type: DieType.ATTACK, value: 9 },
      { type: DieType.ATTACK, value: 8 },
      { type: DieType.ATTACK, value: 7 }
    ]
  },
  {
    id: 'c5',
    name: '铁壁',
    cost: 1,
    dice: [
      { type: DieType.DEFENSE, value: 8 },
      { type: DieType.DEFENSE, value: 7 },
      { type: DieType.DEFENSE, value: 6 }
    ]
  },
  {
    id: 'c6',
    name: '迅捷刺击',
    cost: 2,
    dice: [
      { type: DieType.ATTACK, value: 7 },
      { type: DieType.EVADE, value: 7 },
      { type: DieType.ATTACK, value: 5 }
    ]
  }
];

export const getRandomCard = () => {
  return { ...CARD_POOL[Math.floor(Math.random() * CARD_POOL.length)], id: Math.random().toString(36).substr(2, 9) };
};
