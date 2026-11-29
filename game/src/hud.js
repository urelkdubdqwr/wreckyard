// hud.js - Heads-Up Display for WRECKYARD
// Flat-vector HUD styled with the junkyard dusk palette.

const P = {
  skyTop: '#131922',
  skyMid: '#383540',
  skyHorizon: '#8c4526',
  skyGlow: '#c27137',
  skylineBack: '#1d2630',
  skylineFront: '#11151b',
  groundBase: '#0c0e12',
  groundTrim: '#344458',
  groundStripe: '#934d28',
  rust: '#d95a2b',
  teal: '#3d8699',
  tealBright: '#6ce5ff',
  ochre: '#e59a36',
  ochreBright: '#ffd24d',
  white: '#ffffff',
  darkOverlay: '#1a2332',
  panelBg: '#1e293b',
  panelBorder: '#475569',
  slotBg: '#1b2433',
  slotBgSelected: '#2c4356',
  slotBorderSelected: '#ffd24d',
  textOutline: '#05080c',
};

const SLOTS = [
  { name: 'BEAM', label: 'BEAM', material: 'STEEL', mass: '45 kg' },
  { name: 'PLANK', label: 'PLANK', material: 'WOOD', mass: '18 kg' },
  { name: 'CRATE', label: 'CRATE', material: 'WOOD', mass: '25 kg' },
  { name: 'WHEEL', label: 'WHEEL', material: 'RUBBER', mass: '18 kg' },
  { name: 'BALL', label: 'BALL', material: 'STEEL', mass: '60 kg' },
  { name: 'SPRING', label: 'SPRING', material: 'STEEL', mass: '12 kg' },
  { name: 'HINGE', label: 'HINGE', material: 'IRON', mass: '8 kg' },
  { name: 'BOMB', label: 'BOMB', material: 'EXPLOSIVE', mass: '30 kg' },
];
const MATERIAL_RAIL = [
  { name: 'TIMBER', color: '#9e5a2f' },
  { name: 'CONCRETE', color: '#636c77' },
  { name: 'STEEL', color: '#34606c' },
  { name: 'RUBBER', color: '#262c33' },
  { name: 'GLASS', color: '#7fd4e8' },
  { name: 'LEAD', color: '#4a5361' },
  { name: 'BRICK', color: '#a8432e' },
  { name: 'CARDBOARD', color: '#c8a06a' },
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

function drawStrokedText(ctx, text, x, y, strokeWidth = 3, strokeColor = P.textOutline) {
  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = strokeWidth;
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawSlotIcon(ctx, slotIndex, cx, cy, isSelected) {
  const strokeColor = isSelected ? P.ochreBright : P.ochre;
  const fillColor = isSelected ? P.tealBright : P.teal;

  ctx.save();
  switch (slotIndex) {
    case 0: { // BEAM
      ctx.fillStyle = strokeColor;
      ctx.fillRect(cx - 16, cy - 5, 32, 10);
      ctx.fillRect(cx - 18, cy - 11, 5, 22);
      ctx.fillRect(cx + 13, cy - 11, 5, 22);
      ctx.fillStyle = P.groundBase;
      ctx.fillRect(cx - 8, cy - 2, 4, 4);
      ctx.fillRect(cx + 4, cy - 2, 4, 4);
      break;
    }
    case 1: { // CRATE
      ctx.fillStyle = '#2d3b4e';
      ctx.fillRect(cx - 13, cy - 13, 26, 26);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2.5;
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
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = strokeColor;
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = fillColor;
      ctx.lineWidth = 2;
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
      ctx.lineWidth = 3;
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
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 15, cy - 9, 10, 18);
      ctx.strokeRect(cx + 5, cy - 9, 10, 18);

      ctx.fillStyle = fillColor;
      ctx.fillRect(cx - 4, cy - 12, 8, 24);

      ctx.fillStyle = P.groundBase;
      ctx.beginPath();
      ctx.arc(cx, cy, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 5: { // BOMB
      ctx.fillStyle = P.rust;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx - 1, cy + 3, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#3a495e';
      ctx.fillRect(cx - 4, cy - 11, 6, 4);

      ctx.strokeStyle = P.ochre;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 1, cy - 11);
      ctx.quadraticCurveTo(cx + 2, cy - 16, cx + 7, cy - 13);
      ctx.stroke();

      ctx.strokeStyle = P.ochreBright;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + 5, cy - 13);
      ctx.lineTo(cx + 9, cy - 13);
      ctx.moveTo(cx + 7, cy - 15);
      ctx.lineTo(cx + 7, cy - 11);
      ctx.stroke();
      break;
    }
    case 6: { // PLANK
      ctx.fillStyle = strokeColor;
      ctx.fillRect(cx - 16, cy - 9, 32, 7);
      ctx.fillStyle = fillColor;
      ctx.fillRect(cx - 13, cy + 2, 32, 7);
      ctx.strokeStyle = P.groundBase;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - 16, cy - 9, 32, 7);
      ctx.strokeRect(cx - 13, cy + 2, 32, 7);
      break;
    }
    case 7: { // BALL
      ctx.fillStyle = strokeColor;
      ctx.beginPath();
      ctx.arc(cx, cy + 2, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = fillColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy + 2, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = P.groundBase;
      ctx.fillRect(cx - 4, cy - 13, 8, 6);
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
  const materialIndex = (typeof s.selectedMaterial === 'number' && s.selectedMaterial >= 0 && s.selectedMaterial < MATERIAL_RAIL.length) ? s.selectedMaterial : 0;

  ctx.save();

  // Reset transforms / alpha
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // ---------------------------------------------------------------- Top Bar Stats Chips
  const chipY = 18;
  const chipH = 38;

  // Chip 3: WRECK-O-METER
  const chip3W = 270;
  const chip3X = w - 24 - chip3W;
  drawRoundedRect(ctx, chip3X, chipY, chip3W, chipH, 6);
  ctx.fillStyle = P.panelBg;
  ctx.fill();
  ctx.strokeStyle = P.panelBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '800 10px monospace';
  ctx.fillStyle = P.ochreBright;
  drawStrokedText(ctx, 'WRECK-O-METER', chip3X + 10, chipY + 23, 3);

  const barX = chip3X + 106;
  const barY = chipY + 8;
  const telemetryY = chipY + 46;
  const toggleY = chipY + 82;
  const toggleSize = 22;
  const toggleGap = 8;

  ctx.save();
  drawRoundedRect(ctx, chip3X, telemetryY, chip3W, 30, 6);
  ctx.fillStyle = P.panelBg;
  ctx.fill();
  ctx.strokeStyle = P.panelBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '800 9px monospace';
  ctx.fillStyle = P.tealBright;
  ctx.fillText('TELEMETRY', chip3X + 12, telemetryY + 13);
  ctx.font = '700 10px monospace';
  ctx.fillStyle = P.white;
  ctx.fillText(`FPS ${s.fps ?? 60}  STRESS ${Math.round(s.stressPercent ?? 0)}%  G ${s.gravity ?? 780}  T ${s.timeScale ?? 1}x`, chip3X + 12, telemetryY + 25);

  const toggleRight = chip3X + chip3W;
  const toggles = [
    { label: 'SND', on: s.soundOn ?? true },
    { label: 'SLO-MO', on: !!s.slowMo },
    { label: 'STRESS', on: !!s.stressView },
  ];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 8px monospace';
  toggles.forEach((toggle, index) => {
    const x = toggleRight - toggleSize - index * (toggleSize + toggleGap);
    drawRoundedRect(ctx, x, toggleY, toggleSize, toggleSize, 4);
    ctx.fillStyle = P.panelBg;
    ctx.fill();
    ctx.strokeStyle = toggle.on ? P.tealBright : P.panelBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = toggle.on ? P.tealBright : P.panelBorder;
    ctx.fillText(toggle.label, x + toggleSize / 2, toggleY + toggleSize / 2);
  });
  ctx.restore();
  const barW = 152;
  const barH = 22;

  ctx.fillStyle = '#111827';
  ctx.fillRect(barX, barY, barW, barH);

  const fillW = Math.max(0, Math.min(barW, (barW * wreckVal) / 100));
  if (fillW > 0) {
    ctx.fillStyle = P.rust;
    ctx.fillRect(barX, barY, fillW, barH);
  }

  ctx.font = '900 12px monospace';
  ctx.fillStyle = P.white;
  ctx.textAlign = 'center';
  drawStrokedText(ctx, `${Math.round(wreckVal)}%`, barX + barW * 0.5, barY + 16, 3);

  // MATERIALS strip
  const materialNames = ['STEEL', 'WOOD', 'STONE', 'GLASS', 'RUBBER', 'EXPL'];
  const materialColors = ['#8b98a5', '#b07a45', '#9aa39b', '#bfe3ea', '#4a4f57', '#d95a2b'];
  const materialW = 54;
  const materialGap = 4;
  const materialY = h - 92 - 22;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 8px monospace';
  materialNames.forEach((label, index) => {
    const materialX = 24;
    const x = materialX + index * (materialW + materialGap);
    ctx.fillStyle = P.slotBg;
    ctx.fillRect(x, materialY, materialW, 16);
    ctx.strokeStyle = P.panelBorder;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, materialY + 0.5, materialW - 1, 15);
    ctx.fillStyle = materialColors[index];
    ctx.fillRect(x, materialY, 3, 16);
    ctx.fillStyle = P.white;
    ctx.fillText(label, x + materialW / 2, materialY + 8);
  });

  // Chip 2: CASH
  const chip2W = 140;
  const chip2X = chip3X - 12 - chip2W;
  drawRoundedRect(ctx, chip2X, chipY, chip2W, chipH, 6);
  ctx.fillStyle = P.panelBg;
  ctx.fill();
  ctx.strokeStyle = P.panelBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '800 10px monospace';
  ctx.fillStyle = P.tealBright;
  drawStrokedText(ctx, 'CASH', chip2X + 12, chipY + 23, 3);

  ctx.textAlign = 'right';
  ctx.font = '900 15px monospace';
  ctx.fillStyle = P.white;
  drawStrokedText(ctx, `$${cashAmount}`, chip2X + chip2W - 12, chipY + 24, 3);

  // Chip 1: PARTS
  const chip1W = 130;
  const chip1X = chip2X - 12 - chip1W;

  const budgetChipW = 132;
  const budgetChipX = chip1X - 12 - budgetChipW;
  drawRoundedRect(ctx, budgetChipX, chipY, budgetChipW, chipH, 6);
  ctx.fillStyle = P.panelBg;
  ctx.fill();
  ctx.strokeStyle = P.panelBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '800 10px monospace';
  ctx.fillStyle = P.tealBright;
  drawStrokedText(ctx, 'BUDGET', budgetChipX + 12, chipY + 23, 3);

  ctx.textAlign = 'right';
  ctx.font = '900 13px monospace';
  ctx.fillStyle = P.white;
  drawStrokedText(ctx, '$' + Math.round(s.budgetLeft ?? 236) + '/' + Math.round(s.budgetCap ?? 300), budgetChipX + budgetChipW - 12, chipY + 24, 3);

  drawRoundedRect(ctx, chip1X, chipY, chip1W, chipH, 6);
  ctx.fillStyle = P.panelBg;
  ctx.fill();
  ctx.strokeStyle = P.panelBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '800 10px monospace';
  ctx.fillStyle = P.tealBright;
  drawStrokedText(ctx, 'PARTS', chip1X + 12, chipY + 23, 3);

  ctx.textAlign = 'right';
  ctx.font = '900 15px monospace';
  ctx.fillStyle = P.white;
  drawStrokedText(ctx, `${partsCount}`, chip1X + chip1W - 12, chipY + 24, 3);

  // ---------------------------------------------------------------- Left Panel (Intel Card)
  const endMode = !!s.showEndModal;
  const panelX = 24;
  if (!endMode) {
  const panelY = 76;
  const panelW = 204;
  const panelH = 136;
  const activePart = SLOTS[selectedSlot] || SLOTS[0];

  drawRoundedRect(ctx, panelX, panelY, panelW, panelH, 8);
  ctx.fillStyle = P.panelBg;
  ctx.fill();
  ctx.strokeStyle = P.panelBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '800 10px monospace';
  ctx.fillStyle = P.tealBright;
  drawStrokedText(ctx, 'PART INTEL', panelX + 14, panelY + 22, 3);

  ctx.font = '900 18px sans-serif';
  ctx.fillStyle = P.ochreBright;
  drawStrokedText(ctx, activePart.name, panelX + 14, panelY + 44, 3);

  ctx.font = '700 11px monospace';
  ctx.fillStyle = P.white;
  drawStrokedText(ctx, `MATERIAL: ${MATERIAL_RAIL[materialIndex].name}`, panelX + 14, panelY + 64, 3);
  drawStrokedText(ctx, `MASS: ${activePart.mass}`, panelX + 14, panelY + 80, 3);

  ctx.fillStyle = P.panelBorder;
  ctx.fillRect(panelX + 14, panelY + 92, panelW - 28, 1);

  ctx.font = '700 10px monospace';
  ctx.fillStyle = P.ochreBright;
  drawStrokedText(ctx, 'DRAG TO PLACE', panelX + 14, panelY + 108, 3);

  ctx.fillStyle = P.tealBright;
  drawStrokedText(ctx, 'RIGHT CLICK TO DELETE', panelX + 14, panelY + 122, 3);

  // ---------------------------------------------------------------- Material Picker
  const pickerY = panelY + panelH + 10;
  const pickerH = 58;

  drawRoundedRect(ctx, panelX, pickerY, panelW, pickerH, 8);
  ctx.fillStyle = P.panelBg;
  ctx.fill();
  ctx.strokeStyle = P.panelBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '800 10px monospace';
  ctx.fillStyle = P.tealBright;
  drawStrokedText(ctx, 'MATERIAL PICKER', panelX + 14, pickerY + 20, 3);

  ctx.textAlign = 'right';
  ctx.font = '900 12px monospace';
  ctx.fillStyle = P.ochreBright;
  drawStrokedText(ctx, MATERIAL_RAIL[materialIndex].name, panelX + panelW - 14, pickerY + 20, 3);

  for (let i = 0; i < MATERIAL_RAIL.length; i++) {
    const swatchX = panelX + 14 + i * (15 + 7);
    const swatchY = pickerY + 30;
    ctx.fillStyle = MATERIAL_RAIL[i].color;
    ctx.fillRect(swatchX, swatchY, 15, 15);
    ctx.strokeStyle = i === materialIndex ? P.ochreBright : P.panelBorder;
    ctx.lineWidth = i === materialIndex ? 2.5 : 1.5;
    ctx.strokeRect(swatchX, swatchY, 15, 15);
  }
  } // end !endMode intel + picker

  // ---------------------------------------------------------------- Hint Line
  if (hintText) {
    ctx.textAlign = 'left';
    ctx.font = '700 11px monospace';
    ctx.fillStyle = P.ochreBright;
    drawStrokedText(ctx, hintText, 24, h - 92 - 16, 3);
  }
  ctx.textAlign = 'right';
  ctx.font = '700 10px monospace';
  ctx.fillStyle = P.ochreBright;
  drawStrokedText(ctx, '8 MATERIALS  ·  10 PARTS  ·  8 TOOLS  ·  4 JOINT TYPES', w - 24, h - 92 - 16, 3);

  // ---------------------------------------------------------------- Bottom Toolbar (92px)
  const bottomBarH = 92;
  const bottomBarY = h - bottomBarH;

  ctx.fillStyle = P.panelBg;
  ctx.fillRect(0, bottomBarY, w, bottomBarH);

  ctx.fillStyle = P.panelBorder;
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
    ctx.fillStyle = isSelected ? P.slotBgSelected : P.slotBg;
    ctx.fill();
    ctx.strokeStyle = isSelected ? P.slotBorderSelected : P.panelBorder;
    ctx.lineWidth = isSelected ? 2.5 : 1.5;
    ctx.stroke();

    // Keycap badge in top-left corner
    const kx = sx + 5;
    const ky = sy + 5;
    const kw = 16;
    const kh = 16;
    drawRoundedRect(ctx, kx, ky, kw, kh, 3);
    ctx.fillStyle = isSelected ? P.tealBright : '#2a374a';
    ctx.fill();
    ctx.strokeStyle = isSelected ? P.slotBorderSelected : P.panelBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '900 10px monospace';
    ctx.fillStyle = isSelected ? P.textOutline : P.white;
    drawStrokedText(ctx, `${i + 1}`, kx + kw * 0.5, ky + 12, isSelected ? 0 : 2, isSelected ? P.textOutline : '#000000');

    // Icon
    const icx = sx + slotW * 0.5;
    const icy = sy + 32;
    drawSlotIcon(ctx, i, icx, icy, isSelected);

    // Label under icon
    ctx.textAlign = 'center';
    ctx.font = '800 11px monospace';
    ctx.fillStyle = isSelected ? P.white : '#e2e8f0';
    drawStrokedText(ctx, SLOTS[i].label, sx + slotW * 0.5, sy + slotH - 8, 3);
  }

  ctx.restore();
}
