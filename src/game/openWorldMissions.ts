export type OpenWorldMissionType = 'taxi' | 'cargo' | 'radar' | 'escape' | 'sky' | 'stunt';

export interface OpenWorldMissionTemplate {
  id: string;
  type: OpenWorldMissionType;
  title: string;
  subtitle: string;
  rewardCr: number;
  repReward: number;
  durationSec: number;
  minSpeedKmh?: number;
  minAltM?: number;
}

export interface ActiveMissionSnapshot {
  id: string;
  type: OpenWorldMissionType;
  title: string;
  subtitle: string;
  rewardCr: number;
  repReward: number;
  timeLeftSec: number;
  distanceM: number;
  completed: boolean;
  minSpeedKmh?: number;
  minAltM?: number;
  pinX: number;
  pinY: number;
}

export const OPEN_WORLD_MISSIONS: OpenWorldMissionTemplate[] = [
  {
    id: 'pathao-express',
    type: 'taxi',
    title: 'Pathao Express Drop',
    subtitle: 'Pick up & reach the village waypoint',
    rewardCr: 350,
    repReward: 80,
    durationSec: 95,
  },
  {
    id: 'momo-cargo-run',
    type: 'cargo',
    title: 'Momo & Cargo Rush',
    subtitle: 'Deliver hot supplies to the golden beacon',
    rewardCr: 450,
    repReward: 100,
    durationSec: 75,
  },
  {
    id: 'highway-radar-trap',
    type: 'radar',
    title: 'Highway Speed Trap',
    subtitle: 'Pass the beacon above 130 km/h',
    rewardCr: 320,
    repReward: 90,
    durationSec: 80,
    minSpeedKmh: 130,
  },
  {
    id: 'police-escape',
    type: 'escape',
    title: 'Outrun Police Patrol',
    subtitle: 'Survive the 2-star pursuit for 22s',
    rewardCr: 520,
    repReward: 140,
    durationSec: 22,
  },
  {
    id: 'sky-recon-flyover',
    type: 'sky',
    title: 'Himalaya Sky Recon',
    subtitle: 'Fly above 30m across the valley marker',
    rewardCr: 600,
    repReward: 160,
    durationSec: 110,
    minAltM: 30,
  },
  {
    id: 'stunt-showcase',
    type: 'stunt',
    title: 'Cliffside Stunt Run',
    subtitle: 'Reach the ridge marker above 95 km/h',
    rewardCr: 340,
    repReward: 95,
    durationSec: 85,
    minSpeedKmh: 95,
  },
];
