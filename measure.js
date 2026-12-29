// Body measurements: how to take each one, and a simple figure that shows where.
// line: [x1, y1, x2, y2] on a 120×240 drawing. "round" draws a tape around the body.
export const MEASUREMENTS = [
  ['height', 'Height', 'Stand against a wall without shoes. Measure from the floor to the top of the head.', { line: [106, 12, 106, 230] }],
  ['neck', 'Neck', 'Around the base of the neck, with one finger of ease under the tape.', { round: [60, 46, 9] }],
  ['shoulder', 'Shoulder width', 'From one shoulder tip to the other, across the back.', { line: [36, 58, 84, 58] }],
  ['chest', 'Chest / bust', 'Around the fullest part, tape level across the back, arms relaxed.', { round: [60, 76, 21] }],
  ['underbust', 'Underbust', 'Directly under the bust, tape snug and level.', { round: [60, 87, 19] }],
  ['waist', 'Waist', 'Around the narrowest part of the torso. Do not pull in your stomach.', { round: [60, 104, 17] }],
  ['hip', 'Hip', 'Around the widest part of the seat, feet together.', { round: [60, 128, 23] }],
  ['backlength', 'Back length', 'From the bone at the base of the neck down the back to the waist.', { line: [60, 48, 60, 104] }],
  ['arm', 'Arm length', 'From the shoulder tip over a slightly bent elbow to the wrist.', { line: [35, 58, 20, 128] }],
  ['upperarm', 'Upper arm', 'Around the fullest part of the upper arm.', { round: [31, 78, 7] }],
  ['wrist', 'Wrist', 'Around the wrist bone.', { round: [21, 126, 5] }],
  ['thigh', 'Thigh', 'Around the fullest part of one thigh.', { round: [48, 148, 11] }],
  ['inseam', 'Inside leg', 'From the crotch straight down the inner leg to the floor.', { line: [60, 140, 52, 230] }],
  ['outseam', 'Side length', 'From the waist over the hip down to the floor.', { line: [86, 104, 80, 230] }],
  ['head', 'Head', 'Around the head, just above the eyebrows and ears.', { round: [60, 22, 14] }],
];

export function figure(spec) {
  const mark = spec.line
    ? `<line x1="${spec.line[0]}" y1="${spec.line[1]}" x2="${spec.line[2]}" y2="${spec.line[3]}"/>
       <circle cx="${spec.line[0]}" cy="${spec.line[1]}" r="3"/><circle cx="${spec.line[2]}" cy="${spec.line[3]}" r="3"/>`
    : `<ellipse cx="${spec.round[0]}" cy="${spec.round[1]}" rx="${spec.round[2]}" ry="${Math.max(3, spec.round[2] / 4)}"/>`;
  return `<svg viewBox="0 0 120 240" class="figure" aria-hidden="true">
    <g class="body">
      <circle cx="60" cy="24" r="14"/>
      <path d="M54 37 v11 L36 58 L20 126 l7 2 L41 80 L44 104 L37 130 L46 232 h9 L60 142 L65 232 h9 L83 130 L76 104 L79 80 L93 128 l7 -2 L84 58 L66 48 V37"/>
    </g>
    <g class="mark">${mark}</g>
  </svg>`;
}
