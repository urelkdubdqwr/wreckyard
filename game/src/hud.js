// hud.js - Heads-Up Display for WRECKYARD
// Flat-vector HUD styled with the junkyard dusk palette.

import { PALETTE } from './render.js';

const P = PALETTE || {
  skyTop: '#131922',
  skyMid: '#383540',
  skyHorizon: '#8c4526',
  skyGlow: '#c27137',
  skylineBack: '#1d2630',
  skylineFront: '#11151b',
  groundBase: '#0c0e12',
  groundTrim: '#1c232c',
  groundStripe: '#934d28',
  rust: '#9e4624',
  teal: '#316977',
  tealBright: '#4aa0b5',
  ochre: '#d6852f',
  ochreBright: '#f0a646',
  white: '#f4f6f8',
  darkOverlay: 'rgba(10, 13, 17, 0.88)',
};

const SLOTS = [
  { name: 'BEAM', label: 'BEAM', material: 'STEEL', mass: '45 kg' },
  { name: 'CRATE', label: 'CRATE', material: 'WOOD', mass: '25 kg' },
  { name: 'WHEEL', label: 'WHEEL', material: 'RUBBER', mass: '18 kg' },
  { name: 'SPRING', label: 'SPRING', material: 'STEEL', mass: '12 kg' },
  { name: 'HINGE', label: 'HINGE', material: 'IRON', mass: '8 kg' },
  { name: 'BOMB', label: 'BOMB', material: 'EXPLOSIVE', mass: '30 kg' },
];

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}

function drawSlotIcon(ctx, slotIndex, cx, cy, isSelected) {
  const strokeColor = isSelected ? P.ochreBright : P.ochre;
  const fillColor = isSelected ? P.tealBright : P.teal;

  ctx.save();
  switch (slotIndex) {
    case 0: { // BEAM
      ctx.fillStyle = strokeColor;
      ctx.fillRect(cx - 16, cy - 4, 32, 8);
      ctx.fillRect(cx - 18, cy - 10, 4, 20);
      ctx.fillRect(cx + 14, cy - 10, 4, 20);
      ctx.fillStyle = P.groundBase;
      ctx.fillRect(cx - 8, cy - 2, 3, 3);
      ctx.fillRect(cx + 5, cy - 2, 3, 3);
      break;
    }
    case 1: { // CRATE
      ctx.fillStyle = P.groundTrim;
      ctx.fillRect(cx - 13, cy - 13, 26, 26);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 13, cy - 13, 26, 26);
      ctx.beginPath();
      ctx.moveTo(cx - 11, cy - 11);
      ctx.lineTo(cx + 11, cy + 11);
      ctx.moveTo(cx + 11, cy - 11);
      ctx.lineTo(cx - 11, cy + 11);
      ctx.stroke();
      break;
    }
    case 2: { // WHEEL
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = strokeColor;
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = fillColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 11, cy);
      ctx.lineTo(cx + 11, cy);
      ctx.moveTo(cx, cy - 11);
      ctx.lineTo(cx, cy + 11);
      ctx.stroke();
      break;
    }
    case 3: { // SPRING
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 15, cy);
      ctx.lineTo(cx - 9, cy - 11);
      ctx.lineTo(cx - 3, cy + 11);
      ctx.lineTo(cx + 3, cy - 11);
      ctx.lineTo(cx + 9, cy + 11);
      ctx.lineTo(cx + 15, cy);
      ctx.stroke();
      break;
    }
    case 4: { // HINGE
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - 15, cy - 9, 10, 18);
      ctx.strokeRect(cx + 5, cy - 9, 10, 18);

      ctx.fillStyle = fillColor;
      ctx.fillRect(cx - 4, cy - 12, 8, 24);

      ctx.fillStyle = P.groundBase;
      ctx.beginPath();
      ctx.arc(cx, cy, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 5: { // BOMB
      ctx.fillStyle = P.rust;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx - 1, cy + 3, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = P.groundTrim;
      ctx.fillRect(cx - 4, cy - 11, 6, 4);

      ctx.strokeStyle = P.ochre;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 1, cy - 11);
      ctx.quadraticCurveTo(cx + 2, cy - 16, cx + 7, cy - 13);
      ctx.stroke();

      ctx.strokeStyle = P.ochreBright;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + 5, cy - 13);
      ctx.lineTo(cx + 9, cy - 13);
      ctx.moveTo(cx + 7, cy - 15);
      ctx.lineTo(cx + 7, cy - 11);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

