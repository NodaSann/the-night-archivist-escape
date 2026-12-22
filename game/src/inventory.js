/* ==========================================================================
   inventory.js — Item Catalog, Canvas 2D Item Icons & Inventory Bar UI
   ========================================================================== */

export const ITEM_CATALOG = {
  brass_key: {
    id: 'brass_key',
    name: 'Brass Key',
    kind: 'tool',
    actionLabel: 'Use on desk',
    description: 'An ornate brass desk key found hidden beneath the burgundy rug.',
  },
  uv_torch: {
    id: 'uv_torch',
    name: 'UV Torch',
    kind: 'tool',
    actionLabel: 'Shine on board',
    description: 'A pocket ultraviolet brass lamp that exposes phosphor writing on the slate board.',
  },
  archivist_note: {
    id: 'archivist_note',
    name: "Archivist's Note",
    kind: 'document',
    panelId: 'note',
    actionLabel: 'Read note',
    description: 'Handwritten letter from H. Vance about the closing hour and hidden ink.',
  },
  ledger_page: {
    id: 'ledger_page',
    name: 'Ledger Page',
    kind: 'document',
    panelId: 'ledger',
    actionLabel: 'Read ledger',
    description: 'Vault registry listing the four archive folio colours in exit-code order.',
  },
};

/**
 * Draw a crisp, richly detailed Canvas 2D icon (72x72 internal for retina sharpness)
 * representing one inventory item.
 */
