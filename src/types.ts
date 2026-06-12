export type SeagullType = 'standard' | 'sprinter' | 'heavy' | 'swooper';

export interface Seagull {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  type: SeagullType;
  state: 'diving' | 'dizzy' | 'fleeing';
  hp: number;
  maxHp: number;
  flapFrame: number;
  flapDirection: number;
  angle: number;
  rotationalVelocity: number;
  stolenFryIndex: number | null; // index of the fry stolen by this seagull
}

export interface BeachBall {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  rotSpeed: number;
  bounces: number;
}

export interface Particle {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  radius: number;
  alpha: number;
  decay: number;
  type: 'feather' | 'star' | 'dust';
  gravity?: number;
}

export interface Fry {
  id: number;
  xOffset: number; // visual offset from container center
  yOffset: number;
  angle: number;
  length: number;
  color: string;
  isStolen: boolean;
}

export interface GameStats {
  score: number;
  seagullsHit: number;
  ballsLaunched: number;
  friesRemaining: number;
  accuracy: number; // percentage
  wave: number;
}
