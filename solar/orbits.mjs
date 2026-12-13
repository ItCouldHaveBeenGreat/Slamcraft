const radians = Math.PI / 180;
const auKm = 149597870.7;
const gmToAuDays = 86400 ** 2 / auKm ** 3;
const fullTurn = 2 * Math.PI;
const orbitPace = .5;

// JPL J2000 mean elements, flattened to the ecliptic and held constant
// apart from longitude. Earth uses the Earth–Moon barycenter orbit.
// https://ssd.jpl.nasa.gov/planets/approx_pos.html
// https://ssd.jpl.nasa.gov/planets/phys_par.html
// https://ssd.jpl.nasa.gov/astro_par.html
const rows = [
  // id, label, a (AU), e, longitude, perihelion, longitude/century, GM (km³/s²),
  // physical radius (km), gameplay hit radius (AU), map radius (CSS px), color
  ['sun', 'Sun', 0, 0, 0, 0, 0, 132712440042, 695700, .10, 0, '#ffce75'],
  ['mercury', 'Mercury', .38709927, .20563593, 252.25032350, 77.45779628, 149472.67411175, 22032, 2440, .014, 6.5, '#bca99a'],
  ['venus', 'Venus', .72333566, .00677672, 181.97909950, 131.60246718, 58517.81538729, 324859, 6052, .019, 6.5, '#e6b882'],
  ['earth', 'Earth', 1.00000261, .01671123, 100.46457166, 102.93768193, 35999.37244981, 398600, 6371, .021, 8, '#68c9ff'],
  ['mars', 'Mars', 1.52371034, .09339410, -4.55343205, -23.94362959, 19140.30268499, 42828, 3390, .025, 7, '#f38a69'],
  ['jupiter', 'Jupiter', 5.20288700, .04838624, 34.39644051, 14.72847983, 3034.74612775, 126686534, 69911, .050, 14, '#e1ac8c'],
  ['saturn', 'Saturn', 9.53667594, .05386179, 49.95424423, 92.59887831, 1222.49362201, 37931187, 58232, .045, 11.5, '#e0c998'],
  ['uranus', 'Uranus', 19.18916464, .04725744, 313.23810451, 170.95427630, 428.48202785, 5793939, 25362, .033, 9, '#90dfdc'],
  ['neptune', 'Neptune', 30.06992276, .00859048, -55.12002969, 44.96476227, 218.45945325, 6836529, 24622, .033, 8, '#91a7ff'],
  // NASA asteroid fact sheet. Starting phases are chosen for the game map.
  ['ceres', 'Ceres', 2.768, .0758, 78, 73, 7826, 62.63, 470, .010, 4, '#c8b6a2'],
  ['pallas', 'Pallas', 2.772, .2310, 224, 310, 7809, 13.68, 259, .008, 3.5, '#a3acb8'],
  ['vesta', 'Vesta', 2.36, .09, 166, 151, 9924, 17.29, 262, .009, 3.8, '#e0c4a1'],
  ['hygiea', 'Hygiea', 3.14, .11, 316, 312, 6475, 5.83, 217, .008, 3.5, '#9eabaf'],
  ['pluto', 'Pluto', 39.482, .2488, 238.929, 224.068, 145.312, 870, 1188, .015, 4, '#d0bbaa'],
];

// Keep the Earth-to-Mars corridor at its original scale. Compress more
// distant orbits smoothly toward a finite outer limit.
const marsAxis = rows.find(([id]) => id === 'mars')[2];
function gameAxis(id, axis) {
  if (id === 'mercury') return .49;
  const beyondMars = Math.max(0, axis - marsAxis);
  return axis - beyondMars + beyondMars / (1 + beyondMars / 3);
}

export const bodies = rows.map(([
  id, label, axis, e, longitude, perihelion, rate, gm,
  radiusKm, hitRadius, mapRadius, color,
]) => {
  const scaledAxis = gameAxis(id, axis);
  const motionScale = axis ? (axis / scaledAxis) ** 1.5 : 1;
  return {
    id, label, axis: scaledAxis, e, hitRadius, mapRadius, color,
    beltMember: ['ceres', 'pallas', 'vesta', 'hygiea'].includes(id),
    meanAnomaly: (longitude - perihelion) * radians,
    meanMotion: rate * radians / 36525 * motionScale * orbitPace,
    cosPerihelion: Math.cos(perihelion * radians),
    sinPerihelion: Math.sin(perihelion * radians),
    minorRatio: Math.sqrt(1 - e ** 2),
    mu: gm * gmToAuDays,
    radiusSquared: (radiusKm / auKm) ** 2,
  };
});

function rotate(body, x, y) {
  return {
    x: body.cosPerihelion * x - body.sinPerihelion * y,
    y: body.sinPerihelion * x + body.cosPerihelion * y,
  };
}

export function orbitPoint(body, eccentricAnomaly) {
  return rotate(body, body.axis * (Math.cos(eccentricAnomaly) - body.e),
    body.axis * body.minorRatio * Math.sin(eccentricAnomaly));
}

export function orbitalState(body, day) {
  const mean = (body.meanAnomaly + body.meanMotion * day) % fullTurn;
  let eccentric = mean;
  for (let i = 0; i < 6; i++) {
    eccentric -= (eccentric - body.e * Math.sin(eccentric) - mean)
      / (1 - body.e * Math.cos(eccentric));
  }
  const rate = body.meanMotion / (1 - body.e * Math.cos(eccentric));
  return {
    position: orbitPoint(body, eccentric),
    velocity: rotate(body, -body.axis * rate * Math.sin(eccentric),
      body.axis * body.minorRatio * rate * Math.cos(eccentric)),
  };
}
