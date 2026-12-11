/**
 * Backward-compatible profile exports.
 *
 * Phase 4: the central source of truth is `documentTemplates/registry.js`.
 * This file remains so existing code (pdfCrop.js, etc.) continues to work.
 */

import { DOCUMENT_TEMPLATES, getTemplatesForCategory } from './documentTemplates/registry';

export function normalizedToPixelRect(norm, width, height) {
  return {
    x: Math.round(norm.x * width),
    y: Math.round(norm.y * height),
    w: Math.round(norm.w * width),
    h: Math.round(norm.h * height),
  };
}

function buildLegacyProfile(category) {
  const templates = getTemplatesForCategory(category);
  return {
    id: category,
    variants: templates
      .filter((t) => t.layout && t.layout.crop && t.layout.crop.front && t.layout.crop.back)
      .map((t) => ({
        name: t.layout.variantName || t.id,
        front: t.layout.crop.front,
        back: t.layout.crop.back,
        templateId: t.id,
        issuer: t.issuer,
        version: t.version,
        status: t.status,
      })),
  };
}

export const CARD_PROFILES = Object.fromEntries(
  Array.from(new Set(DOCUMENT_TEMPLATES.map((t) => t.category))).map((category) => [category, buildLegacyProfile(category)])
);

export function getProfileForCardType(cardTypeId) {
  return CARD_PROFILES[cardTypeId] || null;
}
