export const panisRewardDirectory = 'Panis-and-Ludi-Brand-Kit/reward/';

const rewards = new Map([
  [1, ['Certificate of Victory', 'reward-certificate.png']],
  [5, ['Bronze medal', 'reward-bronze.png']],
  [10, ['Silver medal', 'reward-silver.png']],
  [25, ['Gold medal', 'reward-gold.png']],
  [50, ['Championship cup', 'reward-cup.png']]
]);

export function panisMilestone(wins) {
  return rewards.has(wins) ? wins : null;
}

export function panisRewardArt(milestone, catalog) {
  const reward = rewards.get(milestone);
  if (!reward) return null;
  const [label, filename] = reward;
  const configured = catalog?.rewards?.[milestone];
  return { label: configured?.label || label,
    path: configured?.image === filename ? panisRewardDirectory + filename : null };
}
