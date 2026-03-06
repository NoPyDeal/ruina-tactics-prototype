/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Shield, 
  Swords, 
  Wind, 
  Heart, 
  Zap, 
  ScrollText, 
  ChevronRight,
  RotateCcw,
  Play
} from 'lucide-react';
import { DieType, Character, Card, GameLog } from './types';
import { getRandomCard } from './constants';

export default function App() {
  // --- State ---
  const [gameStarted, setGameStarted] = useState(false);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [turn, setTurn] = useState(0);
  const [phase, setPhase] = useState<'setup' | 'action' | 'clash_prep' | 'clash' | 'gameOver'>('setup');
  const [logs, setLogs] = useState<GameLog[]>([]);
  const [actingCharId, setActingCharId] = useState<string | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const handScrollRef = useRef<HTMLDivElement>(null);
  const [prepData, setPrepData] = useState<{
    attackerId: string;
    defenderId: string;
    attackerCardId: string | null;
    defenderCardId: string | null;
    attackerCardVisible: boolean;
    defenderCardVisible: boolean;
    canCancel: boolean;
    canChangeCard: boolean;
    isPlayerInitiated: boolean;
    scenario: string;
  } | null>(null);
  const [clashData, setClashData] = useState<{
    attacker: Character;
    defender: Character;
    attackerCard: Card;
    defenderCard: Card | null;
    step: number;
    results: any[];
  } | null>(null);

  // --- Initialization ---
  const initGame = () => {
    const initialChars: Character[] = [
      { id: 'p1', name: '玩家 (你)', team: 'player', isPlayerControlled: true, hp: 100, maxHp: 100, morale: 0, agility: 10, hand: [] },
      { id: 'p2', name: '队友 A', team: 'player', isPlayerControlled: false, hp: 80, maxHp: 80, morale: 0, agility: 8, hand: [] },
      { id: 'e1', name: '敌人 X', team: 'enemy', isPlayerControlled: false, hp: 90, maxHp: 90, morale: 0, agility: 9, hand: [] },
      { id: 'e2', name: '敌人 Y', team: 'enemy', isPlayerControlled: false, hp: 70, maxHp: 70, morale: 0, agility: 7, hand: [] },
    ];
    
    return initialChars.map(c => ({
      ...c,
      hand: Array.from({ length: 5 }, getRandomCard)
    }));
  };

  // --- Helpers ---
  const addLog = (message: string, type: GameLog['type']) => {
    setLogs(prev => [{ id: Math.random().toString(), message, type }, ...prev].slice(0, 50));
  };

  const getSortedActionQueue = useCallback(() => {
    return [...characters]
      .filter(c => c.hp > 0)
      .sort((a, b) => b.agility - a.agility);
  }, [characters]);

  // --- Turn Logic ---
  const handleStartGame = () => {
    const initialCharacters = initGame();
    setGameStarted(true);
    
    // Start first turn immediately with exactly 5 cards
    const firstTurnChars = initialCharacters.map(c => ({
      ...c,
      hand: Array.from({ length: 5 }, getRandomCard),
      intendedAction: null,
      acted: false
    }));
    setCharacters(firstTurnChars);
    setTurn(1);
    setPhase('setup');
    addLog(`第 1 回合开始！准备你的策略。`, 'info');
  };

  const startNewTurn = () => {
    setCharacters(prev => {
      const updated = prev.map(c => ({
        ...c,
        morale: Math.min(15, c.morale + 5),
        hand: Array.from({ length: 5 }, getRandomCard),
        intendedAction: null,
        acted: false
      }));
      return updated;
    });
    setTurn(prev => prev + 1);
    setPhase('setup');
    setSelectedCardId(null);
    addLog(`第 ${turn + 1} 回合开始！全员恢复5点势气。`, 'info');
  };

  const commitPlanning = () => {
    setPhase('action');
    const queue = getSortedActionQueue();
    if (queue.length > 0) {
      processNextInQueue(queue, 0);
    }
  };

  const getAICard = (char: Character) => {
    const affordableCards = char.hand.filter(c => char.morale - c.cost >= -15);
    if (affordableCards.length === 0) return null;
    return affordableCards.reduce((prev, curr) => {
      const prevVal = prev.dice.reduce((s, d) => s + d.value, 0);
      const currVal = curr.dice.reduce((s, d) => s + d.value, 0);
      return currVal > prevVal ? curr : prev;
    });
  };

  const processNextInQueue = (queue: Character[], index: number) => {
    if (index >= queue.length) {
      addLog('本回合所有角色行动完毕。', 'info');
      setPhase('setup');
      setActingCharId(null);
      // Automatically prepare next turn after a delay
      setTimeout(startNewTurn, 1500);
      return;
    }

    const char = queue[index];
    
    // Skip if already acted, dead, or morale < 0
    if (char.acted || char.hp <= 0 || char.morale < 0) {
      if (char.morale < 0 && char.hp > 0) {
        addLog(`${char.name} 势气崩溃，本回合无法行动！`, 'warning');
      }
      processNextInQueue(queue, index + 1);
      return;
    }

    setActingCharId(char.id);
    
    if (!char.isPlayerControlled) {
      setTimeout(() => {
        const enemies = characters.filter(c => c.team !== char.team && c.hp > 0);
        if (enemies.length > 0) {
          const target = enemies.reduce((prev, curr) => curr.hp < prev.hp ? curr : prev);
          const card = getAICard(char);
          if (card) {
            handleAction(char.id, target.id, card.id);
          } else {
            processNextInQueue(queue, index + 1);
          }
        } else {
          processNextInQueue(queue, index + 1);
        }
      }, 1000);
    } else {
      addLog('轮到你的回合，请选择手牌和目标。', 'info');
    }
  };

  const handleAction = (attackerId: string, defenderId: string, cardId: string) => {
    const attacker = characters.find(c => c.id === attackerId)!;
    const defender = characters.find(c => c.id === defenderId)!;
    const card = attacker.hand.find(c => c.id === cardId)!;

    if (attacker.morale < 0) {
      addLog(`${attacker.name} 势气崩溃，无法行动！`, 'warning');
      if (phase === 'action') {
        const queue = getSortedActionQueue();
        const currentIndex = queue.findIndex(c => c.id === actingCharId);
        processNextInQueue(queue, currentIndex + 1);
      }
      return;
    }

    let scenario = "";
    let attackerCardVisible = false;
    let defenderCardVisible = false;
    let canCancel = false;
    let canChangeCard = false;
    let defenderCardId: string | null = null;

    if (attacker.isPlayerControlled) {
      if (attacker.agility >= defender.agility) {
        scenario = "2.1";
        attackerCardVisible = false;
        defenderCardVisible = true;
        canCancel = true;
        canChangeCard = true;
        defenderCardId = getAICard(defender)?.id || null;
      } else {
        scenario = "2.2";
        attackerCardVisible = true;
        defenderCardVisible = false;
        canCancel = true;
        canChangeCard = false;
        defenderCardId = getAICard(defender)?.id || null;
      }
    } else if (defender.isPlayerControlled) {
      if (attacker.agility > defender.agility) {
        scenario = "2.3";
        attackerCardVisible = false; // AI pre-selects, player shows card first
        defenderCardVisible = false;
        canCancel = false;
        canChangeCard = true;
        defenderCardId = null; 
      } else {
        scenario = "2.4";
        attackerCardVisible = true; // AI shows card first
        defenderCardVisible = false;
        canCancel = false;
        canChangeCard = true;
        defenderCardId = null;
      }
    } else {
      // AI vs AI (2.5 & 2.6)
      const defCard = getAICard(defender);
      startClash(attacker.id, defender.id, card.id, defCard?.id || null);
      return;
    }

    setPrepData({
      attackerId,
      defenderId,
      attackerCardId: cardId,
      defenderCardId,
      attackerCardVisible,
      defenderCardVisible,
      canCancel,
      canChangeCard,
      isPlayerInitiated: attacker.isPlayerControlled,
      scenario
    });
    setPhase('clash_prep');
    setSelectedCardId(null);
  };

  const startClash = (attackerId: string, defenderId: string, attackerCardId: string, defenderCardId: string | null) => {
    const attacker = characters.find(c => c.id === attackerId)!;
    const defender = characters.find(c => c.id === defenderId)!;
    const attackerCard = attacker.hand.find(c => c.id === attackerCardId)!;
    const defenderCard = defenderId && defenderCardId ? defender.hand.find(c => c.id === defenderCardId) || null : null;

    // Update characters state (deduct cost, remove cards, clear intentions)
    setCharacters(prev => prev.map(c => {
      if (c.id === attackerId) {
        return { 
          ...c, 
          morale: c.morale - attackerCard.cost, 
          hand: c.hand.filter(h => h.id !== attackerCardId),
          intendedAction: null 
        };
      }
      if (c.id === defenderId && defenderCardId) {
        const dCard = c.hand.find(h => h.id === defenderCardId);
        if (dCard) {
          return { 
            ...c, 
            morale: c.morale - dCard.cost,
            hand: c.hand.filter(h => h.id !== defenderCardId),
            intendedAction: null 
          };
        }
      }
      return c;
    }));

    setClashData({
      attacker,
      defender,
      attackerCard,
      defenderCard,
      step: 0,
      results: []
    });
    setPhase('clash');
    setPrepData(null);
    setSelectedCardId(null);
  };

  // --- Clash Resolution ---
  useEffect(() => {
    if (phase === 'clash' && clashData) {
      if (clashData.step < 3) {
        const timer = setTimeout(() => {
          resolveClashStep();
        }, 800);
        return () => clearTimeout(timer);
      }
      // Removed automatic finalizeClash timer to wait for user confirmation
    }
  }, [phase, clashData]);

  useEffect(() => {
    const el = handScrollRef.current;
    if (el) {
      const onWheel = (e: WheelEvent) => {
        if (e.deltaY === 0) return;
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      };
      el.addEventListener('wheel', onWheel, { passive: false });
      return () => el.removeEventListener('wheel', onWheel);
    }
  }, [gameStarted, phase]); // Re-run when phase changes to ensure ref is attached

  const resolveClashStep = () => {
    if (!clashData) return;
    const step = clashData.step;
    const aDie = clashData.attackerCard.dice[step];
    const dDie = clashData.defenderCard?.dice[step] || null;

    let damage = 0;
    let aMoraleChange = 0;
    let dMoraleChange = 0;
    let winner: 'attacker' | 'defender' | 'draw' = 'draw';

    if (!dDie) {
      winner = 'attacker';
      if (aDie.type === DieType.ATTACK) damage = aDie.value;
      aMoraleChange = 0.5;
      dMoraleChange = -1;
    } else {
      if (aDie.type === DieType.ATTACK && dDie.type === DieType.ATTACK) {
        if (aDie.value > dDie.value) {
          winner = 'attacker';
          damage = aDie.value;
          aMoraleChange = 1;
          dMoraleChange = -1;
        } else if (dDie.value > aDie.value) {
          winner = 'defender';
          damage = -dDie.value;
          aMoraleChange = -1;
          dMoraleChange = 1;
        }
      } else if (aDie.type === DieType.ATTACK && dDie.type === DieType.DEFENSE) {
        if (aDie.value > dDie.value) {
          winner = 'attacker';
          damage = Math.max(0, aDie.value - dDie.value);
          aMoraleChange = 1;
          dMoraleChange = -1;
        } else {
          winner = 'defender';
          aMoraleChange = -1;
          dMoraleChange = 1;
        }
      } else if (aDie.type === DieType.ATTACK && dDie.type === DieType.EVADE) {
        if (dDie.value > aDie.value) {
          winner = 'defender';
          aMoraleChange = -2;
          dMoraleChange = 2;
        } else {
          winner = 'attacker';
          damage = aDie.value;
          aMoraleChange = 1;
          dMoraleChange = -1;
        }
      } else {
        if (aDie.value > dDie.value) {
          winner = 'attacker';
          aMoraleChange = 1;
          dMoraleChange = -1;
        } else if (dDie.value > aDie.value) {
          winner = 'defender';
          aMoraleChange = -1;
          dMoraleChange = 1;
        }
      }
    }

    setCharacters(prev => prev.map(c => {
      if (c.id === clashData.attacker.id) {
        const hpChange = damage < 0 ? damage : 0;
        return { ...c, hp: Math.max(0, c.hp + hpChange), morale: Math.max(-15, Math.min(15, c.morale + aMoraleChange)), acted: true };
      }
      if (c.id === clashData.defender.id) {
        const hpChange = damage > 0 ? -damage : 0;
        return { ...c, hp: Math.max(0, c.hp + hpChange), morale: Math.max(-15, Math.min(15, c.morale + dMoraleChange)) };
      }
      return c;
    }));

    setClashData(prev => prev ? {
      ...prev,
      step: step + 1,
      results: [...prev.results, { winner, damage, aMoraleChange, dMoraleChange }]
    } : null);
  };

  const planSingleAIAction = (char: Character, allChars: Character[]) => {
    if (char.isPlayerControlled || char.hp <= 0) return null;
    
    const affordableCards = char.hand.filter(c => char.morale - c.cost >= -15);
    if (affordableCards.length === 0) return null;

    const bestCard = affordableCards.reduce((prev, curr) => {
      const prevVal = prev.dice.reduce((s, d) => s + d.value, 0);
      const currVal = curr.dice.reduce((s, d) => s + d.value, 0);
      return currVal > prevVal ? curr : prev;
    });

    const enemies = allChars.filter(c => c.team !== char.team && c.hp > 0);
    if (enemies.length === 0) return null;
    const target = enemies.reduce((prev, curr) => curr.hp < prev.hp ? curr : prev);

    return { targetId: target.id, cardId: bestCard.id };
  };

  const finalizeClash = () => {
    if (!clashData) return;
    
    const attacker = characters.find(c => c.id === clashData.attacker.id)!;
    
    if (attacker.hp > 0 && attacker.morale >= 0 && attacker.hand.length > 0) {
      addLog(`${attacker.name} 势气尚存，可继续行动！`, 'info');
      
      setClashData(null);
      
      if (!attacker.isPlayerControlled) {
        setPhase('action');
        setTimeout(() => {
          const enemies = characters.filter(c => c.team !== attacker.team && c.hp > 0);
          if (enemies.length > 0) {
            const target = enemies.reduce((prev, curr) => curr.hp < prev.hp ? curr : prev);
            const card = getAICard(attacker);
            if (card) {
              handleAction(attacker.id, target.id, card.id);
            } else {
              const queue = getSortedActionQueue();
              const currentIndex = queue.findIndex(c => c.id === actingCharId);
              processNextInQueue(queue, currentIndex + 1);
            }
          } else {
            const queue = getSortedActionQueue();
            const currentIndex = queue.findIndex(c => c.id === actingCharId);
            processNextInQueue(queue, currentIndex + 1);
          }
        }, 1000);
      } else {
        if (actingCharId === 'p1') {
          setPhase('action');
        } else {
          setPhase('setup');
        }
        setActingCharId('p1');
        setSelectedCardId(null);
      }
    } else {
      setClashData(null);
      
      if (actingCharId) {
        setPhase('action');
        const queue = getSortedActionQueue();
        const currentIndex = queue.findIndex(c => c.id === actingCharId);
        processNextInQueue(queue, currentIndex + 1);
      } else {
        setPhase('setup');
        setActingCharId(null);
        setSelectedCardId(null);
      }
    }
  };

  const renderMoraleBar = (morale: number) => {
    const percentage = ((morale + 15) / 30) * 100;
    return (
      <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden relative border border-zinc-700">
        <div 
          className={`h-full transition-all duration-500 ${morale >= 0 ? 'bg-emerald-500' : 'bg-rose-500'}`}
          style={{ width: `${percentage}%` }}
        />
        <div className="absolute top-0 left-1/2 w-px h-full bg-white/30" />
      </div>
    );
  };

  const renderDieIcon = (type: DieType) => {
    switch (type) {
      case DieType.ATTACK: return <Swords className="w-4 h-4 text-rose-400" />;
      case DieType.DEFENSE: return <Shield className="w-4 h-4 text-sky-400" />;
      case DieType.EVADE: return <Wind className="w-4 h-4 text-emerald-400" />;
    }
  };

  const isGameOver = characters.length > 0 && (
    characters.filter(c => c.team === 'player' && c.hp > 0).length === 0 || 
    characters.filter(c => c.team === 'enemy' && c.hp > 0).length === 0
  );

  return (
    <div className="min-h-screen bg-[#0a0a0c] text-zinc-100 font-sans selection:bg-emerald-500/30 overflow-hidden">
      <AnimatePresence mode="wait">
        {!gameStarted ? (
          <motion.div
            key="start-screen"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 1.1, filter: 'blur(10px)' }}
            className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#050507] overflow-hidden"
          >
            {/* Background Effects */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-emerald-900/20 blur-[120px] rounded-full" />
              <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-rose-900/10 blur-[120px] rounded-full" />
              <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')] opacity-20" />
            </div>

            <div className="relative z-10 flex flex-col items-center max-w-2xl px-6 text-center">
              <motion.div
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="mb-8 p-4 bg-emerald-500/10 rounded-3xl border border-emerald-500/20 shadow-2xl shadow-emerald-500/5"
              >
                <ScrollText className="w-16 h-16 text-emerald-500" />
              </motion.div>

              <motion.h1
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.3 }}
                className="text-6xl md:text-7xl font-black italic tracking-tighter uppercase mb-4 bg-gradient-to-b from-white to-zinc-500 bg-clip-text text-transparent"
              >
                Ruina Tactics
              </motion.h1>

              <motion.p
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.4 }}
                className="text-zinc-400 text-lg font-medium mb-12 max-w-md leading-relaxed"
              >
                一个基于《Library of Ruina》机制的战斗原型。
                <br />
                <span className="text-zinc-600 text-sm mt-2 block">策略、拼点、势气与抉择。</span>
              </motion.p>

              <motion.div
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.5 }}
                className="flex flex-col gap-4 w-full max-w-xs"
              >
                <button
                  onClick={handleStartGame}
                  className="group relative px-8 py-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-black text-xl tracking-widest uppercase transition-all shadow-2xl shadow-emerald-900/40 flex items-center justify-center gap-3 overflow-hidden"
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
                  <Play className="w-6 h-6 fill-current" />
                  开始游戏
                </button>
                
                <div className="grid grid-cols-3 gap-2 mt-8">
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                      <Swords className="w-4 h-4 text-rose-400" />
                    </div>
                    <span className="text-[9px] font-bold text-zinc-600 uppercase">攻击</span>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                      <Shield className="w-4 h-4 text-sky-400" />
                    </div>
                    <span className="text-[9px] font-bold text-zinc-600 uppercase">防御</span>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                      <Wind className="w-4 h-4 text-emerald-400" />
                    </div>
                    <span className="text-[9px] font-bold text-zinc-600 uppercase">闪避</span>
                  </div>
                </div>
              </motion.div>
            </div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1 }}
              className="absolute bottom-8 text-[10px] font-mono text-zinc-700 uppercase tracking-[0.3em]"
            >
              Prototype v1.2 | Powered by Gemini
            </motion.div>
          </motion.div>
        ) : (
          <motion.div 
            key="game-main"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col h-screen"
          >
            <header className="border-b border-zinc-800 bg-zinc-900/50 backdrop-blur-md sticky top-0 z-50">
              <div className="max-w-7xl mx-auto px-6 py-4 flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-emerald-500/10 rounded-lg border border-emerald-500/20">
                    <ScrollText className="w-6 h-6 text-emerald-500" />
                  </div>
                  <div>
                    <h1 className="text-lg font-bold tracking-tight uppercase italic">Ruina Tactics Prototype</h1>
                    <p className="text-xs text-zinc-500 font-mono">回合: {turn} | 状态: {phase.toUpperCase()}</p>
                  </div>
                </div>
                
                {phase === 'setup' && !isGameOver && (
                  <button 
                    onClick={commitPlanning}
                    className="flex items-center gap-2 px-6 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-full font-bold transition-all transform hover:scale-105 active:scale-95 shadow-lg shadow-emerald-900/20"
                  >
                    <Zap className="w-4 h-4 fill-current" />
                    结束回合
                  </button>
                )}

                {isGameOver && (
                  <button 
                    onClick={() => window.location.reload()}
                    className="flex items-center gap-2 px-6 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-full font-bold transition-all"
                  >
                    <RotateCcw className="w-4 h-4" />
                    重新开始
                  </button>
                )}
              </div>
            </header>

            <main className="w-full max-w-7xl mx-auto p-6 grid grid-cols-12 gap-6 flex-1 min-h-0 overflow-hidden">
              <div className="col-span-3 flex flex-col gap-4 h-full overflow-hidden">
                <h2 className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-2 flex items-center gap-2 flex-shrink-0">
                  <div className="w-2 h-2 rounded-full bg-emerald-500" />
                  玩家队伍
                </h2>
                <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-4">
                  {characters.filter(c => c.team === 'player').map(char => {
            return (
              <div key={char.id} className="space-y-2">
                <div 
                  className={`p-4 rounded-2xl border transition-all ${
                    actingCharId === char.id ? 'bg-zinc-800/80 border-emerald-500 shadow-lg shadow-emerald-500/10 scale-[1.02]' : 'bg-zinc-900/40 border-zinc-800'
                  } ${char.hp <= 0 ? 'opacity-40 grayscale' : ''}`}
                >
                  <div className="flex justify-between items-start mb-3">
                    <span className="font-bold text-sm">{char.name}</span>
                    <span className="text-[10px] font-mono text-zinc-500">敏捷: {char.agility}</span>
                  </div>
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] font-bold uppercase">
                        <span className="text-emerald-400">生命值</span>
                        <span>{char.hp}/{char.maxHp}</span>
                      </div>
                      <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                        <motion.div animate={{ width: `${(char.hp / char.maxHp) * 100}%` }} className="h-full bg-emerald-500" />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] font-bold uppercase">
                        <span className={char.morale >= 0 ? 'text-emerald-400' : 'text-rose-400'}>势气</span>
                        <span>{char.morale}</span>
                      </div>
                      {renderMoraleBar(char.morale)}
                    </div>

                    {char.id !== 'p1' && (
                      <div className="pt-2 border-t border-zinc-800/50">
                        <div className="text-[8px] font-bold text-zinc-600 uppercase mb-1.5 tracking-widest">持有手牌</div>
                        <div className="flex flex-wrap gap-1">
                          {char.hand.map(card => {
                            const canAfford = char.morale - card.cost >= -15;
                            return (
                              <div key={card.id} className="relative group/card">
                                <div 
                                  className={`px-1.5 py-0.5 rounded-[4px] text-[8px] font-bold border transition-all cursor-help ${
                                    canAfford 
                                        ? 'bg-zinc-800/50 border-zinc-700 text-zinc-400'
                                        : 'bg-zinc-900/20 border-zinc-800/50 text-zinc-600 opacity-50'
                                  }`}
                                >
                                  {card.name.slice(0, 4)}
                                </div>
                                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover/card:block z-50 bg-zinc-900 border border-zinc-700 p-2 rounded-lg shadow-2xl min-w-[100px]">
                                  <div className="text-[10px] font-bold mb-1 border-b border-zinc-800 pb-1 flex justify-between">
                                    <span>{card.name}</span>
                                    <span className="text-emerald-500">-{card.cost}</span>
                                  </div>
                                  <div className="space-y-1">
                                    {card.dice.map((d, i) => (
                                      <div key={i} className="flex items-center justify-between gap-2">
                                        {renderDieIcon(d.type)}
                                        <span className="text-[10px] font-mono font-bold">{d.value}</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="col-span-6 flex flex-col gap-6 h-full overflow-hidden">
          <div className="flex-1 bg-zinc-900/20 rounded-3xl border border-zinc-800/50 relative overflow-hidden flex flex-col">
            <AnimatePresence mode="wait">
              {phase === 'clash_prep' && prepData && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="flex-1 flex flex-col items-center justify-center p-1 overflow-hidden"
                >
                  <div className="w-full max-w-lg bg-zinc-900/95 border border-zinc-800 rounded-2xl p-3 shadow-2xl flex flex-col gap-3">
                    <div className="flex justify-between items-center border-b border-zinc-800 pb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-500 font-bold text-[10px]">
                          {prepData.scenario}
                        </div>
                        <div>
                          <h3 className="text-sm font-black uppercase tracking-tight">拼点准备</h3>
                          <p className="text-[8px] text-zinc-500 font-mono">
                            {prepData.isPlayerInitiated ? '玩家发起攻击' : '敌方发起攻击'}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        {prepData.canCancel && (
                          <button 
                            onClick={() => {
                              setPhase(actingCharId ? 'action' : 'setup');
                              setPrepData(null);
                            }}
                            className="px-2 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/30 rounded text-[9px] font-bold transition-all"
                          >
                            取消攻击
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 items-center relative">
                      {/* Attacker */}
                      <div className="flex flex-col items-center gap-1.5">
                        <div className="text-[8px] font-bold text-zinc-500 uppercase tracking-widest">进攻方: {characters.find(c => c.id === prepData.attackerId)?.name}</div>
                        <div className={`w-24 h-32 rounded-lg border-2 flex flex-col items-center justify-center gap-1 transition-all ${
                          prepData.attackerCardVisible ? 'bg-zinc-800 border-emerald-500 shadow-lg shadow-emerald-500/10' : 'bg-zinc-900 border-zinc-800'
                        }`}>
                          {prepData.attackerCardId ? (
                            prepData.attackerCardVisible ? (
                              <div className="p-1.5 w-full h-full flex flex-col">
                                <div className="text-[9px] font-bold mb-1 truncate">{characters.find(c => c.id === prepData.attackerId)?.hand.find(h => h.id === prepData.attackerCardId)?.name}</div>
                                <div className="space-y-0.5 flex-1">
                                  {characters.find(c => c.id === prepData.attackerId)?.hand.find(h => h.id === prepData.attackerCardId)?.dice.map((d, i) => (
                                    <div key={i} className="flex items-center justify-between bg-black/40 p-0.5 rounded text-[8px]">
                                      {renderDieIcon(d.type)}
                                      <span className="font-mono font-bold">{d.value}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-col items-center gap-1 opacity-50">
                                <Zap className="w-5 h-5 text-zinc-700" />
                                <span className="text-[8px] font-bold uppercase text-zinc-700 tracking-widest">背面朝上</span>
                              </div>
                            )
                          ) : (
                            <span className="text-zinc-700 text-[8px] font-bold uppercase">未选择</span>
                          )}
                        </div>
                      </div>

                      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
                        <div className="w-7 h-7 rounded-full bg-zinc-950 border border-zinc-800 flex items-center justify-center shadow-xl">
                          <span className="text-[9px] font-black italic text-zinc-500">VS</span>
                        </div>
                      </div>

                      {/* Defender */}
                      <div className="flex flex-col items-center gap-1.5">
                        <div className="text-[8px] font-bold text-zinc-500 uppercase tracking-widest">防守方: {characters.find(c => c.id === prepData.defenderId)?.name}</div>
                        <div className={`w-24 h-32 rounded-lg border-2 flex flex-col items-center justify-center gap-1 transition-all ${
                          prepData.defenderCardVisible ? 'bg-zinc-800 border-rose-500 shadow-lg shadow-rose-500/10' : 'bg-zinc-900 border-zinc-800'
                        }`}>
                          {prepData.defenderCardId ? (
                            prepData.defenderCardVisible ? (
                              <div className="p-1.5 w-full h-full flex flex-col">
                                <div className="text-[9px] font-bold mb-1 truncate">{characters.find(c => c.id === prepData.defenderId)?.hand.find(h => h.id === prepData.defenderCardId)?.name}</div>
                                <div className="space-y-0.5 flex-1">
                                  {characters.find(c => c.id === prepData.defenderId)?.hand.find(h => h.id === prepData.defenderCardId)?.dice.map((d, i) => (
                                    <div key={i} className="flex items-center justify-between bg-black/40 p-0.5 rounded text-[8px]">
                                      {renderDieIcon(d.type)}
                                      <span className="font-mono font-bold">{d.value}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-col items-center gap-1 opacity-50">
                                <Zap className="w-5 h-5 text-zinc-700" />
                                <span className="text-[8px] font-bold uppercase text-zinc-700 tracking-widest">背面朝上</span>
                              </div>
                            )
                          ) : (
                            <span className="text-zinc-700 text-[8px] font-bold uppercase">未选择</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-center gap-2 pt-2 border-t border-zinc-800">
                      {prepData.canChangeCard && (
                        <p className="text-[8px] text-emerald-500 font-bold uppercase tracking-widest animate-pulse">
                          敏捷优势: 你可以随时更换下方手牌
                        </p>
                      )}
                      
                      <button 
                        disabled={!prepData.attackerCardId || (characters.find(c => c.id === prepData.defenderId)?.isPlayerControlled && !prepData.defenderCardId)}
                        onClick={() => {
                          startClash(prepData.attackerId, prepData.defenderId, prepData.attackerCardId!, prepData.defenderCardId);
                        }}
                        className={`w-full py-2 rounded-lg font-black uppercase tracking-tighter text-sm transition-all flex items-center justify-center gap-2 ${
                          (!prepData.attackerCardId || (characters.find(c => c.id === prepData.defenderId)?.isPlayerControlled && !prepData.defenderCardId))
                            ? 'bg-zinc-800 text-zinc-600 cursor-not-allowed'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-500/40 hover:scale-[1.02] active:scale-[0.98]'
                        }`}
                      >
                        确认拼点
                        <Play className="w-4 h-4 fill-current" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}

              {phase === 'clash' && clashData ? (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex-1 flex flex-col items-center justify-center p-6 overflow-y-auto custom-scrollbar">
                  <div className="w-full flex justify-between items-center mb-6">
                    <div className="text-center space-y-4">
                      <div className="text-xs font-bold text-emerald-400 uppercase tracking-tighter">进攻方: {clashData.attacker.name}</div>
                      <div className="p-4 bg-zinc-800 border-2 border-emerald-500 rounded-xl w-32 shadow-2xl">
                        <div className="text-xs font-bold mb-3 border-b border-zinc-700 pb-2">{clashData.attackerCard.name}</div>
                        <div className="space-y-2">
                          {clashData.attackerCard.dice.map((d, i) => (
                            <div key={i} className={`flex items-center justify-between p-1 rounded ${clashData.step > i ? 'opacity-30' : 'bg-zinc-700/50'}`}>
                              {renderDieIcon(d.type)}
                              <span className="text-sm font-mono font-bold">{d.value}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-center gap-2">
                      <div className="text-4xl font-black italic text-zinc-700">VS</div>
                    </div>
                    <div className="text-center space-y-4">
                      <div className="text-xs font-bold text-rose-400 uppercase tracking-tighter">防守方: {clashData.defender.name}</div>
                      {clashData.defenderCard ? (
                        <div className="p-4 bg-zinc-800 border-2 border-rose-500 rounded-xl w-32 shadow-2xl">
                          <div className="text-xs font-bold mb-3 border-b border-zinc-700 pb-2">{clashData.defenderCard.name}</div>
                          <div className="space-y-2">
                            {clashData.defenderCard.dice.map((d, i) => (
                              <div key={i} className={`flex items-center justify-between p-1 rounded ${clashData.step > i ? 'opacity-30' : 'bg-zinc-700/50'}`}>
                                {renderDieIcon(d.type)}
                                <span className="text-sm font-mono font-bold">{d.value}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 bg-zinc-900/50 border-2 border-dashed border-zinc-700 rounded-xl w-32 h-40 flex items-center justify-center text-zinc-600 text-[10px] font-bold uppercase">无牌应对</div>
                      )}
                    </div>
                  </div>
                  <div className="w-full max-w-md bg-black/40 rounded-xl p-4 font-mono text-[11px] space-y-1 h-40 overflow-y-auto mb-4">
                    {/* Initial State */}
                    <div className="flex justify-between border-b border-zinc-700/50 pb-1 mb-2 text-zinc-500 text-[10px] uppercase">
                      <span>初始状态</span>
                      <span>
                        攻: {clashData.attacker.hp}HP/{clashData.attacker.morale}SP | 
                        防: {clashData.defender.hp}HP/{clashData.defender.morale}SP
                      </span>
                    </div>

                    {/* Morale Cost */}
                    <div className="flex justify-between border-b border-zinc-700/50 pb-1 mb-2 text-zinc-400 text-[10px] uppercase italic">
                      <span>势气消耗</span>
                      <span>
                        攻: -{clashData.attackerCard.cost}SP | 
                        防: -0SP
                      </span>
                    </div>

                    {clashData.results.map((res, i) => (
                      <div key={i} className="flex justify-between border-b border-zinc-800/50 pb-1">
                        <span className="text-zinc-500">骰子 #{i+1}</span>
                        <span className={res.winner === 'attacker' ? 'text-emerald-400' : 'text-rose-400'}>
                          {res.winner === 'attacker' ? '进攻胜' : '防守胜'} 
                          {res.damage !== 0 && ` | 伤害: ${Math.abs(res.damage)}`}
                          <span className="text-[9px] ml-2 opacity-70">
                            (攻:{res.aMoraleChange > 0 ? '+' : ''}{res.aMoraleChange} / 防:{res.dMoraleChange > 0 ? '+' : ''}{res.dMoraleChange})
                          </span>
                        </span>
                      </div>
                    ))}

                    {/* Final State */}
                    {clashData.step === 3 && (
                      <div className="flex justify-between border-t border-zinc-700/50 pt-1 mt-2 text-zinc-300 font-bold">
                        <span>最终状态</span>
                        <span>
                          攻: {characters.find(c => c.id === clashData.attacker.id)?.hp}HP/{characters.find(c => c.id === clashData.attacker.id)?.morale}SP | 
                          防: {characters.find(c => c.id === clashData.defender.id)?.hp}HP/{characters.find(c => c.id === clashData.defender.id)?.morale}SP
                        </span>
                      </div>
                    )}
                  </div>

                  {clashData.step === 3 && (
                    <motion.button
                      initial={{ y: 20, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      onClick={finalizeClash}
                      className="px-8 py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-full font-bold shadow-lg shadow-emerald-900/20 flex items-center gap-2"
                    >
                      确认结果并继续
                      <ChevronRight className="w-4 h-4" />
                    </motion.button>
                  )}
                </motion.div>
              ) : (phase === 'setup' || (phase === 'action' && actingCharId)) ? (
                <div className="flex-1 flex flex-col items-center justify-center p-8">
                  <div className="text-center space-y-6">
                    <div className="inline-block px-4 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-full text-emerald-500 text-[10px] font-bold uppercase tracking-widest">
                      {phase === 'setup' ? '规划阶段' : '当前行动'}
                    </div>
                    <h3 className="text-3xl font-black uppercase italic tracking-tighter">
                      {phase === 'setup' ? '准备你的策略' : characters.find(c => c.id === actingCharId)?.name}
                    </h3>
                    {(phase === 'setup' || (actingCharId && characters.find(c => c.id === actingCharId)?.isPlayerControlled)) ? (
                      <div className="space-y-8">
                        <p className="text-zinc-500 text-sm">选择手牌，然后点击右侧敌人进行攻击。</p>
                        {selectedCardId && (
                          <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="flex items-center gap-2 text-emerald-400 font-bold justify-center">
                            已选择: {characters.find(c => c.id === 'p1')?.hand.find(h => h.id === selectedCardId)?.name}
                            <ChevronRight className="w-4 h-4" />
                          </motion.div>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-4">
                        <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                        <p className="text-zinc-500 text-sm font-mono">AI 思考中...</p>
                      </div>
                    )}
                  </div>
                </div>
              ) : phase === 'gameOver' ? (
                <div className="flex-1 flex flex-col items-center justify-center p-8 bg-rose-950/20">
                  <h2 className="text-6xl font-black italic uppercase text-rose-500 mb-4">战斗结束</h2>
                  <p className="text-xl text-zinc-400 mb-8">{characters.filter(c => c.team === 'player' && c.hp > 0).length > 0 ? '胜利！' : '失败...'}</p>
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-8 opacity-20">
                  <Zap className="w-24 h-24 text-zinc-700 mb-4" />
                  <p className="text-sm font-bold uppercase tracking-widest text-zinc-700">等待回合开始</p>
                </div>
              )}
            </AnimatePresence>
          </div>

          <div className="h-52 bg-zinc-900/40 rounded-3xl border border-zinc-800 p-4 flex flex-col shrink-0">
            <div className="flex justify-between items-center mb-3 px-2 shrink-0">
              <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">你的手牌</span>
              <span className="text-[9px] text-zinc-600 font-mono">Shift + 滚轮可横向滚动</span>
            </div>
            <div 
              ref={handScrollRef}
              className="flex-1 min-h-0 w-full flex gap-4 overflow-x-auto pb-4 custom-scrollbar-h touch-pan-x"
            >
              {characters.find(c => c.id === 'p1')?.hand.map(card => {
                const char = characters.find(c => c.id === 'p1')!;
                const canAfford = char.morale - card.cost >= -15;
                const isBroken = char.morale < 0;
                const isActing = actingCharId === 'p1';
                const isSetup = phase === 'setup';
                const isPrep = phase === 'clash_prep' && prepData?.canChangeCard;
                
                return (
                  <button
                    key={card.id}
                    disabled={(!isActing && !isSetup && !isPrep) || !canAfford || isBroken}
                    onClick={() => {
                      if (isPrep && prepData) {
                        if (prepData.isPlayerInitiated) {
                          setPrepData({ ...prepData, attackerCardId: card.id });
                        } else {
                          // Scenario 2.3/2.4: Player is defender
                          let newPrep = { ...prepData, defenderCardId: card.id, defenderCardVisible: true };
                          // In 2.3: AI reacts after player shows card
                          if (prepData.scenario === '2.3') {
                             const ai = characters.find(c => c.id === prepData.attackerId)!;
                             const aiCard = getAICard(ai);
                             newPrep.attackerCardId = aiCard?.id || null;
                             newPrep.attackerCardVisible = true;
                          }
                          setPrepData(newPrep);
                        }
                      } else {
                        setSelectedCardId(card.id);
                      }
                    }}
                    className={`flex-shrink-0 w-32 p-3 rounded-xl border-2 transition-all text-left relative group ${
                      (selectedCardId === card.id || (isPrep && (prepData?.attackerCardId === card.id || prepData?.defenderCardId === card.id))) ? 'bg-emerald-900/40 border-emerald-500 -translate-y-2' : 'bg-zinc-800/50 border-zinc-700 hover:border-zinc-500'
                    } ${((!isActing && !isSetup && !isPrep) || !canAfford || isBroken) ? 'opacity-40 grayscale cursor-not-allowed' : ''}`}
                  >
                    <div className="flex justify-between items-start mb-2">
                      <span className="text-[11px] font-bold leading-tight">{card.name}</span>
                      <span className="text-[10px] font-black text-emerald-500">-{card.cost}</span>
                    </div>
                    <div className="space-y-1.5">
                      {card.dice.map((d, i) => (
                        <div key={i} className="flex items-center justify-between text-[10px] bg-black/30 p-1 rounded">
                          {renderDieIcon(d.type)}
                          <span className="font-mono font-bold">{d.value}</span>
                        </div>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="col-span-3 flex flex-col gap-4 h-full overflow-hidden">
          <div className="flex-1 flex flex-col gap-4 overflow-hidden">
            <h2 className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-2 flex items-center gap-2 flex-shrink-0">
              <div className="w-2 h-2 rounded-full bg-rose-500" />
              敌方队伍
            </h2>
            <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-4">
              {characters.filter(c => c.team === 'enemy').map(char => {
                const player = characters.find(p => p.id === 'p1')!;

                return (
                  <div key={char.id} className="space-y-2">
                    <button 
                      disabled={((phase !== 'action' && phase !== 'setup') || !selectedCardId || (phase === 'action' && actingCharId !== 'p1')) || char.hp <= 0 || player.morale < 0}
                      onClick={() => {
                        handleAction('p1', char.id, selectedCardId!);
                      }}
                      className={`w-full p-4 rounded-2xl border transition-all text-left ${
                        actingCharId === char.id ? 'bg-zinc-800/80 border-rose-500 scale-[1.02]' : 'bg-zinc-900/40 border-zinc-800'
                      } ${char.hp <= 0 ? 'opacity-40 grayscale' : 'hover:border-rose-500/50'} ${
                        (phase === 'setup' && selectedCardId) ? 'ring-2 ring-emerald-500/30' : ''
                      }`}
                    >
                    <div className="flex justify-between items-start mb-3">
                      <span className="font-bold text-sm">{char.name}</span>
                      <span className="text-[10px] font-mono text-zinc-500">敏捷: {char.agility}</span>
                    </div>
                    
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] font-bold uppercase">
                          <span className="text-emerald-400">生命值</span>
                          <span>{char.hp}/{char.maxHp}</span>
                        </div>
                        <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                          <motion.div animate={{ width: `${(char.hp / char.maxHp) * 100}%` }} className="h-full bg-emerald-500" />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] font-bold uppercase">
                          <span className={char.morale >= 0 ? 'text-emerald-400' : 'text-rose-400'}>势气</span>
                          <span>{char.morale}</span>
                        </div>
                        {renderMoraleBar(char.morale)}
                      </div>

                      <div className="pt-2 border-t border-zinc-800/50">
                        <div className="text-[8px] font-bold text-zinc-600 uppercase mb-1.5 tracking-widest">持有手牌</div>
                        <div className="flex flex-wrap gap-1">
                          {char.hand.map(card => {
                            const canAfford = char.morale - card.cost >= -15;
                            return (
                              <div key={card.id} className="relative group/card">
                                <div 
                                  className={`px-1.5 py-0.5 rounded-[4px] text-[8px] font-bold border transition-all cursor-help ${
                                    canAfford 
                                      ? 'bg-zinc-800/50 border-zinc-700 text-zinc-400'
                                      : 'bg-zinc-900/20 border-zinc-800/50 text-zinc-600 opacity-50'
                                  }`}
                                >
                                  {card.name.slice(0, 4)}
                                </div>
                                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover/card:block z-50 bg-zinc-900 border border-zinc-700 p-2 rounded-lg shadow-2xl min-w-[100px]">
                                  <div className="text-[10px] font-bold mb-1 border-b border-zinc-800 pb-1 flex justify-between">
                                    <span>{card.name}</span>
                                    <span className="text-rose-500">-{card.cost}</span>
                                  </div>
                                  <div className="space-y-1">
                                    {card.dice.map((d, i) => (
                                      <div key={i} className="flex items-center justify-between gap-2">
                                        {renderDieIcon(d.type)}
                                        <span className="text-[10px] font-mono font-bold">{d.value}</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="h-1/3 bg-zinc-900/40 rounded-3xl border border-zinc-800 p-4 flex flex-col">
            <div className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mb-3">战斗日志</div>
            <div className="flex-1 overflow-y-auto space-y-2 pr-2 custom-scrollbar text-[11px] font-mono">
              {logs.map(log => (
                <div key={log.id} className={`border-l-2 pl-2 py-0.5 ${
                  log.type === 'damage' ? 'border-rose-500 text-rose-200' :
                  log.type === 'morale' ? 'border-emerald-500 text-emerald-200' :
                  log.type === 'warning' ? 'border-amber-500 text-amber-200' :
                  'border-zinc-700 text-zinc-400'
                }`}>
                  {log.message}
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 5px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #27272a; border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #3f3f46; }

        .custom-scrollbar-h::-webkit-scrollbar { height: 8px; }
        .custom-scrollbar-h::-webkit-scrollbar-track { background: rgba(255,255,255,0.05); border-radius: 10px; }
        .custom-scrollbar-h::-webkit-scrollbar-thumb { background: #3f3f46; border-radius: 10px; border: 2px solid #18181b; }
        .custom-scrollbar-h::-webkit-scrollbar-thumb:hover { background: #52525b; }
        
        /* Firefox */
        .custom-scrollbar { scrollbar-width: thin; scrollbar-color: #27272a transparent; }
        .custom-scrollbar-h { scrollbar-width: thin; scrollbar-color: #3f3f46 transparent; }
      `}</style>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