export function drawItemIcon(canvas, itemId) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Subtle dark brass vignette backdrop
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 4, w * 0.5, h * 0.5, w * 0.6);
  bg.addColorStop(0, '#18343e');
  bg.addColorStop(1, '#08141a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (itemId === 'brass_key') {
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(-0.62);

    const grad = ctx.createLinearGradient(-22, -10, 24, 10);
    grad.addColorStop(0, '#fff0b2');
    grad.addColorStop(0.45, '#e2b254');
    grad.addColorStop(1, '#8c5e18');

    // Ornate bow (ring)
    ctx.strokeStyle = grad;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(-15, 0, 10, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#4c3008';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(-15, 0, 12.5, 0, Math.PI * 2);
    ctx.stroke();

    // Shaft
    ctx.strokeStyle = grad;
    ctx.lineWidth = 5.2;
    ctx.beginPath();
    ctx.moveTo(-5, 0);
    ctx.lineTo(22, 0);
    ctx.stroke();

    // Collar & teeth
    ctx.fillStyle = '#f2cc74';
    ctx.fillRect(10, 2, 4.5, 9);
    ctx.fillRect(17, 2, 4.5, 11);
    ctx.fillRect(-3, -4.5, 4, 9);

    // Specular glint
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-19, -4, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (itemId === 'uv_torch') {
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(-0.52);

    // Violet beam cone
    const beam = ctx.createLinearGradient(12, 0, 34, 0);
    beam.addColorStop(0, 'rgba(154, 98, 255, 0.82)');
    beam.addColorStop(0.5, 'rgba(103, 240, 255, 0.42)');
    beam.addColorStop(1, 'rgba(103, 240, 255, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(12, -7);
    ctx.lineTo(34, -18);
    ctx.lineTo(34, 18);
    ctx.lineTo(12, 7);
    ctx.closePath();
    ctx.fill();

    // Torch cylindrical body
    const body = ctx.createLinearGradient(-22, -7, -22, 7);
    body.addColorStop(0, '#445864');
    body.addColorStop(0.4, '#8aa3b0');
    body.addColorStop(1, '#1c2a32');
    ctx.fillStyle = body;
    ctx.strokeStyle = '#0e171c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-24, -6.5, 29, 13, 3);
    ctx.fill();
    ctx.stroke();

    // Brass lamp head
    const head = ctx.createLinearGradient(4, -9, 4, 9);
    head.addColorStop(0, '#f5d07a');
    head.addColorStop(0.55, '#c6933a');
    head.addColorStop(1, '#6f4b14');
    ctx.fillStyle = head;
    ctx.beginPath();
    ctx.roundRect(4, -9, 10, 18, 2.5);
    ctx.fill();
    ctx.stroke();

    // Glowing violet lens
    ctx.fillStyle = '#b482ff';
    ctx.fillRect(12, -6.5, 3, 13);

    // Brass button
    ctx.fillStyle = '#ffd984';
    ctx.beginPath();
    ctx.arc(-8, -6.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (itemId === 'archivist_note') {
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(-0.08);

    // Aged parchment sheet
    const paper = ctx.createLinearGradient(-18, -22, 18, 22);
    paper.addColorStop(0, '#f7eccf');
    paper.addColorStop(1, '#d3b680');
    ctx.fillStyle = paper;
    ctx.strokeStyle = '#6f4b1a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-18, -22, 36, 44, 3);
    ctx.fill();
    ctx.stroke();

    // Handwritten lines
    ctx.strokeStyle = '#4f3518';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const y = -12 + i * 7;
      ctx.beginPath();
      ctx.moveTo(-11, y);
      ctx.lineTo(i === 3 ? 4 : 11, y);
      ctx.stroke();
    }

    // Burgundy wax seal
    ctx.fillStyle = '#9e2636';
    ctx.beginPath();
    ctx.arc(8, 13, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f2be6b';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else if (itemId === 'ledger_page') {
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(0.05);

    // Ruled ledger sheet
    const sheet = ctx.createLinearGradient(-19, -22, 19, 22);
    sheet.addColorStop(0, '#f4e7c6');
    sheet.addColorStop(1, '#c9ab72');
    ctx.fillStyle = sheet;
    ctx.strokeStyle = '#5c3c13';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-19, -22, 38, 44, 2.5);
    ctx.fill();
    ctx.stroke();

    // Ledger header rule
    ctx.strokeStyle = '#8b2f3b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-14, -14);
    ctx.lineTo(14, -14);
    ctx.stroke();

    // Four colour swatch rows matching the folio order
    const swatches = ['#27a372', '#c73445', '#2e6fd1', '#e59b2d'];
    swatches.forEach((col, idx) => {
      const y = -7 + idx * 7.5;
      ctx.fillStyle = col;
      ctx.fillRect(-13, y - 2.5, 6, 5);
      ctx.strokeStyle = '#3b2812';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(-4, y);
      ctx.lineTo(12, y);
      ctx.stroke();
    });
  }

  ctx.restore();
}

/**
 * Controller that keeps the bottom DOM inventory bar synchronized with game state.
 */
export class InventoryBar {
  constructor(slotsEl, hintEl, onItemClick) {
    this.slotsEl = slotsEl;
    this.hintEl = hintEl;
    this.onItemClick = onItemClick;
  }

  render(inventoryIds, selectedItemId) {
    this.slotsEl.innerHTML = '';

    if (!inventoryIds || inventoryIds.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'inventory-empty';
      empty.textContent = 'No items collected yet — inspect the workshop to gather tools and clues.';
      this.slotsEl.appendChild(empty);
      if (this.hintEl) {
        this.hintEl.textContent = 'Click room objects to search';
      }
      return;
    }

    if (this.hintEl) {
      if (selectedItemId && ITEM_CATALOG[selectedItemId]) {
        this.hintEl.textContent = `Selected: ${ITEM_CATALOG[selectedItemId].name}`;
      } else {
        this.hintEl.textContent = 'Click an item to select or read';
      }
    }

    for (const itemId of inventoryIds) {
      const meta = ITEM_CATALOG[itemId];
      if (!meta) continue;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'inv-item' + (selectedItemId === itemId ? ' selected' : '');
      btn.dataset.itemId = itemId;
      btn.title = meta.description;

      const iconCanvas = document.createElement('canvas');
      iconCanvas.className = 'inv-icon-canvas';
      iconCanvas.width = 72;
      iconCanvas.height = 72;
      drawItemIcon(iconCanvas, itemId);

      const textWrap = document.createElement('span');
      textWrap.className = 'inv-meta';

      const nameEl = document.createElement('span');
      nameEl.className = 'inv-name';
      nameEl.textContent = meta.name;

      const actEl = document.createElement('span');
      actEl.className = 'inv-action';
      actEl.textContent = selectedItemId === itemId ? 'Selected' : meta.actionLabel;

      textWrap.appendChild(nameEl);
      textWrap.appendChild(actEl);
      btn.appendChild(iconCanvas);
      btn.appendChild(textWrap);

      btn.addEventListener('click', () => this.onItemClick(itemId));
      this.slotsEl.appendChild(btn);
    }
  }
}
