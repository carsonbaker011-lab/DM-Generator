// Look, light and water for each place. Colours are linear.
export const LOCATIONS = {
  forest: {
    name: 'Cherry Blossom Forest', blurb: 'Temples, koi and a valley in full bloom', props: 'props_forest.glb', sound: 'forest', soundGain: 5.5,
    sun: [4.4, 3.25, 2.15], ambUp: [.36, .45, .62], ambDn: [.24, .19, .16], env: 1.0, night: 0,
    fog: { d: .00010, h: .0012, sun: [.22, .12, .05], mist: .00075, top: 30 },
    water: { absorb: [.55, .20, .17], scatter: [.012, .055, .045], amp: .22, foam: 0, deep: .62, caustic: 1.5 },
    look: { exposure: .95, bloom: .07, sat: 1.28, contrast: 1.18, lift: [.010, .002, .012], gain: [1.05, .99, .97], rays: .55 },
    treeTr: [1.1, 1.1, .5], treeTint: [[1.12, 1.16, 1.18], [1.12, 1.04, 1.10], [2.0, 2.4, 1.7]], shadows: true, petals: true
  },
  island: {
    name: 'Remote Island', blurb: 'A volcano, a reef and nobody around', props: 'props_island.glb', sound: 'island', soundGain: 3,
    sun: [4.7, 4.25, 3.55], ambUp: [.34, .50, .74], ambDn: [.20, .21, .17], env: 1.0, night: 0,
    fog: { d: .000055, h: .0009, sun: [.16, .14, .10], mist: 0, top: 30 },
    water: { absorb: [.42, .062, .040], scatter: [.004, .055, .085], amp: .34, foam: .8, deep: .80, caustic: 1.5 },
    look: { exposure: 1.02, bloom: .06, sat: 1.28, contrast: 1.12, lift: [0, .002, .010], gain: [1.02, 1.0, .98], rays: .35 },
    treeTr: [.9, .9, .9], treeTint: [[1.6, 1.6, 1.25], [1.6, 1.65, 1.2], [1.55, 1.7, 1.3]], shadows: true
  },
  city: {
    name: 'Night City', blurb: 'Neon, traffic and a million lit windows', props: 'props_city.glb', sound: 'city', soundGain: 4,
    sun: [.16, .20, .32], ambUp: [.020, .030, .065], ambDn: [.09, .058, .034], env: .30, night: 1,
    fog: { d: .000105, h: .0022, sun: [0, 0, 0], mist: 0, top: 30, glow: 1 },
    water: { absorb: [.8, .5, .4], scatter: [.02, .04, .07], amp: .20, foam: 0, deep: 1, caustic: 0 },
    look: { exposure: 1.45, bloom: .17, sat: 1.15, contrast: 1.12, lift: [.004, .006, .022], gain: [1.02, .99, 1.02], rays: 0 },
    treeTr: [.1], treeTint: [[.5, .6, .4]], shadows: false
  }
};
