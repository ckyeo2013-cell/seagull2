// Web Audio Synth for retro sound effects without external assets

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let isMutedSetting = false;

function initAudio() {
  if (!audioCtx) {
    const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtxClass) {
      audioCtx = new AudioCtxClass();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.4; // moderate volume
      masterGain.connect(audioCtx.destination);
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

export const audioSystem = {
  setMute(mute: boolean) {
    isMutedSetting = mute;
    if (masterGain && audioCtx) {
      masterGain.gain.setValueAtTime(mute ? 0 : 0.4, audioCtx.currentTime);
    }
  },

  isMuted() {
    return isMutedSetting;
  },

  // Play a bouncy pop ("bonk") for beach ball hitting seagull or wall
  playBonk() {
    initAudio();
    if (!audioCtx || isMutedSetting) return;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.connect(gain);
    if (masterGain) gain.connect(masterGain);

    const now = audioCtx.currentTime;

    // Pitch sweep down rapidly for bouncy feel
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(100, now + 0.15);

    gain.gain.setValueAtTime(0.8, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);

    osc.start(now);
    osc.stop(now + 0.16);
  },

  // Play elastic release twang when ball is launched
  playFling() {
    initAudio();
    if (!audioCtx || isMutedSetting) return;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.connect(gain);
    if (masterGain) gain.connect(masterGain);

    const now = audioCtx.currentTime;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(100, now);
    osc.frequency.exponentialRampToValueAtTime(450, now + 0.12);

    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);

    osc.start(now);
    osc.stop(now + 0.13);
  },

  // Play a seagull "caw" sound
  playSeagullCaw() {
    initAudio();
    if (!audioCtx || isMutedSetting) return;

    const now = audioCtx.currentTime;

    // First Caw
    const osc1 = audioCtx.createOscillator();
    const gain1 = audioCtx.createGain();
    osc1.connect(gain1);
    if (masterGain) gain1.connect(masterGain);

    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(600, now);
    osc1.frequency.linearRampToValueAtTime(800, now + 0.08);
    osc1.frequency.exponentialRampToValueAtTime(550, now + 0.25);

    // Filter to make it sound squawky and nasal
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(750, now);
    filter.Q.setValueAtTime(3, now);

    // Rewire through filter
    osc1.disconnect(gain1);
    osc1.connect(filter);
    filter.connect(gain1);

    gain1.gain.setValueAtTime(0.15, now);
    gain1.gain.linearRampToValueAtTime(0.25, now + 0.05);
    gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.25);

    osc1.start(now);
    osc1.stop(now + 0.26);
  },

  // Crunch sound when a fry is stolen
  playCrunch() {
    initAudio();
    if (!audioCtx || isMutedSetting) return;

    const now = audioCtx.currentTime;
    const bufferSize = audioCtx.sampleRate * 0.12; // 0.12 seconds
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);

    // Populate with crackly noise
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1000, now);
    filter.Q.setValueAtTime(1.5, now);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.4, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);

    noise.connect(filter);
    filter.connect(gain);
    if (masterGain) gain.connect(masterGain);

    noise.start(now);
    noise.stop(now + 0.13);
  },

  // Game over ditty
  playGameOver() {
    initAudio();
    if (!audioCtx || isMutedSetting) return;

    const now = audioCtx.currentTime;
    const notes = [220, 196, 174, 146]; // Sad falling chords (A3, G3, F3, D3)

    notes.forEach((freq, idx) => {
      const osc = audioCtx!.createOscillator();
      const gain = audioCtx!.createGain();

      osc.connect(gain);
      if (masterGain) gain.connect(masterGain);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.2);

      gain.gain.setValueAtTime(0.25, now + idx * 0.2);
      gain.gain.exponentialRampToValueAtTime(0.01, now + idx * 0.2 + 0.4);

      osc.start(now + idx * 0.2);
      osc.stop(now + idx * 0.2 + 0.45);
    });
  },

  // Wave cleared celebration
  playWaveCleared() {
    initAudio();
    if (!audioCtx || isMutedSetting) return;

    const now = audioCtx.currentTime;
    const notes = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5 arpeggio

    notes.forEach((freq, idx) => {
      const osc = audioCtx!.createOscillator();
      const gain = audioCtx!.createGain();

      osc.connect(gain);
      if (masterGain) gain.connect(masterGain);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.1);

      gain.gain.setValueAtTime(0.2, now + idx * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.01, now + idx * 0.1 + 0.3);

      osc.start(now + idx * 0.1);
      osc.stop(now + idx * 0.1 + 0.32);
    });
  },

  // Swoosh sound when pulling rubber band (optional feedback)
  playSwoosh() {
    initAudio();
    if (!audioCtx || isMutedSetting) return;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.connect(gain);
    if (masterGain) gain.connect(masterGain);

    const now = audioCtx.currentTime;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(200, now + 0.1);

    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);

    osc.start(now);
    osc.stop(now + 0.11);
  }
};
