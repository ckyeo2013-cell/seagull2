import React, { useState, useEffect, useRef } from 'react';
import { 
  Volume2, 
  VolumeX, 
  Play, 
  RotateCcw, 
  Sparkles, 
  Trophy, 
  Award, 
  Gamepad2, 
  Pause, 
  Skull,
  MousePointerClick,
  CircleHelp,
  ArrowRight
} from 'lucide-react';
import { Seagull, BeachBall, Particle, Fry, GameStats } from '../types';
import { audioSystem } from '../utils/audio';

// Constants for Virtual Canvas Resolution (800x600 coordinate system)
const V_WIDTH = 800;
const V_HEIGHT = 600;

// Slingshot pouch natural rest position
const SLINGSHOT_X = 400;
const SLINGSHOT_Y = 480;
const PUNCH_RADIUS = 30; // Active click area for slingshot pouch

export default function GameCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  // Game States
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [gameOver, setGameOver] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [showHowToPlay, setShowHowToPlay] = useState<boolean>(true);
  
  // Stats
  const [stats, setStats] = useState<GameStats>({
    score: 0,
    seagullsHit: 0,
    ballsLaunched: 0,
    friesRemaining: 6,
    accuracy: 100,
    wave: 1
  });
  
  const [highScore, setHighScore] = useState<number>(() => {
    const saved = localStorage.getItem('seagull_swipe_highscore');
    return saved ? parseInt(saved, 10) : 0;
  });

  const [comboMultiplier, setComboMultiplier] = useState<number>(1);
  const [comboTimer, setComboTimer] = useState<number>(0);

  // References to keep game loop running without rebuilding closures
  const stateRef = useRef<{
    seagulls: Seagull[];
    balls: BeachBall[];
    particles: Particle[];
    fries: Fry[];
    activeBall: { x: number; y: number; isDragging: boolean; dragX: number; dragY: number } | null;
    floatingTexts: { id: string; x: number; y: number; text: string; color: string; size: number; alpha: number; duration: number }[];
    spawnTimer: number;
    gullsSpawnedThisWave: number;
    totalGullsInWave: number;
    gullsDefeatedThisWave: number;
    waveTransitionTimer: number;
    isWaveActive: boolean;
    lastTime: number;
    score: number;
    hits: number;
    shots: number;
    wave: number;
    reloadingTimer: number;
  }>({
    seagulls: [],
    balls: [],
    particles: [],
    fries: Array.from({ length: 6 }, (_, i) => ({
      id: i,
      xOffset: (i - 2.5) * 22, // space them around center plate
      yOffset: 560 + (Math.random() - 0.5) * 8,
      angle: -0.15 + (i * 0.05) + (Math.random() - 0.5) * 0.1,
      length: 50 + Math.random() * 12,
      color: i % 2 === 0 ? '#fbbf24' : '#f59e0b', // appetizing golden yellow variations
      isStolen: false
    })),
    activeBall: {
      x: SLINGSHOT_X,
      y: SLINGSHOT_Y,
      isDragging: false,
      dragX: SLINGSHOT_X,
      dragY: SLINGSHOT_Y
    },
    floatingTexts: [],
    spawnTimer: 0,
    gullsSpawnedThisWave: 0,
    totalGullsInWave: 5,
    gullsDefeatedThisWave: 0,
    waveTransitionTimer: 0,
    isWaveActive: false,
    lastTime: 0,
    score: 0,
    hits: 0,
    shots: 0,
    wave: 1,
    reloadingTimer: 0
  });

  // Track cursor coordinates mapped from visual canvas to virtual coordinate space
  const [isDragLoading, setIsDragLoading] = useState<boolean>(false);

  // Initialize and load hi-scores
  useEffect(() => {
    audioSystem.setMute(isMuted);
  }, [isMuted]);

  // Restart the full game
  const handleRestart = () => {
    // Re-initialize fries
    const freshFries = Array.from({ length: 6 }, (_, i) => ({
      id: i,
      xOffset: (i - 2.5) * 24,
      yOffset: 555 + (Math.random() - 0.5) * 10,
      angle: -0.15 + (i * 0.06) + (Math.random() - 0.5) * 0.08,
      length: 50 + Math.random() * 15,
      color: i % 2 === 0 ? '#fcc32a' : '#efa313',
      isStolen: false
    }));

    stateRef.current = {
      seagulls: [],
      balls: [],
      particles: [],
      fries: freshFries,
      activeBall: {
        x: SLINGSHOT_X,
        y: SLINGSHOT_Y,
        isDragging: false,
        dragX: SLINGSHOT_X,
        dragY: SLINGSHOT_Y
      },
      floatingTexts: [{
        id: 'start-text',
        x: 400,
        y: 250,
        text: 'WAVE 1 START!',
        color: '#f59e0b',
        size: 30,
        alpha: 1,
        duration: 90
      }],
      spawnTimer: 60,
      gullsSpawnedThisWave: 0,
      totalGullsInWave: 5,
      gullsDefeatedThisWave: 0,
      waveTransitionTimer: 0,
      isWaveActive: true,
      lastTime: performance.now(),
      score: 0,
      hits: 0,
      shots: 0,
      wave: 1,
      reloadingTimer: 0
    };

    setStats({
      score: 0,
      seagullsHit: 0,
      ballsLaunched: 0,
      friesRemaining: 6,
      accuracy: 100,
      wave: 1
    });

    setGameOver(false);
    setIsPaused(false);
    setIsPlaying(true);
    setShowHowToPlay(false);
  };

  const toggleSound = () => {
    setIsMuted(!isMuted);
  };

  // Convert client coordinate to Canvas virtual space
  const getMappedCoords = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    // scale from the DOM size to the virtual canvas resolution (800x600)
    const x = ((clientX - rect.left) / rect.width) * V_WIDTH;
    const y = ((clientY - rect.top) / rect.height) * V_HEIGHT;
    return { x, y };
  };

  // Drag listeners
  const handleStartDrag = (clientX: number, clientY: number) => {
    if (!isPlaying || isPaused || gameOver) return;
    const coords = getMappedCoords(clientX, clientY);
    if (!coords) return;

    const game = stateRef.current;
    if (!game.activeBall || game.reloadingTimer > 0) return;

    // Check distance between touch/mouse and active slingshot center
    const dx = coords.x - SLINGSHOT_X;
    const dy = coords.y - SLINGSHOT_Y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist <= PUNCH_RADIUS + 20) {
      game.activeBall.isDragging = true;
      game.activeBall.dragX = coords.x;
      game.activeBall.dragY = coords.y;
      setIsDragLoading(true);
      audioSystem.playSwoosh();
    }
  };

  const handleDragMove = (clientX: number, clientY: number) => {
    const game = stateRef.current;
    if (!game.activeBall || !game.activeBall.isDragging) return;

    const coords = getMappedCoords(clientX, clientY);
    if (!coords) return;

    // Constrain elastic bands
    let dx = coords.x - SLINGSHOT_X;
    let dy = coords.y - SLINGSHOT_Y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    
    const MAX_DRAG = 120;
    if (dist > MAX_DRAG) {
      const angle = Math.atan2(dy, dx);
      game.activeBall.dragX = SLINGSHOT_X + Math.cos(angle) * MAX_DRAG;
      game.activeBall.dragY = SLINGSHOT_Y + Math.sin(angle) * MAX_DRAG;
    } else {
      game.activeBall.dragX = coords.x;
      game.activeBall.dragY = coords.y;
    }
  };

  const handleReleaseDrag = () => {
    const game = stateRef.current;
    if (!game.activeBall || !game.activeBall.isDragging) return;

    game.activeBall.isDragging = false;
    setIsDragLoading(false);

    // Calculate pull back vector
    const dx = SLINGSHOT_X - game.activeBall.dragX;
    const dy = SLINGSHOT_Y - game.activeBall.dragY;
    const dragDistance = Math.sqrt(dx * dx + dy * dy);

    // Minimum drag requirement to avoid accidental small clicks launching
    if (dragDistance < 15) {
      game.activeBall.dragX = SLINGSHOT_X;
      game.activeBall.dragY = SLINGSHOT_Y;
      return;
    }

    // Launch!
    audioSystem.playFling();
    
    // Convert drag length to launching velocity
    const speedMultiplier = 0.15; // physical calibration factor
    const vx = dx * speedMultiplier;
    const vy = dy * speedMultiplier;

    // Add ball to live projectiles list
    const newBall: BeachBall = {
      id: `ball-${Date.now()}-${Math.random()}`,
      x: game.activeBall.dragX,
      y: game.activeBall.dragY,
      vx,
      vy,
      radius: 18,
      angle: Math.random() * Math.PI,
      rotSpeed: (Math.random() - 0.5) * 0.2,
      bounces: 0
    };

    game.balls.push(newBall);
    game.shots += 1;

    // Trigger reload countdown
    game.reloadingTimer = 25; // 25 frames cool-off reload (approx 0.4 seconds)
    
    setStats(prev => ({
      ...prev,
      ballsLaunched: prev.ballsLaunched + 1,
      accuracy: Math.round((prev.seagullsHit / (prev.ballsLaunched + 1)) * 100)
    }));

    game.activeBall.dragX = SLINGSHOT_X;
    game.activeBall.dragY = SLINGSHOT_Y;
  };

  // Main high-performance Game Loop
  useEffect(() => {
    let animationFrameId: number;

    const updateGame = () => {
      const game = stateRef.current;
      const now = performance.now();
      let dt = (now - game.lastTime) / 16.666; // Normalized delta time (1 = 60fps)
      if (dt > 3) dt = 1; // Cap delta to avoid wild teleporting if game loses focus
      game.lastTime = now;

      if (!isPlaying || isPaused || gameOver) return;

      // Ensure at least one fry remains, otherwise game over
      const activeFriesCount = game.fries.filter(f => !f.isStolen).length;
      if (activeFriesCount === 0 && !gameOver) {
        setGameOver(true);
        audioSystem.playGameOver();
        // save high score
        if (game.score > highScore) {
          setHighScore(game.score);
          localStorage.setItem('seagull_swipe_highscore', game.score.toString());
        }
        return;
      }

      // Handle Reloading Animation timer
      if (game.reloadingTimer > 0) {
        game.reloadingTimer -= dt;
      }

      // --- SPOONS OF SEAGULLS & WAVE LOGIC ---
      if (game.isWaveActive) {
        game.spawnTimer -= dt;
        if (game.spawnTimer <= 0 && game.gullsSpawnedThisWave < game.totalGullsInWave) {
          // Spawn a new seagull!
          const typeRand = Math.random();
          let type: 'standard' | 'sprinter' | 'heavy' | 'swooper' = 'standard';
          
          if (game.wave >= 2 && typeRand > 0.70 && typeRand <= 0.85) {
            type = 'sprinter';
          } else if (game.wave >= 3 && typeRand > 0.85 && typeRand <= 0.95) {
            type = 'swooper';
          } else if (game.wave >= 4 && typeRand > 0.95) {
            type = 'heavy';
          }

          // Specific behaviors per type
          let width = 74;
          let height = 48;
          let hp = 1;
          let speedScale = 1.3 + (game.wave * 0.1);

          if (type === 'sprinter') {
            speedScale = 2.4 + (game.wave * 0.15);
            width = 68;
            height = 42;
          } else if (type === 'heavy') {
            speedScale = 0.8 + (game.wave * 0.05);
            width = 95;
            height = 65;
            hp = 2; // Needs 2 hits!
          } else if (type === 'swooper') {
            speedScale = 1.6 + (game.wave * 0.08);
          }

          // Random horizontal entry, dropping down from just above the screen
          const x = 50 + Math.random() * (V_WIDTH - 100);
          const y = -40;

          // Target an active fry
          const activeFries = game.fries.filter(f => !f.isStolen);
          let targetX = V_WIDTH / 2;
          if (activeFries.length > 0) {
            const randomFry = activeFries[Math.floor(Math.random() * activeFries.length)];
            targetX = (V_WIDTH / 2) + randomFry.xOffset;
          }

          // Calculate initial descent vector targeting fries
          const targetY = 560;
          const angleToTarget = Math.atan2(targetY - y, targetX - x);
          const vx = Math.cos(angleToTarget) * speedScale;
          const vy = Math.sin(angleToTarget) * speedScale;

          const newGull: Seagull = {
            id: `gull-${Date.now()}-${Math.random()}`,
            x,
            y,
            vx,
            vy,
            width,
            height,
            type,
            state: 'diving',
            hp,
            maxHp: hp,
            flapFrame: Math.random() * 20,
            flapDirection: 1,
            angle: 0,
            rotationalVelocity: 0,
            stolenFryIndex: null
          };

          game.seagulls.push(newGull);
          game.gullsSpawnedThisWave++;
          
          // Play faint caw on spawn (30% chance or first of wave)
          if (Math.random() < 0.4 || game.gullsSpawnedThisWave === 1) {
            audioSystem.playSeagullCaw();
          }

          // Reset spawn delay based on wavedifficulty
          const baseDelay = Math.max(45, 120 - (game.wave * 12));
          game.spawnTimer = baseDelay + Math.random() * 40;
        }

        // Check wave cleared
        if (game.gullsDefeatedThisWave >= game.totalGullsInWave) {
          game.isWaveActive = false;
          game.waveTransitionTimer = 180; // 3 seconds transition info
          audioSystem.playWaveCleared();

          // Award Wave completions point bonuses
          const remainingFries = game.fries.filter(f => !f.isStolen).length;
          const fryBonus = remainingFries * 250;
          game.score += fryBonus;

          game.floatingTexts.push({
            id: 'bonus-text',
            x: 400,
            y: 220,
            text: `WAVE CLEARED! +${fryBonus} FRY BONUS!`,
            color: '#10b981',
            size: 28,
            alpha: 1,
            duration: 120
          });
        }
      } else {
        // Between waves transition
        game.waveTransitionTimer -= dt;
        if (game.waveTransitionTimer <= 0) {
          // Scale to next wave
          game.wave += 1;
          game.gullsSpawnedThisWave = 0;
          game.gullsDefeatedThisWave = 0;
          game.totalGullsInWave = 4 + (game.wave * 2); // wave scales gulls
          game.isWaveActive = true;
          game.spawnTimer = 60;

          setStats(prev => ({ ...prev, wave: game.wave }));

          game.floatingTexts.push({
            id: `wave-${game.wave}`,
            x: 400,
            y: 250,
            text: `WAVE ${game.wave} START!`,
            color: '#f59e0b',
            size: 32,
            alpha: 1,
            duration: 100
          });
        }
      }

      // --- UPDATE FLOATING SCORE CODES ---
      game.floatingTexts = game.floatingTexts
        .map(t => {
          t.y -= 0.6 * dt; // Float up slightly
          t.duration -= dt;
          if (t.duration < 20) {
            t.alpha = t.duration / 20; // Fade out
          }
          return t;
        })
        .filter(t => t.duration > 0);

      // --- UPDATE PARTICLES ---
      game.particles = game.particles
        .map(p => {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.gravity) p.vy += p.gravity * dt;

          p.alpha -= p.decay * dt;
          return p;
        })
        .filter(p => p.alpha > 0);

      // --- UPDATE BEACH BALL FLIGHT (PROJECTILES) ---
      game.balls = game.balls
        .map(b => {
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          
          // Apply gravity
          const GRAVITY = 0.2;
          b.vy += GRAVITY * dt;

          b.angle += b.rotSpeed * dt;

          // Bounce off left/right boundary walls
          if (b.x < b.radius) {
            b.x = b.radius;
            b.vx = -b.vx * 0.7; // lose some momentum
            b.rotSpeed = -b.rotSpeed * 0.9;
            audioSystem.playBonk();
          } else if (b.x > V_WIDTH - b.radius) {
            b.x = V_WIDTH - b.radius;
            b.vx = -b.vx * 0.7;
            b.rotSpeed = -b.rotSpeed * 0.9;
            audioSystem.playBonk();
          }

          return b;
        })
        // Despawn if falling off screen bottom or side
        .filter(b => b.y < V_HEIGHT + 50);

      // --- UPDATE SEAGULLS & DETECT FRY INTERCEPTIONS ---
      game.seagulls = game.seagulls
        .map(g => {
          g.flapFrame += 0.3 * dt;
          
          if (g.state === 'diving') {
            g.x += g.vx * dt;
            g.y += g.vy * dt;

            // Sprinters have a slight dive wobble
            if (g.type === 'sprinter') {
              g.angle = Math.sin(g.flapFrame * 0.5) * 0.08;
            }

            // Swooper moves in horizontal sine sweeps
            if (g.type === 'swooper') {
              g.x += Math.sin(g.flapFrame * 0.15) * 3.5 * dt;
              g.angle = Math.sin(g.flapFrame * 0.15) * 0.25;
            }

            // Check if seagull reached the bottom/fries
            if (g.y >= 530) {
              const activeFries = game.fries.filter(f => !f.isStolen);
              
              if (activeFries.length > 0) {
                // Steal specific fry!
                const targetFry = activeFries[0]; // grab first available fry
                targetFry.isStolen = true;
                
                // Seagull holds this fry and escapes!
                g.stolenFryIndex = targetFry.id;
                g.state = 'fleeing';
                g.vy = -3; // Fly up!
                g.vx = (Math.random() - 0.5) * 4; // Drift side to side
                g.angle = Math.PI; // point skewed

                audioSystem.playCrunch();

                // Spawn french fry crumb particles
                for (let i = 0; i < 8; i++) {
                  game.particles.push({
                    id: `crumb-${Date.now()}-${Math.random()}`,
                    x: g.x,
                    y: g.y + 10,
                    vx: (Math.random() - 0.5) * 4,
                    vy: (Math.random() - 0.5) * 3 - 1,
                    color: '#fbbf24',
                    radius: 3 + Math.random() * 4,
                    alpha: 1,
                    decay: 0.03 + Math.random() * 0.02,
                    type: 'dust',
                    gravity: 0.1
                  });
                }

                game.floatingTexts.push({
                  id: `lost-${Date.now()}`,
                  x: g.x,
                  y: g.y - 15,
                  text: 'Fry Stolen!',
                  color: '#ef4444',
                  size: 20,
                  alpha: 1,
                  duration: 60
                });

                setStats(prev => ({
                  ...prev,
                  friesRemaining: prev.friesRemaining - 1
                }));
              } else {
                // No fries left to steal. Fly away blankly
                g.state = 'fleeing';
                g.vy = -3;
                g.vx = (Math.random() - 0.5) * 3;
              }
            }
          } else if (g.state === 'dizzy') {
            // Spin off randomly
            g.x += g.vx * dt;
            g.y += g.vy * dt;
            g.vy += 0.08 * dt; // suffer slight gravity/falling spin
            g.angle += g.rotationalVelocity * dt;

            // Spawn cute little dizzy stars/sparkles trailing
            if (Math.random() < 0.15) {
              game.particles.push({
                id: `star-${Date.now()}-${Math.random()}`,
                x: g.x + (Math.random() - 0.5) * 20,
                y: g.y - 15,
                vx: (Math.random() - 0.5) * 1.5,
                vy: (Math.random() - 0.5) * 1.5,
                color: '#fef08a',
                radius: 3 + Math.random() * 3,
                alpha: 1.0,
                decay: 0.05,
                type: 'star'
              });
            }
          } else if (g.state === 'fleeing') {
            // Escaping up to the sky
            g.x += g.vx * dt;
            g.y += g.vy * dt;
            
            // Flapping vigorously, fast escaping
            g.vy = -3.5; 
            g.angle = Math.sin(g.flapFrame * 0.4) * 0.08;
          }

          return g;
        })
        // Despawn who escape off the top or far left/right boundaries
        .filter(g => {
          const finished = (g.state === 'fleeing' || g.state === 'dizzy') && (g.y < -80 || g.x < -100 || g.x > V_WIDTH + 100 || g.y > V_HEIGHT + 100);
          if (finished) {
            // If they died/dizzy of beach ball bounce or escaped, increment wave defeat list
            game.gullsDefeatedThisWave++;
          }
          return !finished;
        });

      // --- COLLISION DETECTION: BEACH BALL vs SEAGULL INTERCEPTION ---
      for (let b of game.balls) {
        for (let g of game.seagulls) {
          // Only hit active diving or fleeing gulls carrying fries
          if (g.state === 'dizzy') continue;

          // Simple circle-bounding box overlap approximation
          const dx = b.x - g.x;
          // offset the center of the seagull physically
          const dy = b.y - (g.y + 5); 
          const distance = Math.sqrt(dx * dx + dy * dy);

          const hitRadius = b.radius + Math.max(g.width, g.height) / 2.2;

          if (distance < hitRadius) {
            // WE DIRECTLY INTERCEPTED A SEAGULL MID-AIR!
            g.hp -= 1;

            // Generate bright shiny impact sparks!
            for (let i = 0; i < 15; i++) {
              game.particles.push({
                id: `impact-${Date.now()}-${Math.random()}`,
                x: b.x,
                y: b.y,
                vx: (Math.random() - 0.5) * 8,
                vy: (Math.random() - 0.5) * 8 - 1,
                color: i % 2 === 0 ? '#ffffff' : '#facc15',
                radius: 2.5 + Math.random() * 4,
                alpha: 1.0,
                decay: 0.04 + Math.random() * 0.02,
                type: 'star'
              });
            }

            // Spawn cute white feathers floating down gently
            for (let i = 0; i < 8; i++) {
              game.particles.push({
                id: `feather-${Date.now()}-${Math.random()}`,
                x: g.x,
                y: g.y,
                vx: (Math.random() - 0.5) * 4,
                vy: Math.random() * 2 + 0.5,
                color: '#f8fafc', // clean white feather
                radius: 5 + Math.random() * 6,
                alpha: 1.0,
                decay: 0.015 + Math.random() * 0.01,
                type: 'feather'
              });
            }

            // Bounce the beach ball physically!
            const bounceAngle = Math.atan2(dy, dx);
            const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
            const reflectSpeed = Math.max(5, speed * 0.75); // bouncy kickback
            
            b.vx = Math.cos(bounceAngle) * reflectSpeed + (Math.random() - 0.5) * 2;
            b.vy = Math.sin(bounceAngle) * reflectSpeed - 2; // push upwards
            b.rotSpeed = (Math.random() - 0.5) * 0.4;
            b.bounces += 1;

            audioSystem.playBonk();

            // Check if seagull was defeated (HP <= 0)
            if (g.hp <= 0) {
              g.state = 'dizzy';
              // Send spinning flying off
              g.vx = Math.cos(bounceAngle) * 5 + (Math.random() - 0.5) * 3;
              g.vy = -3 - Math.random() * 3; // Spin upwards and away
              g.rotationalVelocity = (Math.random() > 0.5 ? 1 : -1) * (0.15 + Math.random() * 0.1);

              // Calculate score reward (different points per type!)
              let points = 100;
              if (g.type === 'sprinter') points = 250;
              if (g.type === 'swooper') points = 350;
              if (g.type === 'heavy') points = 500;

              // Combo factor
              const targetPoints = points * comboMultiplier;
              game.score += targetPoints;
              game.hits += 1;

              // If they were holding a fry, recover the fry!
              if (g.stolenFryIndex !== null) {
                const recoveredFryIndex = g.stolenFryIndex;
                const fryToRestore = game.fries.find(f => f.id === recoveredFryIndex);
                if (fryToRestore) {
                  fryToRestore.isStolen = false; // Restore to basket
                  
                  // Score bonus for heroic salvage!
                  game.score += 500;
                  
                  setStats(prev => ({
                    ...prev,
                    friesRemaining: prev.friesRemaining + 1
                  }));

                  // Splendid rescue banner!
                  game.floatingTexts.push({
                    id: `salvage-${Date.now()}`,
                    x: g.x,
                    y: g.y - 30,
                    text: 'FRY RESCUED! +500',
                    color: '#34d399',
                    size: 24,
                    alpha: 1,
                    duration: 90
                  });
                }
                g.stolenFryIndex = null;
              }

              game.floatingTexts.push({
                id: `points-${Date.now()}-${Math.random()}`,
                x: g.x,
                y: g.y - 12,
                text: `+${targetPoints}`,
                color: g.type === 'heavy' ? '#3b82f6' : '#f59e0b',
                size: 20 + (comboMultiplier * 3),
                alpha: 1,
                duration: 50
              });

              // Increment hits stats
              setStats(prev => ({
                ...prev,
                score: game.score,
                seagullsHit: prev.seagullsHit + 1,
                accuracy: Math.round(((prev.seagullsHit + 1) / prev.ballsLaunched) * 100)
              }));
              
            } else {
              // Not fully defeated (for Heavy Gulls), just took damage!
              game.floatingTexts.push({
                id: `dmg-${Date.now()}`,
                x: g.x,
                y: g.y - 15,
                text: 'Hit!',
                color: '#60a5fa',
                size: 18,
                alpha: 1,
                duration: 40
              });
            }
          }
        }
      }

      // Synchronize back to simple React Stats (state is updated in real-time)
      setStats(prev => ({
        ...prev,
        score: game.score,
        friesRemaining: game.fries.filter(f => !f.isStolen).length
      }));
    };

    // Render Function
    const renderCanvas = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const game = stateRef.current;

      // Clear Screen with beautiful summer beach environment gradient
      // Sky Gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, V_HEIGHT);
      skyGrad.addColorStop(0, '#7dd3fc'); // Sky bright blue
      skyGrad.addColorStop(0.35, '#bae6fd'); // soft cyan
      skyGrad.addColorStop(0.5, '#fef08a'); // sunrise yellow horizon
      skyGrad.addColorStop(0.58, '#cbd5e1'); // Ocean steel-blue edge
      skyGrad.addColorStop(0.68, '#38bdf8'); // Shallow turquoise ocean water
      skyGrad.addColorStop(0.74, '#fef08a'); // Wet beach sand
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, V_WIDTH, V_HEIGHT);

      // Draw Sun
      ctx.beginPath();
      ctx.shadowColor = '#fef08a';
      ctx.shadowBlur = 35;
      ctx.fillStyle = '#fef08a';
      ctx.arc(120, 90, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0; // reset shadow

      // Draw ocean foam waves rolling gently on shoreline
      ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.beginPath();
      const waveY = 380;
      const timeOffset = performance.now() * 0.0015;
      ctx.moveTo(0, waveY);
      for (let x = 0; x <= V_WIDTH; x += 10) {
        ctx.lineTo(x, waveY + Math.sin(x * 0.015 + timeOffset) * 6);
      }
      ctx.lineTo(V_WIDTH, V_HEIGHT);
      ctx.lineTo(0, V_HEIGHT);
      ctx.closePath();
      ctx.fill();

      // Draw beach sand bank
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(0, 420);
      for (let x = 0; x <= V_WIDTH; x += 20) {
        ctx.lineTo(x, 420 + Math.cos(x * 0.008 + timeOffset * 0.5) * 4);
      }
      ctx.lineTo(V_WIDTH, V_HEIGHT);
      ctx.lineTo(0, V_HEIGHT);
      ctx.closePath();
      ctx.fill();

      // Draw wooden weathered beach boardwalk at the screen bottom
      const boardwalkTop = 475;
      ctx.fillStyle = '#d97706'; // rich wood underlay
      ctx.fillRect(0, boardwalkTop, V_WIDTH, V_HEIGHT - boardwalkTop);

      // Draw boardwalk wood plank separators
      ctx.strokeStyle = '#78350f'; // deep brown plank lines
      ctx.lineWidth = 4;
      const plankWidth = 55;
      for (let x = 0; x < V_WIDTH + plankWidth; x += plankWidth) {
        ctx.beginPath();
        ctx.moveTo(x - 20, boardwalkTop);
        ctx.lineTo(x - 90, V_HEIGHT);
        ctx.stroke();
      }

      // Boardwalk safety rail shadow / top trim line
      ctx.fillStyle = '#b45309';
      ctx.fillRect(0, boardwalkTop, V_WIDTH, 12);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(0, boardwalkTop + 12, V_WIDTH, 3);

      // --- DRAW FRIES BASKET / PLATE ---
      const plateCenterX = 400;
      const plateCenterY = 565;

      // Checkered food liner paper sticking out
      ctx.fillStyle = '#ef4444'; // Red-white checkered liner background
      ctx.beginPath();
      ctx.ellipse(plateCenterX, plateCenterY - 10, 110, 30, 0, 0, Math.PI * 2);
      ctx.fill();
      
      // White squares of checkered pattern
      ctx.fillStyle = '#f8fafc';
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(plateCenterX, plateCenterY - 10, 110, 30, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      for (let i = -120; i <= 120; i += 24) {
        ctx.beginPath();
        ctx.moveTo(plateCenterX + i - 30, plateCenterY - 45);
        ctx.lineTo(plateCenterX + i + 30, plateCenterY + 15);
        ctx.stroke();
      }
      ctx.restore();

      // Draw Fries
      game.fries.forEach(f => {
        if (f.isStolen) return;

        ctx.save();
        ctx.translate(plateCenterX + f.xOffset, f.yOffset);
        ctx.rotate(f.angle);

        // Fry Body
        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.roundRect(-7, -f.length, 14, f.length, 3);
        ctx.fill();

        // White salt granules on top of fry
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-4, -f.length + 8, 2, 2);
        ctx.fillRect(2, -f.length + 15, 2, 2);
        ctx.fillRect(-2, -f.length + 28, 2, 2);

        // Crispy brown edges
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.restore();
      });

      // Cute cardboard fries container/plate basket drawn over the top
      ctx.fillStyle = '#e2e8f0'; // bright white bowl
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(plateCenterX, plateCenterY, 110, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner shadow of the plate bowl
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.ellipse(plateCenterX, plateCenterY + 2, 98, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      // "HOT & CRISPY" labels on French Fries basket
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 11px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BOARDWALK FRIES', plateCenterX, plateCenterY + 5);

      // --- DRAW INTERCEPTING GAME PROJECTILES (BEACH BALLS) ---
      game.balls.forEach(b => {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.angle);

        // Outer white ball
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fillStyle = '#fafafa';
        ctx.fill();

        // 6 Beach Ball Wedges (Red, Blue, Yellow, White)
        const colors = ['#ef4444', '#fafafa', '#3b82f6', '#fafafa', '#facc15', '#fafafa'];
        const numWedges = 6;
        for (let i = 0; i < numWedges; i++) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          const startAngle = (i * Math.PI * 2) / numWedges;
          const endAngle = ((i + 1) * Math.PI * 2) / numWedges;
          ctx.arc(0, 0, b.radius, startAngle, endAngle);
          ctx.closePath();
          ctx.fillStyle = colors[i];
          ctx.fill();
        }

        // Center white circle of beach ball
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 0.28, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Ball thin dark borders for high pop finish
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.restore();
      });

      // --- DRAW GIANT BEACH BALL SLINGSHOT SYSTEM ---
      // Left fork vertex at (365, 480), Right fork vertex at (435, 480). Anchor base at (400, 560).
      const leftForkX = 365;
      const leftForkY = 480;
      const rightForkX = 435;
      const rightForkY = 480;
      const slingBaseX = 400;
      const slingBaseY = 544;

      // 1. Draw back/rear rubber band (behind the ball inside slingshot)
      if (game.activeBall) {
        ctx.strokeStyle = '#451a03'; // deep elastic brown
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        // anchor 1 to ball back
        ctx.moveTo(leftForkX, leftForkY + 3);
        ctx.lineTo(
          game.activeBall.isDragging ? game.activeBall.dragX : SLINGSHOT_X,
          game.activeBall.isDragging ? game.activeBall.dragY : SLINGSHOT_Y
        );
        ctx.stroke();
      }

      // 2. Draw Slingshot Wooden Frame
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#92400e'; // wooden color
      ctx.lineWidth = 14;
      
      // Draw left wood fork extension
      ctx.beginPath();
      ctx.moveTo(slingBaseX, slingBaseY);
      ctx.lineTo(leftForkX, leftForkY);
      ctx.stroke();

      // Draw right wood fork extension
      ctx.beginPath();
      ctx.moveTo(slingBaseX, slingBaseY);
      ctx.lineTo(rightForkX, rightForkY);
      ctx.stroke();

      // Draw handle base
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(slingBaseX, slingBaseY - 5);
      ctx.lineTo(slingBaseX, 580);
      ctx.stroke();

      // 3. Draw wooden fork details/twigs
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(leftForkX, leftForkY, 8, 0, Math.PI * 2);
      ctx.arc(rightForkX, rightForkY, 8, 0, Math.PI * 2);
      ctx.fill();

      // 4. Draw front rubber band (drawn over the slingshot frame but under the ball if unlaunched)
      if (game.activeBall) {
        ctx.strokeStyle = '#7c2d12'; // darker brick rubber colored band
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(rightForkX, rightForkY + 3);
        ctx.lineTo(
          game.activeBall.isDragging ? game.activeBall.dragX : SLINGSHOT_X,
          game.activeBall.isDragging ? game.activeBall.dragY : SLINGSHOT_Y
        );
        ctx.stroke();

        // 5. Draw the leather pouch wrapping around the loaded ball
        const pouchX = game.activeBall.isDragging ? game.activeBall.dragX : SLINGSHOT_X;
        const pouchY = game.activeBall.isDragging ? game.activeBall.dragY : SLINGSHOT_Y;

        ctx.fillStyle = '#1e1b4b'; // black leather pouch
        ctx.beginPath();
        ctx.roundRect(pouchX - 16, pouchY - 8, 32, 16, 4);
        ctx.fill();

        // 6. Draw active ball ready in slingshot if not cooloff-reloading
        if (game.reloadingTimer <= 0) {
          ctx.save();
          ctx.translate(pouchX, pouchY);
          
          // Draw standard beach ball colors inside slingshot pouch
          ctx.beginPath();
          ctx.arc(0, 0, 16, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();

          const colors = ['#ef4444', '#fafafa', '#3b82f6', '#fafafa', '#facc15', '#fafafa'];
          for (let i = 0; i < 6; i++) {
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.arc(0, 0, 16, (i * Math.PI * 2) / 6, ((i + 1) * Math.PI * 2) / 6);
            ctx.closePath();
            ctx.fillStyle = colors[i];
            ctx.fill();
          }

          // Center cap
          ctx.beginPath();
          ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          
          ctx.beginPath();
          ctx.arc(0, 0, 16, 0, Math.PI * 2);
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 2.5;
          ctx.stroke();

          ctx.restore();
        } else {
          // Drawing fading-in ghost ball while loader reloads
          ctx.save();
          ctx.translate(SLINGSHOT_X, SLINGSHOT_Y);
          const reloadPercentage = 1 - (game.reloadingTimer / 25);
          ctx.globalAlpha = reloadPercentage;

          ctx.beginPath();
          ctx.arc(0, 0, 16, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(71, 85, 105, 0.4)';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.restore();
        }

        // 7. Draw accurate dotted elastic path trajectory preview when dragging
        if (game.activeBall.isDragging) {
          ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
          ctx.lineWidth = 3.5;
          ctx.setLineDash([4, 6]);
          
          const dx = SLINGSHOT_X - game.activeBall.dragX;
          const dy = SLINGSHOT_Y - game.activeBall.dragY;
          const speedMultiplier = 0.15;
          const startVx = dx * speedMultiplier;
          const startVy = dy * speedMultiplier;

          ctx.beginPath();
          ctx.moveTo(pouchX, pouchY);
          
          let previewX = pouchX;
          let previewY = pouchY;
          let pVx = startVx;
          let pVy = startVy;
          const previewDT = 1.6;

          // Plot 18 dots along trajectory path
          for (let i = 0; i < 18; i++) {
            previewX += pVx * previewDT;
            previewY += pVy * previewDT;
            pVy += 0.2 * previewDT; // simulate gravity
            
            ctx.lineTo(previewX, previewY);
          }
          ctx.stroke();
          ctx.setLineDash([]); // clear line-dash pattern
        }
      }

      // --- DRAW DIVE-BOMBING SEAGULLS ---
      game.seagulls.forEach(g => {
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.rotate(g.angle);

        const wingFlap = Math.sin(g.flapFrame);

        // 1. Draw Seagull Wings (Flapping based on wingFlap formula)
        ctx.fillStyle = '#e2e8f0'; // under-wing soft gray shadow
        ctx.strokeStyle = '#475569'; // charcoal contour
        ctx.lineWidth = 2.5;
        
        // Left Wing
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.bezierCurveTo(
          -32, -22 * wingFlap, 
          -40, -10 * wingFlap, 
          -g.width / 2, -18 * wingFlap
        );
        ctx.bezierCurveTo(
          -25, 4 * wingFlap, 
          -15, 6, 
          -5, 0
        );
        ctx.fill();
        ctx.stroke();

        // Right Wing
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.bezierCurveTo(
          32, -22 * wingFlap, 
          40, -10 * wingFlap, 
          g.width / 2, -18 * wingFlap
        );
        ctx.bezierCurveTo(
          25, 4 * wingFlap, 
          15, 6, 
          5, 0
        );
        ctx.fill();
        ctx.stroke();

        // 2. Main Body (Plump pear-like vector shape)
        ctx.fillStyle = '#ffffff'; // clean white plumage
        ctx.beginPath();
        ctx.ellipse(0, 0, g.width * 0.3, g.height * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 3. Cute Yellow Beak (pointing downwards when diving, spinning if dizzy)
        ctx.fillStyle = '#f59e0b'; // amber beak
        ctx.beginPath();
        if (g.state === 'diving') {
          // Large aggressive long pointed down beak targeting fries
          ctx.moveTo(-5, g.height * 0.2);
          ctx.lineTo(5, g.height * 0.2);
          ctx.lineTo(0, g.height * 0.65);
        } else {
          // escaping upwards / dizzy small beak
          ctx.moveTo(-4, -g.height * 0.32);
          ctx.lineTo(4, -g.height * 0.32);
          ctx.lineTo(0, -g.height * 0.58);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 4. Stolen Fry held in beak!
        if (g.stolenFryIndex !== null) {
          ctx.save();
          // Draw a long yellow crispy French fry horizontal in beak
          ctx.fillStyle = '#fbbf24';
          ctx.strokeStyle = '#b45309';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(-18, g.height * 0.35, 36, 8, 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        // 5. Angry Seagull Eyes (depending on state)
        ctx.fillStyle = '#000000';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.5;

        if (g.state === 'dizzy') {
          // Drawn as dizzy target spirals @@
          ctx.beginPath();
          ctx.arc(-8, -4, 4, 0, Math.PI * 2);
          ctx.arc(8, -4, 4, 0, Math.PI * 2);
          ctx.stroke();

          ctx.font = '9px Arial';
          ctx.fillText('X', -10, -3);
          ctx.fillText('X', 6, -3);
        } else {
          // Standard determined diving eyes
          ctx.beginPath();
          ctx.arc(-7, -2, 2.5, 0, Math.PI * 2);
          ctx.arc(7, -2, 2.5, 0, Math.PI * 2);
          ctx.fill();

          // Angry downward brow lines
          ctx.beginPath();
          ctx.moveTo(-11, -6);
          ctx.lineTo(-4, -3);
          ctx.moveTo(11, -6);
          ctx.lineTo(4, -3);
          ctx.stroke();
        }

        // Sprinters get a bright red racing bandana headband!
        if (g.type === 'sprinter') {
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(-g.width * 0.25, -12, g.width * 0.5, 5);
          // Bandana knot tie on side
          ctx.beginPath();
          ctx.moveTo(g.width * 0.23, -13);
          ctx.lineTo(g.width * 0.32, -9);
          ctx.lineTo(g.width * 0.23, -5);
          ctx.fill();
        }

        // Heavy Gulls draw a small yellow fighter helmet representation
        if (g.type === 'heavy') {
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(0, -5, 18, Math.PI, Math.PI * 2);
          ctx.stroke();

          // Over-head dynamic current HP bar displaying how many hits remain
          const hpPercent = g.hp / g.maxHp;
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(-20, -35, 40, 5);
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(-20, -35, 40 * hpPercent, 5);
        }

        ctx.restore();
      });

      // --- DRAW PARTICLES (FEATHERS, SPARKS) ---
      game.particles.forEach(p => {
        ctx.save();
        ctx.globalAlpha = p.alpha;

        if (p.type === 'feather') {
          // Draw soft curved fluffy leaf feather
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.radius, p.radius * 0.4, Math.PI * 0.25, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.type === 'star') {
          // Bright spark star
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Crumb dust
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x - p.radius / 2, p.y - p.radius / 2, p.radius, p.radius);
        }
        ctx.restore();
      });

      // --- DRAW FLOATING ARCADE SCORE TEXT INDICATORS ---
      game.floatingTexts.forEach(t => {
        ctx.save();
        ctx.globalAlpha = t.alpha;
        ctx.fillStyle = t.color;
        
        ctx.font = `bold ${t.size}px "Space Grotesk", "Inter", sans-serif`;
        ctx.textAlign = 'center';
        
        // Add subtle black backing text for ultimate arcade look & contrast
        ctx.shadowColor = '#000000';
        ctx.shadowBlur = 4;
        ctx.fillText(t.text, t.x, t.y);
        ctx.restore();
      });

      ctx.save();
      // Wave transition overlays
      if (!game.isWaveActive && game.waveTransitionTimer > 0) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.4)';
        ctx.fillRect(0, 0, V_WIDTH, V_HEIGHT);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 36px "Space Grotesk", "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.shadowColor = '#000000';
        ctx.shadowBlur = 8;
        ctx.fillText(`WAVE ${game.wave} COMPLETED!`, 400, 240);
        
        ctx.fillStyle = '#67e8f9';
        ctx.font = 'bold 18px "Space Grotesk", "Inter", sans-serif';
        ctx.fillText(`Fries Saved: ${game.fries.filter(f => !f.isStolen).length}/6`, 400, 280);

        ctx.fillStyle = '#e2e8f0';
        ctx.font = '15px "Inter", sans-serif';
        const countdownVal = Math.ceil(game.waveTransitionTimer / 60);
        ctx.fillText(`Next wave starting in ${countdownVal}s...`, 400, 320);
      }
      ctx.restore();
    };

    // Run frame steps
    const loop = () => {
      updateGame();
      renderCanvas();
      animationFrameId = requestAnimationFrame(loop);
    };

    loop();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [isPlaying, isPaused, gameOver, highScore]);

  // Touch handlers to expand gameplay targets on mobiles/tablets
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      handleStartDrag(e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      handleDragMove(e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  return (
    <div className="w-full h-full flex flex-col items-center justify-center p-2 md:p-6 bg-slate-900 font-sans text-slate-100 select-none">
      
      {/* Top Banner / Dashboard Bar */}
      <div className="w-full max-w-4xl flex items-center justify-between mb-3 bg-slate-800/80 backdrop-blur border border-slate-700/60 p-3 rounded-2xl shadow-xl">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-amber-500/10 text-amber-500 rounded-xl">
            <Gamepad2 className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <h1 className="text-lg md:text-xl font-bold tracking-tight text-white flex items-center gap-2">
              Seagull Swipe
            </h1>
            <p className="text-xs text-slate-400 hidden md:block">Defend your fries with beach balls!</p>
          </div>
        </div>

        {/* Live score tickers */}
        <div className="flex items-center gap-4 md:gap-6 text-sm">
          <div className="text-right">
            <span className="text-[10px] uppercase font-mono tracking-wider text-slate-400 block h-3">Score</span>
            <span className="text-base md:text-lg font-bold font-mono text-amber-400">{stats.score}</span>
          </div>
          <div className="text-right">
            <span className="text-[10px] uppercase font-mono tracking-wider text-slate-400 block h-3">Wave</span>
            <span className="text-base md:text-lg font-bold font-mono text-cyan-400">{stats.wave}</span>
          </div>
          <div className="text-right hidden sm:block">
            <span className="text-[10px] uppercase font-mono tracking-wider text-slate-400 block h-3">High</span>
            <span className="text-base md:text-lg font-bold font-mono text-emerald-400">{highScore}</span>
          </div>

          <div className="h-5 w-[1px] bg-slate-700" />

          {/* Sound, Restart and Info Buttons */}
          <div className="flex items-center gap-1">
            <button
              onClick={toggleSound}
              id="sound-toggle-btn"
              className="p-2 text-slate-300 hover:text-white bg-slate-700/40 hover:bg-slate-700/80 rounded-xl transition-all"
              title={isMuted ? "Unmute sounds" : "Mute sounds"}
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              onClick={() => {
                setShowHowToPlay(!showHowToPlay);
                if (isPlaying) setIsPaused(true);
              }}
              id="help-toggle-btn"
              className="p-2 text-slate-300 hover:text-white bg-slate-700/40 hover:bg-slate-700/80 rounded-xl transition-all"
              title="How to play"
            >
              <CircleHelp className="w-4 h-4" />
            </button>
            <button
              onClick={handleRestart}
              id="restart-game-btn"
              className="p-2 text-slate-300 hover:text-white bg-amber-500/20 hover:bg-amber-500/50 rounded-xl text-amber-400 transition-all"
              title="Restart game"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Interactive Stage Box */}
      <div className="relative w-full max-w-4xl aspect-[4/3] bg-sky-950 border border-slate-700/80 rounded-3xl overflow-hidden shadow-2xl">
        <canvas
          ref={canvasRef}
          width={V_WIDTH}
          height={V_HEIGHT}
          onMouseDown={(e) => handleStartDrag(e.clientX, e.clientY)}
          onMouseMove={(e) => handleDragMove(e.clientX, e.clientY)}
          onMouseUp={handleReleaseDrag}
          onMouseLeave={handleReleaseDrag}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleReleaseDrag}
          id="gp-main-canvas"
          className={`w-full h-full block ${isDragLoading ? 'cursor-grabbing' : 'cursor-grab'}`}
        />

        {/* --- DYNAMIC HUD LABELS OVERLAY (React-side) --- */}
        {isPlaying && !gameOver && (
          <div className="absolute top-3 left-4 flex gap-2 pointer-events-none">
            {/* Fries Display Counts */}
            <div className="bg-slate-900/90 border border-slate-800/80 px-3 py-1.5 rounded-full flex items-center gap-2 text-xs backdrop-blur shadow-md">
              <span className="text-[10px] text-slate-400 uppercase font-mono tracking-wider">Fries Saved:</span>
              <div className="flex gap-1">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className={`h-4 w-1.5 rounded-sm transition-all duration-300 ${
                      i < stats.friesRemaining 
                        ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.6)] animate-bounce' 
                        : 'bg-slate-800 border border-slate-700'
                    }`}
                    style={{ animationDelay: `${i * 100}ms` }}
                  />
                ))}
              </div>
            </div>
            {/* Accuracy tracker */}
            <div className="bg-slate-900/90 border border-slate-800/80 px-3 py-1.5 rounded-full text-xs font-mono backdrop-blur shadow-md text-emerald-400 hidden sm:block">
              Accuracy: {stats.accuracy}%
            </div>
          </div>
        )}

        {/* STALEMATE: How to Play / Instructions Dialog */}
        {showHowToPlay && (
          <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center animate-fade-in z-20">
            <div className="max-w-md bg-slate-900 border border-slate-800 p-6 md:p-8 rounded-3xl shadow-3xl">
              <div className="mx-auto w-14 h-14 bg-amber-500/10 text-amber-500 flex items-center justify-center rounded-2xl mb-4">
                <Sparkles className="w-8 h-8" />
              </div>
              
              <h2 className="text-2xl font-extrabold tracking-tight text-white mb-2">
                Seagull Swipe Instructions
              </h2>
              <p className="text-sm text-slate-300 mb-6 leading-relaxed">
                Aggressive seagulls are swoop dive-bombing from the sky to steal your delicious paper plate of boardwalk <span className="text-amber-400 font-bold">French Fries!</span> 
                <br /><br />
                Pull back and flick the <span className="text-cyan-400 font-bold">Giant Beach Ball Slingshot</span> to launch bouncy, heavy balls into the air, bonking the seagulls away before they snatch your food!
              </p>

              {/* Step instructions */}
              <div className="space-y-3 text-left mb-6 font-mono text-xs text-slate-400">
                <div className="flex items-start gap-2">
                  <span className="text-amber-500">1.</span>
                  <span>Click and hold near the <b>Leather Pouch</b> base of the Slingshot.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-amber-500">2.</span>
                  <span><b>Pull back</b> to draw the rubber bands, seeing your guide trajectory.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-amber-500">3.</span>
                  <span><b>Release</b> to send the beach ball high-flying into orbit.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-amber-500">4.</span>
                  <span className="text-emerald-400"><b>HEROIC TIP</b>: If a seagull has snatched a fry, you can hit them during their escape flight to drop and restore your fry!</span>
                </div>
              </div>

              <div className="flex gap-3 justify-center">
                {isPlaying && (
                  <button
                    onClick={() => {
                      setShowHowToPlay(false);
                      setIsPaused(false);
                    }}
                    id="resume-modal-btn"
                    className="px-6 py-2.5 bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-200 font-semibold rounded-2xl text-sm transition-all shadow-md cursor-pointer"
                  >
                    Resume
                  </button>
                )}
                <button
                  onClick={handleRestart}
                  id="start-fresh-modal-btn"
                  className="px-6 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 active:scale-95 text-slate-950 font-bold rounded-2xl text-sm transition-all shadow-lg flex items-center gap-2 cursor-pointer"
                >
                  {isPlaying ? "Start New Game" : "Play Game"} <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STALEMATE: Game Over Dialog Screen */}
        {gameOver && (
          <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center animate-scale-in z-20">
            <div className="max-w-md bg-slate-900/90 border border-red-900/30 p-8 rounded-3xl shadow-2xl">
              <div className="mx-auto w-16 h-16 bg-red-500/15 text-red-500 flex items-center justify-center rounded-full mb-4 animate-bounce">
                <Skull className="w-8 h-8" />
              </div>
              
              <h2 className="text-3xl font-extrabold text-white tracking-tight leading-none mb-1">
                Your Fries Are Gone!
              </h2>
              <span className="text-xs uppercase font-mono tracking-widest text-red-500 font-bold">Boardwalk Devastation</span>
              
              <p className="text-sm text-slate-400 mt-4 mb-6 leading-relaxed">
                The greedy seagulls dive-bombed your picnic basket and successfully snatched every last crispy fry!
              </p>

              {/* End Stats overview */}
              <div className="grid grid-cols-2 gap-3 mb-6 font-mono text-left">
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-500 uppercase block">Final Score</span>
                  <span className="text-lg font-bold text-amber-400">{stats.score}</span>
                </div>
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-500 uppercase block">Gulls Intercepted</span>
                  <span className="text-lg font-bold text-cyan-400">{stats.seagullsHit}</span>
                </div>
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-500 uppercase block">Wave Reached</span>
                  <span className="text-lg font-bold text-blue-400">Wave {stats.wave}</span>
                </div>
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-500 uppercase block">Interception Accuracy</span>
                  <span className="text-lg font-bold text-emerald-400">{stats.accuracy}%</span>
                </div>
              </div>

              {stats.score >= highScore && stats.score > 0 && (
                <div className="bg-amber-400/10 border border-amber-400/30 text-amber-300 text-xs py-2 px-3 rounded-xl mb-6 flex items-center justify-center gap-2">
                  <Award className="w-4 h-4 animate-spin-slow text-amber-400" />
                  <span className="font-semibold">New High Score Record!</span>
                </div>
              )}

              <button
                onClick={handleRestart}
                id="play-again-gameover-btn"
                className="w-full py-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 active:scale-95 text-slate-950 font-bold rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-5 h-5" /> Play Again
              </button>
            </div>
          </div>
        )}

        {/* Pause Screen overlay info */}
        {isPlaying && isPaused && !gameOver && !showHowToPlay && (
          <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-6 text-center animate-fade-in z-10">
            <div className="bg-slate-900 border border-slate-800 py-6 px-8 rounded-2xl shadow-xl">
              <span className="text-slate-400 font-semibold block mb-4">Game Paused</span>
              <button
                onClick={() => setIsPaused(false)}
                id="resume-pause-screen-btn"
                className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 active:scale-93 text-slate-950 font-bold rounded-xl transition-all cursor-pointer"
              >
                Resume Action
              </button>
            </div>
          </div>
        )}

        {/* Floating Quick Action UI Overlay */}
        {isPlaying && !gameOver && (
          <button
            onClick={() => setIsPaused(!isPaused)}
            id="quick-pause-hud-btn"
            className="absolute top-3 right-4 p-2 bg-slate-900/95 hover:bg-slate-800 cursor-pointer text-slate-300 border border-slate-700/60 hover:text-white rounded-full transition-all shadow-md flex items-center justify-center"
            title="Pause game"
          >
            <Pause className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Aesthetic Quick Keyboard guide / drag tooltip hints */}
      <p className="mt-4 text-xs font-mono text-slate-400/80 tracking-wider flex items-center gap-1.5 pointer-events-none text-center px-4 max-w-lg leading-relaxed">
        <MousePointerClick className="w-3.5 h-3.5 text-amber-500 animate-bounce" /> 
        <span>Drag your mouse starting inside the <b>Brown Leather slingshot base</b>. Pull back, aim high, and release to fire!</span>
      </p>

    </div>
  );
}
