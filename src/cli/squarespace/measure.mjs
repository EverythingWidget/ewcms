function boxOf(value) {
  if (!value || !(value.width > 0) || !(value.height > 0)) return null;
  return {
    x: value.x,
    y: value.y,
    width: value.width,
    height: value.height,
  };
}

function matchSection(measured, section, index) {
  if (section?.id) return measured.find((row) => row.id === section.id) || null;
  return measured[index] || null;
}

function matchBlock(measuredBlocks, block, index) {
  if (block?.id) return measuredBlocks.find((row) => row.id && row.id === block.id) || null;
  return measuredBlocks[index] || null;
}

function storeViewport(target, viewport, value) {
  if (!value) return;
  if (!target[viewport]) target[viewport] = value;
}

function applySectionBoxes(section, measured, viewport) {
  if (!section || !measured) return;
  if (!section.box) section.box = {};
  if (!section.padding) section.padding = {};
  if (!section.fullWidth) section.fullWidth = {};
  if (!section.contentLeft) section.contentLeft = {};
  storeViewport(section.box, viewport, boxOf(measured.box));
  storeViewport(section.padding, viewport, measured.padding);
  section.fullWidth[viewport] = Boolean(measured.fullWidth);
  if (measured.contentLeft != null) section.contentLeft[viewport] = measured.contentLeft;
  const blocks = section.blocks || [];
  const measuredBlocks = measured.blocks || [];
  blocks.forEach((block, index) => {
    const hit = matchBlock(measuredBlocks, block, index);
    if (!hit) return;
    const box = boxOf(hit.box);
    if (box) {
      if (!block.box) block.box = {};
      storeViewport(block.box, viewport, box);
    }
    if (Array.isArray(hit.parts) && hit.parts.length) {
      if (!block.parts) block.parts = {};
      for (const part of hit.parts) {
        const partBox = boxOf(part.box);
        if (!partBox) continue;
        if (!block.parts[part.role]) block.parts[part.role] = {};
        storeViewport(block.parts[part.role], viewport, partBox);
      }
    }
  });
}

export function applyBoxes(inventory, samples) {
  if (!inventory) return inventory;
  for (const sample of samples || []) {
    const measured = sample.boxes;
    if (!measured) continue;
    const viewport = sample.viewport;
    const page = (inventory.pages || []).find((p) => (p.path || '/') === sample.page);
    if (page) {
      (page.sections || []).forEach((section, index) => {
        applySectionBoxes(section, matchSection(measured.sections || [], section, index), viewport);
      });
    }
    if (sample.page === '/' || sample.page === '') {
      (inventory.footer || []).forEach((section, index) => {
        applySectionBoxes(section, matchSection(measured.footer || [], section, index), viewport);
      });
    }
  }
  return inventory;
}
