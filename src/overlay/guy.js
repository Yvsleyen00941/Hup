// The little guy. Drawn with plain canvas paths so he stays crisp at any size.
// Units: feet at (0, 0), y grows downward, about 66 units tall including the cap.

const INK = '#2a1e1b';
const BODY_TOP = '#ff7b5c';
const BODY_BOTTOM = '#e2452f';
const CAP = '#23262f';
const CAP_EDGE = '#3b4050';
const TASSEL = '#f4b731';

function limb(ctx, x0, y0, x1, y1, bend) {
  // A slightly bent limb: quadratic curve with the elbow pushed sideways by `bend`.
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(mx + nx * bend, my + ny * bend, x1, y1);
  ctx.stroke();
}

function hand(ctx, x, y) {
  ctx.beginPath();
  ctx.arc(x, y, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.stroke();
}

/**
 * A wooden mallet held in the hand at (hx, hy), its handle continuing the arm's direction.
 * The head sits about 27 units out; with the arm at 1.0 rad its lower end touches the ground ~43 units ahead.
 */
function drawHammer(ctx, hx, hy, ang, face, k) {
  const dx = Math.sin(ang) * face, dy = Math.cos(ang);
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.scale(k, k);
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.fillStyle = '#9a6633';
  ctx.beginPath(); ctx.roundRect(-4, -2.1, 26, 4.2, 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#d39a5a';
  ctx.beginPath(); ctx.roundRect(21, -11, 13, 22, 4); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#a8703a'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(22, -5.5); ctx.lineTo(33, -5.5); ctx.moveTo(22, 5.5); ctx.lineTo(33, 5.5); ctx.stroke();
  ctx.globalAlpha = 0.35; ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.roundRect(23.6, -8.5, 2.6, 17, 1.3); ctx.fill();
  ctx.restore();
}

/**
 * g: {
 *   x, y: feet position in px, scale,
 *   face: 1 (right) | -1 (left),
 *   walk: phase in radians, walkAmt: 0..1,
 *   bob: px up, squash: 1 normal (<1 flat, >1 tall),
 *   armF, armB: arm angles in radians from hanging down (positive = raised forward), wag: extra radians on armF,
 *   brows: 'stern' | 'happy' | 'neutral' | 'worried', mouth: 'flat' | 'smile' | 'open' | 'o' | 'grin',
 *   look: {x, y} in -1..1, blink: 0..1, tassel: radians, shadow: 0..1,
 *   lean: radians around the feet, hammer: 0..1 (size of the mallet in his front hand, 0 = none)
 * }
 */
export function drawGuy(ctx, g) {
  const s = g.scale || 1;
  const face = g.face || 1;
  ctx.save();
  ctx.translate(g.x, g.y);
  ctx.scale(s, s);

  if (g.shadow) {
    ctx.save();
    ctx.globalAlpha = 0.22 * g.shadow;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(0, 1, 17, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (g.lean) ctx.rotate(g.lean * face); // lean around the feet (forward when positive)
  const sq = g.squash || 1;
  ctx.scale(1 / Math.sqrt(sq), sq);
  const bob = -(g.bob || 0);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;

  // Legs
  ctx.lineWidth = 3.2;
  const walk = g.walk || 0, wa = g.walkAmt || 0;
  for (const side of [-1, 1]) {
    const phase = walk + (side > 0 ? 0 : Math.PI);
    const ang = Math.sin(phase) * 0.55 * wa;
    const lift = Math.max(0, Math.cos(phase)) * 3 * wa;
    const hx = side * 6, hy = -13 + bob * 0.4;
    const fx = hx + Math.sin(ang) * 12 * face, fy = Math.min(0, hy + Math.cos(ang) * 13) - lift;
    limb(ctx, hx, hy, fx, fy, 0);
    ctx.save();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(fx + 2.2 * face, fy - 0.6, 4.6, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Back arm (behind the body)
  ctx.lineWidth = 3;
  const shY = -31 + bob;
  const armLen = 15;
  const back = g.armB || 0;
  {
    const sx = -12 * face, sy = shY;
    const hx = sx - 3 * face + Math.sin(back) * armLen * face, hy = sy + Math.cos(back) * armLen;
    limb(ctx, sx, sy, hx, hy, -3 * face);
    hand(ctx, hx, hy);
  }

  // Body
  const cx = 0, cy = -33 + bob;
  const grad = ctx.createLinearGradient(0, cy - 22, 0, cy + 20);
  grad.addColorStop(0, BODY_TOP);
  grad.addColorStop(1, BODY_BOTTOM);
  ctx.beginPath();
  // egg: a touch narrower at the top
  ctx.moveTo(cx, cy - 21);
  ctx.bezierCurveTo(cx + 13, cy - 21, cx + 18, cy - 6, cx + 18, cy + 4);
  ctx.bezierCurveTo(cx + 18, cy + 15, cx + 10, cy + 21, cx, cy + 21);
  ctx.bezierCurveTo(cx - 10, cy + 21, cx - 18, cy + 15, cx - 18, cy + 4);
  ctx.bezierCurveTo(cx - 18, cy - 6, cx - 13, cy - 21, cx, cy - 21);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Soft highlight
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.ellipse(cx - 7 * face, cy - 11, 5, 3, -0.5 * face, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Face, nudged towards where he faces
  const fx = cx + 3.5 * face;
  const lookX = (g.look && g.look.x) || 0, lookY = (g.look && g.look.y) || 0;
  const eyeY = cy - 6;
  const blink = g.blink || 0;
  for (const side of [-1, 1]) {
    const ex = fx + side * 6.6;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, 4.6, 5.4 * (1 - blink * 0.92), 0, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.stroke();
    if (blink < 0.6) {
      ctx.clip();
      ctx.beginPath();
      ctx.arc(ex + lookX * 2 + 0.6 * face, eyeY + lookY * 2.2 + 0.6, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = INK;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + lookX * 2 + 1.4 * face - 0.8, eyeY + lookY * 2.2 - 0.4, 0.8, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
    }
    ctx.restore();
  }

  // Brows
  ctx.lineWidth = 2.2;
  const brows = g.brows || 'neutral';
  for (const side of [-1, 1]) {
    const bx = fx + side * 6.6;
    let tilt = 0, lift = 0;
    if (brows === 'stern') tilt = -side * 0.45;
    else if (brows === 'happy') { tilt = side * 0.2; lift = 1.5; }
    else if (brows === 'worried') { tilt = side * 0.4; lift = 1; }
    const by = eyeY - 8.4 - lift;
    ctx.beginPath();
    ctx.moveTo(bx - 3.6 * Math.cos(tilt), by + 3.6 * Math.sin(tilt));
    ctx.lineTo(bx + 3.6 * Math.cos(tilt), by - 3.6 * Math.sin(tilt));
    ctx.stroke();
  }

  // Cheeks
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = '#ffd0c4';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(fx + side * 11, eyeY + 6, 3, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Mouth
  const my = eyeY + 8;
  ctx.lineWidth = 2;
  const mouth = g.mouth || 'flat';
  ctx.beginPath();
  if (mouth === 'smile') { ctx.arc(fx, my - 2.5, 3.6, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
  else if (mouth === 'grin') {
    ctx.moveTo(fx - 4.5, my - 1); ctx.quadraticCurveTo(fx, my + 5, fx + 4.5, my - 1); ctx.closePath();
    ctx.fillStyle = '#5a1f17'; ctx.fill(); ctx.stroke();
  } else if (mouth === 'open') {
    ctx.ellipse(fx, my, 3.2, 3.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#5a1f17'; ctx.fill(); ctx.stroke();
  } else if (mouth === 'o') {
    ctx.ellipse(fx, my, 1.8, 2.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#5a1f17'; ctx.fill(); ctx.stroke();
  } else { ctx.moveTo(fx - 3, my); ctx.lineTo(fx + 3, my); ctx.stroke(); }

  // Mortarboard cap
  const capY = cy - 19;
  ctx.lineWidth = 2;
  ctx.fillStyle = CAP;
  ctx.beginPath(); // skull cap
  ctx.moveTo(cx - 10, capY + 3);
  ctx.quadraticCurveTo(cx, capY - 5, cx + 10, capY + 3);
  ctx.lineTo(cx + 9, capY - 3);
  ctx.lineTo(cx - 9, capY - 3);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.beginPath(); // board, seen a little from above
  ctx.moveTo(cx - 19, capY - 4);
  ctx.lineTo(cx, capY - 9.5);
  ctx.lineTo(cx + 19, capY - 4);
  ctx.lineTo(cx, capY + 1.5);
  ctx.closePath();
  ctx.fillStyle = CAP;
  ctx.fill(); ctx.stroke();
  ctx.save();
  ctx.strokeStyle = CAP_EDGE; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(cx - 15, capY - 4.4); ctx.lineTo(cx, capY - 8.6); ctx.stroke();
  ctx.restore();
  // Tassel: button in the middle, cord swings to the side away from his face
  const ta = (g.tassel || 0);
  const tx0 = cx, ty0 = capY - 4.2;
  const side = -face;
  const tx1 = tx0 + side * 12, ty1 = capY - 3;
  const tx2 = tx1 + Math.sin(ta) * 10, ty2 = ty1 + Math.cos(ta) * 10;
  ctx.save();
  ctx.strokeStyle = TASSEL; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(tx0, ty0); ctx.lineTo(tx1, ty1); ctx.lineTo(tx2, ty2); ctx.stroke();
  ctx.fillStyle = TASSEL;
  ctx.beginPath(); ctx.arc(tx0, ty0, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(tx2, ty2 + 2, 1.9, 3.2, -ta, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Front arm
  ctx.lineWidth = 3;
  const front = (g.armF || 0) + (g.wag || 0);
  {
    const sx = 13 * face, sy = shY + 1;
    const hx = sx + Math.sin(front) * armLen * face, hy = sy + Math.cos(front) * armLen;
    limb(ctx, sx, sy, hx, hy, 3 * face);
    if (g.hammer > 0.01) drawHammer(ctx, hx, hy, front, face, g.hammer);
    ctx.lineWidth = 3; ctx.strokeStyle = INK;
    hand(ctx, hx, hy);
    if (g.point) { // index finger
      const fxp = hx + Math.sin(front) * 4 * face, fyp = hy + Math.cos(front) * 4;
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(fxp, fyp); ctx.stroke();
    }
  }

  ctx.restore();
}

export const GUY_HEIGHT = 66;