export function drawHud(ctx, state, width = 1280, height = 720) {
  const w = width || 1280;
  const h = height || 720;
  const s = state || {};
  const selectedSlot = typeof s.selectedSlot === 'number' && s.selectedSlot >= 0 && s.selectedSlot < SLOTS.length
    ? s.selectedSlot
    : 0;
  const partsCount = typeof s.partsPlaced === 'number' ? s.partsPlaced : 0;
  const cashAmount = typeof s.cash === 'number' ? s.cash : 0;
  const wreckVal = typeof s.wreckPercent === 'number' ? Math.max(0, Math.min(100, s.wreckPercent)) : 0;
  const hintText = s.hint || '';

  ctx.save();

  // Reset any global shadow parameters
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  // ---------------------------------------------------------------- Top Bar (56px)
  ctx.fillStyle = P.skylineFront;
  ctx.fillRect(0, 0, w, 56);

  ctx.fillStyle = P.groundTrim;
  ctx.fillRect(0, 54, w, 2);

  // Left Title
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '900 24px sans-serif';
  ctx.fillStyle = P.ochreBright;
  ctx.fillText('WRECKYARD', 24, 28);

  // Tagline under title
  ctx.font = '800 10px monospace';
  ctx.fillStyle = P.ochre;
  ctx.fillText('JUNKYARD PHYSICS SANDBOX', 24, 44);

  // Right Top Chips
  const chipY = 9;
  const chipH = 38;

  // Chip 3: WRECK-O-METER
  const chip3W = 270;
  const chip3X = w - 24 - chip3W;
  drawRoundedRect(ctx, chip3X, chipY, chip3W, chipH, 6);
  ctx.fillStyle = P.groundBase;
  ctx.fill();
  ctx.strokeStyle = P.rust;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.font = '800 10px monospace';
  ctx.fillStyle = P.ochre;
  ctx.fillText('WRECK-O-METER', chip3X + 10, chipY + 23);

  const barX = chip3X + 106;
  const barY = chipY + 8;
  const barW = 152;
  const barH = 22;

  ctx.fillStyle = P.groundTrim;
  ctx.fillRect(barX, barY, barW, barH);

  const fillW = Math.max(0, Math.min(barW, (barW * wreckVal) / 100));
  if (fillW > 0) {
    ctx.fillStyle = P.rust;
    ctx.fillRect(barX, barY, fillW, barH);
  }

  ctx.font = '900 12px monospace';
  ctx.fillStyle = P.white;
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(wreckVal)}%`, barX + barW * 0.5, barY + 16);

  // Chip 2: CASH
  const chip2W = 140;
  const chip2X = chip3X - 12 - chip2W;
  drawRoundedRect(ctx, chip2X, chipY, chip2W, chipH, 6);
  ctx.fillStyle = P.groundBase;
  ctx.fill();
  ctx.strokeStyle = P.teal;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '800 10px monospace';
  ctx.fillStyle = P.tealBright;
  ctx.fillText('CASH', chip2X + 12, chipY + 23);

  ctx.textAlign = 'right';
  ctx.font = '900 15px monospace';
  ctx.fillStyle = P.white;
  ctx.fillText(`$${cashAmount}`, chip2X + chip2W - 12, chipY + 24);

  // Chip 1: PARTS
  const chip1W = 130;
  const chip1X = chip2X - 12 - chip1W;
  drawRoundedRect(ctx, chip1X, chipY, chip1W, chipH, 6);
  ctx.fillStyle = P.groundBase;
  ctx.fill();
  ctx.strokeStyle = P.groundTrim;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '800 10px monospace';
  ctx.fillStyle = P.teal;
  ctx.fillText('PARTS', chip1X + 12, chipY + 23);

  ctx.textAlign = 'right';
  ctx.font = '900 15px monospace';
  ctx.fillStyle = P.white;
  ctx.fillText(`${partsCount}`, chip1X + chip1W - 12, chipY + 24);

  // ---------------------------------------------------------------- Left Panel (Intel Card)
  const panelX = 24;
  const panelY = 76;
  const panelW = 204;
  const panelH = 136;
  const activePart = SLOTS[selectedSlot] || SLOTS[0];

  drawRoundedRect(ctx, panelX, panelY, panelW, panelH, 8);
  ctx.fillStyle = P.skylineFront;
  ctx.fill();
  ctx.strokeStyle = P.groundTrim;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '800 10px monospace';
  ctx.fillStyle = P.tealBright;
  ctx.fillText('PART INTEL', panelX + 14, panelY + 22);

  ctx.font = '900 18px sans-serif';
  ctx.fillStyle = P.ochreBright;
  ctx.fillText(activePart.name, panelX + 14, panelY + 44);

  ctx.font = '700 11px monospace';
  ctx.fillStyle = P.white;
  ctx.fillText(`MATERIAL: ${activePart.material}`, panelX + 14, panelY + 64);
  ctx.fillText(`MASS: ${activePart.mass}`, panelX + 14, panelY + 80);

  ctx.fillStyle = P.groundTrim;
  ctx.fillRect(panelX + 14, panelY + 92, panelW - 28, 1);

  ctx.font = '700 10px monospace';
  ctx.fillStyle = P.ochre;
  ctx.fillText('DRAG TO PLACE', panelX + 14, panelY + 108);

  ctx.fillStyle = P.tealBright;
  ctx.fillText('RIGHT CLICK TO DELETE', panelX + 14, panelY + 122);

  // ---------------------------------------------------------------- Hint Line
  if (hintText) {
    ctx.textAlign = 'left';
    ctx.font = '700 11px monospace';
    ctx.fillStyle = P.ochreBright;
    ctx.fillText(hintText, 24, h - 92 - 16);
  }

  // ---------------------------------------------------------------- Bottom Toolbar (92px)
  const bottomBarH = 92;
  const bottomBarY = h - bottomBarH;

  ctx.fillStyle = P.skylineFront;
  ctx.fillRect(0, bottomBarY, w, bottomBarH);

  ctx.fillStyle = P.groundTrim;
  ctx.fillRect(0, bottomBarY, w, 2);

  const slotW = 78;
  const slotH = 74;
  const slotGap = 14;
  const totalSlotsW = SLOTS.length * slotW + (SLOTS.length - 1) * slotGap;
  const startSlotX = (w - totalSlotsW) * 0.5;
  const baseSlotY = bottomBarY + (bottomBarH - slotH) * 0.5;

  for (let i = 0; i < SLOTS.length; i++) {
    const isSelected = i === selectedSlot;
    const sx = startSlotX + i * (slotW + slotGap);
    const sy = isSelected ? baseSlotY - 6 : baseSlotY;

    drawRoundedRect(ctx, sx, sy, slotW, slotH, 8);
    ctx.fillStyle = isSelected ? P.skylineBack : P.groundBase;
    ctx.fill();
    ctx.strokeStyle = isSelected ? P.tealBright : P.groundTrim;
    ctx.lineWidth = isSelected ? 2.5 : 1;
    ctx.stroke();

    // Keycap badge in top-left corner
    const kx = sx + 5;
    const ky = sy + 5;
    const kw = 16;
    const kh = 16;
    drawRoundedRect(ctx, kx, ky, kw, kh, 3);
    ctx.fillStyle = isSelected ? P.teal : P.skylineFront;
    ctx.fill();
    ctx.strokeStyle = isSelected ? P.tealBright : P.groundTrim;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '900 10px monospace';
    ctx.fillStyle = isSelected ? P.white : P.ochre;
    ctx.fillText(`${i + 1}`, kx + kw * 0.5, ky + 12);

    // Icon
    const icx = sx + slotW * 0.5;
    const icy = sy + 32;
    drawSlotIcon(ctx, i, icx, icy, isSelected);

    // Label under icon
    ctx.textAlign = 'center';
    ctx.font = '800 11px monospace';
    ctx.fillStyle = isSelected ? P.white : '#7a8c9e';
    ctx.fillText(SLOTS[i].label, sx + slotW * 0.5, sy + slotH - 8);
  }

  ctx.restore();
}
