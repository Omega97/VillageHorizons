// ===== Event Phase — Adverse effects from deck draw =====

const EVENT_CHANCE_STEP = 0.05; // How much the event chance grows every year (default = 0.05)

/** Chance of an event at the end of a year: 0% in year 1, 5% in year 2... 100% from year 21 */
function getEventChance(yearEnded) {
  return Math.min(1, Math.max(0, EVENT_CHANCE_STEP * (yearEnded - 1)));
}

function getEventSeverity(year) {
  return 1 + Math.floor((year - 1) / 3);
}

function drawEventCard(playerCards) {
  if (!playerCards || playerCards.length === 0) return null;
  return playerCards[Math.floor(Math.random() * playerCards.length)];
}

function pickRandom(items) {
  if (!items || items.length === 0) return null;
  return items[Math.floor(Math.random() * items.length)];
}

function shuffleArray(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getAdverseMeta(cardId, severity) {
  const effect = ADVERSE_EFFECTS[cardId];
  if (!effect) {
    return {
      title: 'Strange Omen',
      description: 'An unknown force stirs, but nothing happens... yet.',
    };
  }
  return {
    title: effect.title,
    description: effect.describe(severity),
  };
}

function getStructureCount(type) {
  return game.board.getStructuresOfType(type).length;
}

function resolveAdverseEffect(game, cardId, severity) {
  const effect = ADVERSE_EFFECTS[cardId];
  if (!effect) {
    return {
      title: 'Strange Omen',
      message: 'The spirits are silent. No disaster this time.',
      attenuated: true,
      details: [],
    };
  }
  return effect.apply(game, severity);
}

function destroyRandomStructures(game, type, count) {
  const targets = shuffleArray(game.board.getStructuresOfType(type)).slice(0, count);
  const details = [];
  targets.forEach(({ q, r }) => {
    game.board.removeStructure(q, r);
    details.push(`${type} at (${q}, ${r}) destroyed`);
  });
  return { destroyed: targets.length, details, requested: count };
}

function burnRandomForestTiles(game, count, preferStructureAdjacent = false) {
  const board = game.board;
  let candidates = board.getOwnedTiles(tile => tile.type === 'Woods' || tile.type === 'Oak');

  if (preferStructureAdjacent && candidates.length > 0) {
    const priority = candidates.filter(({ q, r }) => (
      getHexNeighbors(q, r).some(key => board.structures.has(key))
    ));
    if (priority.length > 0) candidates = priority;
  }

  const targets = shuffleArray(candidates).slice(0, count);
  const details = [];
  targets.forEach(({ q, r }) => {
    const result = board.burnTile(q, r);
    if (result.hadStructure) details.push(`Structure burned at (${q}, ${r})`);
    if (result.terrainChanged) details.push(`Forest burned at (${q}, ${r})`);
  });
  return { burned: targets.length, details, requested: count };
}

function applyResourcePenalty(game, resource, amount, label) {
  const before = game[resource];
  game[resource] = Math.max(0, before - amount);
  const lost = before - game[resource];
  return {
    lost,
    message: lost > 0 ? `Lost ${lost} ${label}` : `No ${label} to lose`,
  };
}

function applyCitizenLoss(game, count) {
  const before = game.citizens;
  const survivors = Math.max(1, before - count);
  game.citizens = survivors;
  const lost = before - survivors;
  return {
    lost,
    message: lost > 0
      ? `${lost} villager(s) fell ill and perished`
      : 'The village resisted the outbreak',
  };
}

function applyApDebuff(game, severity, basePenalty) {
  const extra = severity >= 3 ? 1 : 0;
  const penalty = basePenalty + extra;
  game.eventDebuffs.apPenalty = (game.eventDebuffs.apPenalty || 0) + penalty;
  return {
    penalty,
    message: `Next turn: -${penalty} AP`,
  };
}

const ADVERSE_EFFECTS = {
  Wood: {
    title: 'Wildfire',
    describe: (s) => `Forest fire spreads! Burns up to ${s} owned forest tile(s) and any structures on them.`,
    apply(game, severity) {
      const result = burnRandomForestTiles(game, severity);
      const details = [...result.details];
      let attenuated = false;
      let message = '';

      if (result.burned === 0) {
        attenuated = true;
        const fallback = applyResourcePenalty(game, 'wood', 1, 'Wood');
        details.push(fallback.message);
        message = '🔥 Wildfire! No forests to burn — you lose 1 Wood instead.';
      } else {
        message = `🔥 Wildfire! ${result.burned} tile(s) scorched.`;
      }

      return { title: this.title, message, attenuated, details };
    },
  },

  Food: {
    title: 'Blight',
    describe: (s) => `Crop blight destroys up to ${s} Field(s).`,
    apply(game, severity) {
      const result = destroyRandomStructures(game, 'Field', severity);
      const details = [...result.details];
      let attenuated = false;

      if (result.destroyed === 0) {
        attenuated = true;
        const fallback = applyResourcePenalty(game, 'food', 2 * severity, 'Food');
        details.push(fallback.message);
        return {
          title: this.title,
          message: '🌾 Blight! No fields to destroy — food stores spoil instead.',
          attenuated,
          details,
        };
      }

      return {
        title: this.title,
        message: `🌾 Blight! ${result.destroyed} Field(s) destroyed.`,
        attenuated,
        details,
      };
    },
  },

  Gold: {
    title: 'Heavy Tax',
    describe: (s) => `Corrupt officials seize ${2 * s} Gold.`,
    apply(game, severity) {
      const amount = 2 * severity;
      const result = applyResourcePenalty(game, 'gold', amount, 'Gold');
      return {
        title: this.title,
        message: `💰 Heavy Tax! ${result.message}.`,
        attenuated: result.lost === 0,
        details: [result.message],
      };
    },
  },

  Stone: {
    title: 'Landslide',
    describe: (s) => `A landslide buries ${s} Stone from your stockpile.`,
    apply(game, severity) {
      const result = applyResourcePenalty(game, 'stone', severity, 'Stone');
      return {
        title: this.title,
        message: `🪨 Landslide! ${result.message}.`,
        attenuated: result.lost === 0,
        details: [result.message],
      };
    },
  },

  House: {
    title: 'Urban Fire',
    describe: (s) => `Fire engulfs up to ${s} House(s).`,
    apply(game, severity) {
      const result = destroyRandomStructures(game, 'House', severity);
      const details = [...result.details];
      let attenuated = false;

      if (result.destroyed === 0) {
        attenuated = true;
        const fallback = applyResourcePenalty(game, 'gold', 2 * severity, 'Gold');
        details.push(fallback.message);
        return {
          title: this.title,
          message: '🔥 Urban Fire! No houses burned — valuables lost instead.',
          attenuated,
          details,
        };
      }

      return {
        title: this.title,
        message: `🔥 Urban Fire! ${result.destroyed} House(s) destroyed.`,
        attenuated,
        details,
      };
    },
  },

  Field: {
    title: 'Drought',
    describe: (s) => `Drought withers up to ${s} Field(s).`,
    apply(game, severity) {
      const result = destroyRandomStructures(game, 'Field', severity);
      const details = [...result.details];
      let attenuated = false;

      if (result.destroyed === 0) {
        attenuated = true;
        const fallback = applyResourcePenalty(game, 'food', 2 * severity, 'Food');
        details.push(fallback.message);
        return {
          title: this.title,
          message: '☀️ Drought! No fields left — food reserves dry up.',
          attenuated,
          details,
        };
      }

      return {
        title: this.title,
        message: `☀️ Drought! ${result.destroyed} Field(s) withered.`,
        attenuated,
        details,
      };
    },
  },

  Citizen: {
    title: 'Plague',
    describe: (s) => `Disease kills up to ${s} villager(s) (at least 1 survivor remains).`,
    apply(game, severity) {
      const result = applyCitizenLoss(game, severity);
      return {
        title: this.title,
        message: `🤒 Plague! ${result.message}.`,
        attenuated: result.lost === 0,
        details: [result.message],
      };
    },
  },

  Draw_3: {
    title: 'Panic',
    describe: (s) => {
      const penalty = 2 + (s >= 3 ? 1 : 0);
      return `Mass panic — next turn starts with ${penalty} fewer AP.`;
    },
    apply(game, severity) {
      const result = applyApDebuff(game, severity, 2);
      return {
        title: this.title,
        message: `😱 Panic! ${result.message}.`,
        attenuated: false,
        details: [result.message],
      };
    },
  },

  Granary: {
    title: 'Rats',
    describe: () => {
      const n = getStructureCount('Granary');
      return n === 0 ? 'With no Granary to protect it, rats eat all your Food.' : `Rats eat 1/${n + 1} of your Food. More Granaries protect it better.`;
    },
    apply(game) {
      const amount = Math.ceil(game.food / (getStructureCount('Granary') + 1));
      const result = applyResourcePenalty(game, 'food', amount, 'Food');
      return {
        title: this.title,
        message: `🐀 Rats! ${result.message}.`,
        attenuated: result.lost === 0,
        details: [result.message],
      };
    },
  },

  Expand: {
    title: 'Border Raid',
    describe: (s) => `Invaders seize up to ${s} border tile(s) without structures.`,
    apply(game, severity) {
      const candidates = game.board.getBorderOwnedTilesWithoutStructures();
      const targets = shuffleArray(candidates).slice(0, severity);
      const details = [];

      targets.forEach(({ q, r }) => {
        game.board.unclaimTile(q, r);
        details.push(`Territory lost at (${q}, ${r})`);
      });

      if (targets.length === 0) {
        const fallback = applyResourcePenalty(game, 'gold', severity, 'Gold');
        details.push(fallback.message);
        return {
          title: this.title,
          message: '⚔️ Border Raid! No vulnerable borders — tribute paid in Gold.',
          attenuated: true,
          details,
        };
      }

      return {
        title: this.title,
        message: `⚔️ Border Raid! ${targets.length} tile(s) lost.`,
        attenuated: false,
        details,
      };
    },
  },

  Axe: {
    title: 'Uncontrolled Blaze',
    describe: (s) => `A runaway blaze burns up to ${s} forest tile(s), prioritizing areas near buildings.`,
    apply(game, severity) {
      const result = burnRandomForestTiles(game, severity, true);
      const details = [...result.details];
      let attenuated = false;

      if (result.burned === 0) {
        attenuated = true;
        const fallback = applyResourcePenalty(game, 'wood', severity, 'Wood');
        details.push(fallback.message);
        return {
          title: this.title,
          message: '🔥 Uncontrolled Blaze! Timber stockpiles catch fire instead.',
          attenuated,
          details,
        };
      }

      return {
        title: this.title,
        message: `🔥 Uncontrolled Blaze! ${result.burned} tile(s) burned.`,
        attenuated,
        details,
      };
    },
  },
};

// The better versions of a card have the same disaster
ADVERSE_EFFECTS.Food_2 = ADVERSE_EFFECTS.Food_3 = ADVERSE_EFFECTS.Food;
