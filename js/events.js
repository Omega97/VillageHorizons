// ===== Event Phase — Adverse effects from deck draw =====

const EVENT_CHANCE_STEP = 0.05; // How much the event chance grows every year (default = 0.05)
const SURVIVAL_CHANCE = 0.5;    // Chance that each unit hit by a disaster survives (default = 0.5)
const SURVIVAL_TEXT = `Each one has a ${SURVIVAL_CHANCE * 100}% chance to survive, but at least one is lost.`;

/** Chance of an event at the end of a year: 0% in year 1, 5% in year 2... 100% from year 21 */
function getEventChance(yearEnded) {
  return Math.min(1, Math.max(0, EVENT_CHANCE_STEP * (yearEnded - 1)));
}

function getEventSeverity(year) {
  return 1 + Math.floor((year - 1) / 3);
}

/** Chance and severity of the event at the end of a year. It comes after the market, when the next year has already begun */
function getEventRisk(year) {
  return { chance: getEventChance(year), severity: getEventSeverity(year + 1) };
}

const EVENT_SKIP_COST = 20; // Gold to avoid a disaster, multiplied by the era (default = 20)

function getEventSkipCost() {
  return EVENT_SKIP_COST * game.era;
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

/** Each item survives or not on its own, but at least one is lost (if there are any). Returns the ones that are lost */
function sampleLosses(items) {
  const lost = items.filter(() => Math.random() >= SURVIVAL_CHANCE);
  return lost.length > 0 || items.length === 0 ? lost : [pickRandom(items)];
}

/** How many units are lost, out of the ones at risk */
function sampleLossCount(atRisk) {
  return sampleLosses(Array(Math.max(0, atRisk)).fill(null)).length;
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
  const atRisk = shuffleArray(game.board.getStructuresOfType(type)).slice(0, count);
  const targets = sampleLosses(atRisk);
  const details = [];
  targets.forEach(({ q, r }) => {
    game.board.removeStructure(q, r);
    details.push(`${type} at (${q}, ${r}) destroyed`);
  });
  return { destroyed: targets.length, atRisk: atRisk.length, details };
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

  const atRisk = shuffleArray(candidates).slice(0, count);
  const targets = sampleLosses(atRisk);
  const details = [];
  targets.forEach(({ q, r }) => {
    const result = board.burnTile(q, r);
    if (result.hadStructure) details.push(`Structure burned at (${q}, ${r})`);
    if (result.terrainChanged) details.push(`Forest burned at (${q}, ${r})`);
  });
  return { burned: targets.length, atRisk: atRisk.length, details };
}

function applyResourcePenalty(game, resource, amount, label) {
  const before = game[resource];
  const lost = sampleLossCount(Math.min(before, amount));
  game[resource] = before - lost;
  return {
    lost,
    message: lost > 0 ? `Lost ${lost} ${label}` : `No ${label} to lose`,
  };
}

function applyCitizenLoss(game, count) {
  const before = game.citizens;
  const lost = sampleLossCount(Math.min(count, before - 1)); // At least 1 survives
  game.citizens = before - lost;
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
    describe: (s) => `Forest fire spreads! It hits up to ${s} owned forest tile(s), and any structures on them. ${SURVIVAL_TEXT}`,
    apply(game, severity) {
      const result = burnRandomForestTiles(game, severity);
      const details = [...result.details];
      let attenuated = false;
      let message = '';

      if (result.atRisk === 0) {
        attenuated = true;
        const fallback = applyResourcePenalty(game, 'wood', 1, 'Wood');
        details.push(fallback.message);
        message = '🔥 Wildfire! No forests to burn — your Wood is at risk instead.';
      } else {
        message = `🔥 Wildfire! ${result.burned} tile(s) scorched.`;
      }

      return { title: this.title, message, attenuated, details };
    },
  },

  Food: {
    title: 'Blight',
    describe: (s) => `Crop blight hits up to ${s} Field(s). ${SURVIVAL_TEXT}`,
    apply(game, severity) {
      const result = destroyRandomStructures(game, 'Field', severity);
      const details = [...result.details];
      let attenuated = false;

      if (result.atRisk === 0) {
        attenuated = true;
        const fallback = applyResourcePenalty(game, 'food', 2 * severity, 'Food');
        details.push(fallback.message);
        return {
          title: this.title,
          message: '🌾 Blight! No fields to destroy — food stores are at risk instead.',
          attenuated,
          details,
        };
      }

      return {
        title: this.title,
        message: `🌾 Blight! ${result.destroyed} Field(s) destroyed.`,
        attenuated: false,
        details,
      };
    },
  },

  Gold: {
    title: 'Heavy Tax',
    describe: (s) => `Corrupt officials try to seize up to ${2 * s} Gold. ${SURVIVAL_TEXT}`,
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
    describe: (s) => `A landslide hits up to ${s} Stone in your stockpile. ${SURVIVAL_TEXT}`,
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
    describe: (s) => `Fire hits up to ${s} House(s). ${SURVIVAL_TEXT}`,
    apply(game, severity) {
      const result = destroyRandomStructures(game, 'House', severity);
      const details = [...result.details];
      let attenuated = false;

      if (result.atRisk === 0) {
        attenuated = true;
        const fallback = applyResourcePenalty(game, 'gold', 2 * severity, 'Gold');
        details.push(fallback.message);
        return {
          title: this.title,
          message: '🔥 Urban Fire! No houses to burn — valuables are at risk instead.',
          attenuated,
          details,
        };
      }

      return {
        title: this.title,
        message: `🔥 Urban Fire! ${result.destroyed} House(s) destroyed.`,
        attenuated: false,
        details,
      };
    },
  },

  Field: {
    title: 'Drought',
    describe: (s) => `Drought hits up to ${s} Field(s). ${SURVIVAL_TEXT}`,
    apply(game, severity) {
      const result = destroyRandomStructures(game, 'Field', severity);
      const details = [...result.details];
      let attenuated = false;

      if (result.atRisk === 0) {
        attenuated = true;
        const fallback = applyResourcePenalty(game, 'food', 2 * severity, 'Food');
        details.push(fallback.message);
        return {
          title: this.title,
          message: '☀️ Drought! No fields left — food reserves are at risk.',
          attenuated,
          details,
        };
      }

      return {
        title: this.title,
        message: `☀️ Drought! ${result.destroyed} Field(s) withered.`,
        attenuated: false,
        details,
      };
    },
  },

  Citizen: {
    title: 'Plague',
    describe: (s) => `Disease hits up to ${s} villager(s), but never the last one. ${SURVIVAL_TEXT}`,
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
    describe: () => (getStructureCount('Granary') > 0
      ? `Rats infest all your Granaries. ${SURVIVAL_TEXT}`
      : `With no Granary to infest, rats attack all your Food. ${SURVIVAL_TEXT}`),
    apply(game) {
      // All the Granaries are at risk, whatever the severity
      const { destroyed, details } = destroyRandomStructures(game, 'Granary', getStructureCount('Granary'));
      if (destroyed > 0) return { title: this.title, message: `🐀 Rats! ${destroyed} ${destroyed === 1 ? 'Granary' : 'Granaries'} destroyed.`, attenuated: false, details };
      const result = applyResourcePenalty(game, 'food', game.food, 'Food');
      return {
        title: this.title,
        message: `🐀 Rats! ${result.message}.`,
        attenuated: true,
        details: [result.message],
      };
    },
  },

  Bridge: {
    title: 'Storm',
    describe: (s) => (getStructureCount('Bridge') > 0
      ? 'A storm destroys one Bridge.'
      : `A storm hits up to ${2 * s} Wood. ${SURVIVAL_TEXT}`),
    apply(game, severity) {
      const { destroyed, details } = destroyRandomStructures(game, 'Bridge', 1);
      if (destroyed > 0) return { title: this.title, message: '⛈️ Storm! A Bridge is destroyed.', attenuated: false, details };
      const result = applyResourcePenalty(game, 'wood', 2 * severity, 'Wood');
      return {
        title: this.title,
        message: `⛈️ Storm! ${result.message}.`,
        attenuated: true,
        details: [result.message],
      };
    },
  },

  Expand: {
    title: 'Border Raid',
    describe: (s) => `Invaders attack up to ${s} border tile(s) without structures. ${SURVIVAL_TEXT}`,
    apply(game, severity) {
      const candidates = game.board.getBorderOwnedTilesWithoutStructures();
      const atRisk = shuffleArray(candidates).slice(0, severity);
      const targets = sampleLosses(atRisk);
      const details = [];

      targets.forEach(({ q, r }) => {
        game.board.unclaimTile(q, r);
        details.push(`Territory lost at (${q}, ${r})`);
      });

      if (atRisk.length === 0) {
        const fallback = applyResourcePenalty(game, 'gold', severity, 'Gold');
        details.push(fallback.message);
        return {
          title: this.title,
          message: '⚔️ Border Raid! No vulnerable borders — your Gold is at risk instead.',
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
    describe: (s) => `A runaway blaze hits up to ${s} forest tile(s), prioritizing areas near buildings. ${SURVIVAL_TEXT}`,
    apply(game, severity) {
      const result = burnRandomForestTiles(game, severity, true);
      const details = [...result.details];
      let attenuated = false;

      if (result.atRisk === 0) {
        attenuated = true;
        const fallback = applyResourcePenalty(game, 'wood', severity, 'Wood');
        details.push(fallback.message);
        return {
          title: this.title,
          message: '🔥 Uncontrolled Blaze! Timber stockpiles are at risk instead.',
          attenuated,
          details,
        };
      }

      return {
        title: this.title,
        message: `🔥 Uncontrolled Blaze! ${result.burned} tile(s) burned.`,
        attenuated: false,
        details,
      };
    },
  },
};

// The better versions of a card have the same disaster
ADVERSE_EFFECTS.Food_2 = ADVERSE_EFFECTS.Food_3 = ADVERSE_EFFECTS.Food;
