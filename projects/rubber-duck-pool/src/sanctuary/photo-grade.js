export function evaluateFieldPhoto({
  framedDucks = [],
  palPairsInFrame = 0,
  godRaysActive = false,
  mineralActive = false,
} = {}) {
  const count = framedDucks.length;
  let score = Math.min(36, count * 9);
  const tags = [];

  if (count >= 4) {
    score += 18;
    tags.push('flock');
  }
  const specials = framedDucks.filter((d) => d.isSpecial).length;
  if (specials > 0) {
    score += Math.min(20, specials * 10);
    tags.push('rare_duck');
  }
  const hatted = framedDucks.filter((d) => d.hasHat).length;
  if (hatted > 0) {
    score += Math.min(16, hatted * 6);
    tags.push('dressed_up');
  }
  const actionPoses = framedDucks.filter((d) => d.pose && d.pose !== 'idle').length;
  if (actionPoses > 0) {
    score += Math.min(22, actionPoses * 14);
    tags.push('action_pose');
  }
  if (palPairsInFrame > 0) {
    score += Math.min(20, palPairsInFrame * 14);
    tags.push('pool_pals');
  }
  if (godRaysActive) {
    score += 14;
    tags.push('god_rays');
  }
  if (mineralActive) {
    score += 10;
    tags.push('mineral_spa');
  }

  const stars = score >= 78 ? 3 : score >= 42 ? 2 : 1;
  const rewardShells = stars === 3 ? 16 : stars === 2 ? 9 : 4;
  const gradeKey = stars === 3 ? 'photo.grade3' : stars === 2 ? 'photo.grade2' : 'photo.grade1';

  return {
    stars,
    score: Math.min(120, score),
    rewardShells,
    gradeKey,
    framedCount: count,
    tags,
  };
}
